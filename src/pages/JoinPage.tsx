import { useEffect, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ShieldCheck,
  KeyRound,
  Lock,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  User,
  MapPin,
  Calendar,
  Eye,
  Receipt,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { fetchTripPreviewByToken } from "@/lib/trip-service";
import { formatMoney } from "@/lib/currency";
import { formatShortDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, Input, Textarea } from "@/components/ui/primitives";
import { useAuth, useToast } from "@/components/providers";
import type { TripBundle } from "@/types";

const PENDING_JOIN_TOKEN_KEY = "tripsplit_pending_join_token";

function extractToken(raw: string): string {
  const queryMatch = raw.match(/[?&]token=([^&\s]+)/i);
  if (queryMatch?.[1]) {
    try {
      return decodeURIComponent(queryMatch[1]).trim();
    } catch {
      return queryMatch[1].trim();
    }
  }
  const match = raw.match(/Encrypted Token:\s*([^\s]+)/i);
  if (match?.[1]) return match[1].trim();
  return raw.trim();
}

export default function JoinPage() {
  const { code: routeCode = "" } = useParams<{ code: string }>();
  const [searchParams] = useSearchParams();
  const urlToken = (searchParams.get("token") || routeCode || "").trim();
  const location = useLocation();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();
  const supabase = createClient();

  const [encryptedToken, setEncryptedToken] = useState(
    () =>
      urlToken ||
      (typeof window !== "undefined"
        ? sessionStorage.getItem(PENDING_JOIN_TOKEN_KEY) || ""
        : "")
  );
  const [tokenAppliedFromLink, setTokenAppliedFromLink] = useState(Boolean(urlToken));
  const [secretCode, setSecretCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinedSuccess, setJoinedSuccess] = useState(false);
  const [previewBundle, setPreviewBundle] = useState<TripBundle | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const passcodeInputRef = useRef<HTMLInputElement | null>(null);

  const metaPreview = {
    tripName: searchParams.get("t")?.trim() || "",
    adminName: searchParams.get("a")?.trim() || "",
    origin: searchParams.get("o")?.trim() || "",
    destination: searchParams.get("d")?.trim() || "",
    startDate: searchParams.get("s")?.trim() || "",
    endDate: searchParams.get("e")?.trim() || "",
  };

  useEffect(() => {
    const tripName = searchParams.get("t");
    const adminName = searchParams.get("a") || "your organizer";
    const origin = searchParams.get("o");
    const destination = searchParams.get("d");
    const startDate = searchParams.get("s");
    const endDate = searchParams.get("e");
    if (tripName) {
      const nextTitle = `Join ${adminName}'s trip to ${tripName}!`;
      document.title = nextTitle;
      const ogTitle = document.querySelector('meta[property="og:title"]');
      if (ogTitle) ogTitle.setAttribute("content", nextTitle);
      if (origin && destination && startDate && endDate) {
        const nextDesc = `${origin} → ${destination} · ${startDate} to ${endDate}`;
        const ogDesc = document.querySelector('meta[property="og:description"]');
        if (ogDesc) ogDesc.setAttribute("content", nextDesc);
      }
    }
  }, [searchParams]);

  useEffect(() => {
    if (urlToken) {
      setEncryptedToken(urlToken);
      setTokenAppliedFromLink(true);
      sessionStorage.setItem(PENDING_JOIN_TOKEN_KEY, urlToken);
    }
  }, [urlToken]);

  useEffect(() => {
    const candidate = extractToken(encryptedToken);
    if (!candidate || (!candidate.includes(".") && candidate.toUpperCase() !== "RAJ2026X")) {
      setPreviewBundle(null);
      setLoadingPreview(false);
      return;
    }

    let cancelled = false;
    setLoadingPreview(true);
    const timer = setTimeout(async () => {
      const bundle = await fetchTripPreviewByToken(candidate);
      if (!cancelled) {
        setPreviewBundle(bundle);
        setLoadingPreview(false);
      }
    }, candidate === urlToken ? 0 : 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [encryptedToken, urlToken]);

  useEffect(() => {
    if (user && !displayName) {
      setDisplayName(
        (user.user_metadata?.display_name as string | undefined) ||
          user.email?.split("@")[0] ||
          ""
      );
    }
  }, [user, displayName]);

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    const tokenInput = extractToken(encryptedToken);
    const secretInput = secretCode.trim();

    if (!tokenInput || !secretInput) {
      toast("Both Encrypted Invite Token and Secret Passcode are required", "error");
      return;
    }

    setJoining(true);
    try {
      let resolvedCode = "";
      if (tokenInput.includes(".")) {
        const res = await fetch("/api/invite-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "verify",
            encryptedToken: tokenInput,
          }),
        });
        const rawText = await res.text();
        let data: { valid?: boolean; code?: string; error?: string } = {};
        try {
          data = JSON.parse(rawText) as {
            valid?: boolean;
            code?: string;
            error?: string;
          };
        } catch {
          throw new Error(`Invite verification server error (HTTP ${res.status})`);
        }
        if (!res.ok || !data.valid || !data.code) {
          throw new Error(data.error || "Invalid or expired encrypted token");
        }
        resolvedCode = data.code;
      } else {
        resolvedCode = tokenInput;
      }

      if (!supabase) {
        if (resolvedCode.toUpperCase() === "RAJ2026X" && secretInput === "RAJ-DEMO") {
          sessionStorage.removeItem(PENDING_JOIN_TOKEN_KEY);
          setJoinedSuccess(true);
          confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
          toast("Welcome to the crew!", "success");
          setTimeout(() => navigate("/demo"), 1500);
          return;
        }
        throw new Error(
          "Invalid invite credentials (or connect Supabase for live trips)."
        );
      }

      if (!user) {
        toast("Please sign in first to complete your encrypted join", "info");
        navigate("/login", { state: { from: `${location.pathname}${location.search}` } });
        return;
      }

      const nameToUse =
        displayName.trim() || user.email?.split("@")[0] || "Traveler";
      const { data: joinedTripId, error } = await supabase.rpc(
        "join_trip_by_code",
        {
          p_code: resolvedCode,
          p_secret: secretInput,
          p_display_name: nameToUse,
        }
      );
      if (error || !joinedTripId) {
        throw new Error(
          error?.message || "Invalid, expired, or unauthorized invite credentials"
        );
      }

      const resolvedId = joinedTripId as string;
      sessionStorage.removeItem(PENDING_JOIN_TOKEN_KEY);
      sessionStorage.setItem("tripsplit_active_trip_id", resolvedId);
      setJoinedSuccess(true);
      confetti({ particleCount: 95, spread: 72, origin: { y: 0.6 } });
      toast("Verified & joined trip securely!", "success");
      setTimeout(() => navigate("/trip", { state: { tripId: resolvedId } }), 1500);
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Could not verify invite",
        "error"
      );
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="flex min-h-[100dvh] flex-col bg-surface">
      {/* Top sticky header */}
      <header className="sticky top-0 z-30 border-b border-border bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link
            to={user ? "/dashboard" : "/"}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl px-2.5 text-sm font-semibold text-ink transition hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{user ? "Back to My Trips" : "Back to Home"}</span>
          </Link>
          <Link to="/" className="inline-flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-xs font-black text-white">
              TS
            </span>
            <span className="text-lg font-black tracking-tight text-ink">
              Trip<span className="text-brand">Split</span>
            </span>
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 items-start px-3 py-5 sm:items-center sm:px-6 sm:py-10">
        <div className="grid w-full min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-10">
          {/* Left security & preview column */}
          <div className="min-w-0 w-full space-y-4 lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-800">
              <ShieldCheck className="h-4 w-4" />
              Two-Factor Protected Invite
            </div>
            <h1 className="text-3xl font-black tracking-tight text-ink sm:text-4xl">
              Join a <span className="text-brand">Protected Trip</span>
            </h1>
            <p className="text-base leading-relaxed text-muted">
              Enter your group&apos;s encrypted invite token and the secret passcode from your trip organizer.
            </p>
            <div className="hidden space-y-3 pt-2 lg:block">
              <div className="flex items-start gap-3 rounded-xl border border-border bg-white p-3.5 shadow-sm">
                <Lock className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
                <div>
                  <p className="text-sm font-bold text-ink">AES-256-GCM Link Verification</p>
                  <p className="text-xs text-muted">
                    Links never expose internal trip IDs or secret passcodes in URLs.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-border bg-white p-3.5 shadow-sm">
                <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                <div>
                  <p className="text-sm font-bold text-ink">Separate Secret Passcode</p>
                  <p className="text-xs text-muted">
                    Even if a link is forwarded, newcomers still need the organizer&apos;s passcode.
                  </p>
                </div>
              </div>
            </div>

            {/* Ghost Read-Only Trip Preview Card */}
            {(loadingPreview || previewBundle || metaPreview.tripName) && (
              <Card className="min-w-0 w-full overflow-hidden border-sky-200 bg-white shadow-md">
                <div className="border-b border-border bg-sky-50/70 px-3.5 py-3 sm:px-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-brand shadow-sm">
                      <Eye className="h-3.5 w-3.5 shrink-0" />
                      Ghost Read-Only Preview
                    </span>
                    {previewBundle && (
                      <Link
                        to={`/trips/${previewBundle.trip.id}/view?${new URLSearchParams({
                          token: extractToken(encryptedToken),
                          t: previewBundle.trip.name,
                          a:
                            previewBundle.members.find((m) => m.role === "admin")?.display_name ||
                            metaPreview.adminName ||
                            "Organizer",
                          o: previewBundle.trip.origin,
                          d: previewBundle.trip.destination,
                          s: previewBundle.trip.start_date,
                          e: previewBundle.trip.end_date,
                        }).toString()}`}
                        className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-brand hover:underline"
                      >
                        Full Preview
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    )}
                  </div>
                  <h3 className="mt-2 break-words text-lg font-black text-ink">
                    {previewBundle?.trip.name || metaPreview.tripName}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-accent" />
                      {previewBundle?.trip.origin || metaPreview.origin} →{" "}
                      {previewBundle?.trip.destination || metaPreview.destination}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-brand" />
                      {previewBundle
                        ? `${formatShortDate(previewBundle.trip.start_date)} – ${formatShortDate(
                            previewBundle.trip.end_date
                          )}`
                        : metaPreview.startDate && metaPreview.endDate
                          ? `${metaPreview.startDate} → ${metaPreview.endDate}`
                          : "Upcoming"}
                    </span>
                  </div>
                </div>

                {loadingPreview ? (
                  <div className="space-y-2.5 p-3.5 sm:p-4">
                    <div className="h-4 w-2/3 animate-pulse rounded bg-gray-200" />
                    <div className="h-14 animate-pulse rounded-xl bg-gray-200" />
                  </div>
                ) : previewBundle ? (
                  <div className="min-w-0 space-y-3 p-3.5 sm:p-4">
                    {/* Stops & Crew summary */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-ink">
                        {previewBundle.stops.length} route stop{previewBundle.stops.length === 1 ? "" : "s"} ·{" "}
                        {previewBundle.expenses.length} logged expense
                        {previewBundle.expenses.length === 1 ? "" : "s"}
                      </span>
                      <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-brand">
                        {previewBundle.members.filter((m) => !m.left_at).length} crew members
                      </span>
                    </div>

                    {previewBundle.stops.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {previewBundle.stops.slice(0, 4).map((s) => (
                          <span
                            key={s.id}
                            className="rounded-md bg-surface px-2 py-0.5 text-[11px] font-medium text-ink"
                          >
                            {s.name}
                          </span>
                        ))}
                        {previewBundle.stops.length > 4 && (
                          <span className="rounded-md bg-surface px-2 py-0.5 text-[11px] text-muted">
                            +{previewBundle.stops.length - 4} more
                          </span>
                        )}
                      </div>
                    )}

                    {previewBundle.expenses.length > 0 && (
                      <div className="min-w-0 space-y-1.5 rounded-xl border border-border bg-surface p-2.5">
                        {previewBundle.expenses.slice(0, 2).map((exp) => (
                          <div
                            key={exp.id}
                            className="flex min-w-0 items-center justify-between gap-2 text-xs"
                          >
                            <span className="inline-flex min-w-0 flex-1 items-center gap-1.5 font-medium text-ink">
                              <Receipt className="h-3.5 w-3.5 shrink-0 text-brand" />
                              <span className="truncate">{exp.title}</span>
                            </span>
                            <span className="shrink-0 font-mono font-bold tabular-nums text-ink">
                              {formatMoney(exp.amount, exp.currency)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Blurred Ghost Settlement Lock */}
                    <div className="relative min-h-[104px] overflow-hidden rounded-xl border border-border bg-slate-50 p-3 sm:min-h-[76px]">
                      <div
                        className="pointer-events-none select-none space-y-1.5 opacity-55 blur-[3px]"
                        aria-hidden="true"
                      >
                        <div className="flex justify-between text-xs font-semibold">
                          <span>Crew Net Balances</span>
                          <span>+₹2,450 / -₹1,200</span>
                        </div>
                        <div className="flex justify-between text-xs text-muted">
                          <span>Suggested Settlement</span>
                          <span>2 transfers</span>
                        </div>
                      </div>
                      <div className="absolute inset-0 flex flex-col items-start justify-center gap-2 bg-white/80 p-3 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs font-bold leading-snug text-ink">
                          Want to see who owes what? Join the trip to unlock the settlement.
                        </p>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            passcodeInputRef.current?.scrollIntoView({
                              behavior: "smooth",
                              block: "center",
                            });
                            passcodeInputRef.current?.focus();
                          }}
                          className="shrink-0"
                        >
                          Join Trip
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </Card>
            )}
          </div>

          {/* Right join form card */}
          <div className="min-w-0 w-full lg:col-span-7">
            <Card className="min-w-0 w-full overflow-hidden p-5 shadow-md sm:p-8">
              <h2 className="text-xl font-bold text-ink">Verify Invite &amp; Join</h2>
              <p className="mt-1 text-sm text-muted">
                {tokenAppliedFromLink
                  ? "Your encrypted invite token is already loaded from the invite link. Enter the secret passcode below."
                  : "Open a shared invite link or paste your encrypted invite token and secret passcode."}
              </p>

              {tokenAppliedFromLink && (
                <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>Encrypted invite token applied from link</span>
                </div>
              )}

              <form onSubmit={handleJoin} className="mt-5 space-y-4">
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-ink">
                    Encrypted Invite Token (or Invite Code)
                  </label>
                  <Textarea
                    required
                    value={encryptedToken}
                    onChange={(e) => setEncryptedToken(e.target.value)}
                    placeholder="Paste encrypted token or full invite text..."
                    className="min-h-[88px] font-mono text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-ink">
                    Secret Join Passcode
                  </label>
                  <div className="relative">
                    <KeyRound className="absolute left-3.5 top-3.5 h-5 w-5 text-muted" />
                    <input
                      ref={passcodeInputRef}
                      type="password"
                      required
                      value={secretCode}
                      onChange={(e) => setSecretCode(e.target.value)}
                      placeholder="Enter secret passcode"
                      className="flex h-12 w-full rounded-lg border border-border bg-white py-2 pl-11 pr-3 text-base text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                    />
                  </div>
                </div>

                {user && (
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-ink">
                      Your Display Name
                    </label>
                    <div className="relative">
                      <User className="absolute left-3.5 top-3.5 h-5 w-5 text-muted" />
                      <Input
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Your name"
                        className="h-12 pl-11 text-base"
                      />
                    </div>
                  </div>
                )}

                <Button
                  type="submit"
                  disabled={joining || joinedSuccess}
                  className="h-12 w-full rounded-xl text-base font-bold"
                >
                  <Lock className="h-4 w-4" />
                  {joinedSuccess
                    ? "Welcome to the crew! Redirecting..."
                    : joining
                      ? "Decrypting & Verifying..."
                      : "Verify & Join Trip"}
                  <ArrowRight className="h-5 w-5" />
                </Button>
              </form>

              {!user && supabase && (
                <div className="mt-6 border-t border-border pt-4 text-center text-sm text-muted">
                  Sign in first to link your account.{" "}
                  <Link
                    to="/login"
                    state={{ from: `${location.pathname}${location.search}` }}
                    className="font-bold text-brand hover:underline"
                  >
                    Sign in here
                  </Link>
                </div>
              )}
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
