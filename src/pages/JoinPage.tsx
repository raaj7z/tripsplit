import { useEffect, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  Sparkles,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  User,
  MapPin,
  Calendar,
  Eye,
  Receipt,
  Users,
  Link2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { fetchTripPreviewByToken } from "@/lib/trip-service";
import { formatMoney } from "@/lib/currency";
import { formatShortDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, Input } from "@/components/ui/primitives";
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
  const match = raw.match(/(?:Encrypted Token|Invite Code):\s*([^\s]+)/i);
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
  const [showManualLinkInput, setShowManualLinkInput] = useState(!urlToken);
  const [codeLetters, setCodeLetters] = useState<string[]>(["", "", "", "", ""]);
  const [displayName, setDisplayName] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinedSuccess, setJoinedSuccess] = useState(false);
  const [previewBundle, setPreviewBundle] = useState<TripBundle | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const codeBoxRefs = useRef<(HTMLInputElement | null)[]>([]);

  const joinedCode = codeLetters.join("").toUpperCase();

  function focusFirstCodeBox() {
    const firstBox = codeBoxRefs.current[0];
    if (!firstBox) return;
    firstBox.scrollIntoView({ behavior: "smooth", block: "center" });
    firstBox.focus();
  }

  function applyPastedLetters(raw: string, startIdx = 0) {
    const clean = raw.replace(/[^a-zA-Z]/g, "").toUpperCase();
    if (!clean) return;
    setCodeLetters((prev) => {
      const next = [...prev];
      const base = clean.length >= 4 ? 0 : startIdx;
      for (let i = 0; i < clean.length && base + i < 5; i += 1) {
        next[base + i] = clean[i];
      }
      const focusIdx = Math.min(4, base + clean.length);
      requestAnimationFrame(() => codeBoxRefs.current[focusIdx]?.focus());
      return next;
    });
  }

  function handleCodeBoxChange(idx: number, value: string) {
    const lettersOnly = value.replace(/[^a-zA-Z]/g, "").toUpperCase();
    if (lettersOnly.length > 1) {
      applyPastedLetters(lettersOnly, idx);
      return;
    }
    const char = lettersOnly.slice(-1);
    setCodeLetters((prev) => {
      const next = [...prev];
      next[idx] = char;
      return next;
    });
    if (char && idx < 4) {
      codeBoxRefs.current[idx + 1]?.focus();
    }
  }

  function handleCodeBoxKeyDown(
    idx: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) {
    if (e.key === "Backspace") {
      if (codeLetters[idx]) {
        setCodeLetters((prev) => {
          const next = [...prev];
          next[idx] = "";
          return next;
        });
      } else if (idx > 0) {
        setCodeLetters((prev) => {
          const next = [...prev];
          next[idx - 1] = "";
          return next;
        });
        codeBoxRefs.current[idx - 1]?.focus();
      }
      e.preventDefault();
      return;
    }
    if (e.key === "ArrowLeft" && idx > 0) {
      codeBoxRefs.current[idx - 1]?.focus();
      e.preventDefault();
    }
    if (e.key === "ArrowRight" && idx < 4) {
      codeBoxRefs.current[idx + 1]?.focus();
      e.preventDefault();
    }
  }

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
      setShowManualLinkInput(false);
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
    const codeInput = joinedCode.trim();

    if (!tokenInput) {
      toast("Open an invite link or paste your trip invite link first", "error");
      setShowManualLinkInput(true);
      return;
    }
    if (codeInput.length < 4) {
      toast("Please enter the 4 or 5 letter trip code", "error");
      focusFirstCodeBox();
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
          throw new Error(`Invite check failed (HTTP ${res.status})`);
        }
        if (!res.ok || !data.valid || !data.code) {
          throw new Error(data.error || "Invite link is invalid or expired");
        }
        resolvedCode = data.code;
      } else {
        resolvedCode = tokenInput;
      }

      if (!supabase) {
        if (
          resolvedCode.toUpperCase() === "RAJ2026X" &&
          (codeInput === "RAJGO" || codeInput === "RAJD" || codeInput === "RAJ26")
        ) {
          sessionStorage.removeItem(PENDING_JOIN_TOKEN_KEY);
          setJoinedSuccess(true);
          confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
          toast("Welcome to the crew!", "success");
          setTimeout(() => navigate("/demo"), 1500);
          return;
        }
        throw new Error("Invalid trip code for this invite link.");
      }

      if (!user) {
        toast("Sign in quickly to save your spot in this trip", "info");
        navigate("/login", { state: { from: `${location.pathname}${location.search}` } });
        return;
      }

      const nameToUse =
        displayName.trim() || user.email?.split("@")[0] || "Traveler";
      const { data: joinedTripId, error } = await supabase.rpc(
        "join_trip_by_code",
        {
          p_code: resolvedCode,
          p_secret: codeInput,
          p_display_name: nameToUse,
        }
      );
      if (error || !joinedTripId) {
        throw new Error(
          error?.message || "Invalid trip code or expired invite link"
        );
      }

      const resolvedId = joinedTripId as string;
      sessionStorage.removeItem(PENDING_JOIN_TOKEN_KEY);
      sessionStorage.setItem("tripsplit_active_trip_id", resolvedId);
      setJoinedSuccess(true);
      confetti({ particleCount: 95, spread: 72, origin: { y: 0.6 } });
      toast("Welcome to the trip!", "success");
      setTimeout(() => navigate("/trip", { state: { tripId: resolvedId } }), 1500);
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Could not join trip",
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
          {/* Left invite & preview column */}
          <div className="min-w-0 w-full space-y-4 lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full bg-sky-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-brand">
              <Sparkles className="h-4 w-4" />
              Crew Trip Invite
            </div>
            <h1 className="text-3xl font-black tracking-tight text-ink sm:text-4xl">
              Join Your <span className="text-brand">Travel Crew</span>
            </h1>
            <p className="text-base leading-relaxed text-muted">
              Preview the itinerary below and enter the short letter code from{" "}
              {metaPreview.adminName ? metaPreview.adminName : "your trip organizer"} to hop in.
            </p>
            <div className="hidden space-y-3 pt-2 lg:block">
              <div className="flex items-start gap-3 rounded-xl border border-border bg-white p-3.5 shadow-sm">
                <Eye className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
                <div>
                  <p className="text-sm font-bold text-ink">Instant Trip Preview</p>
                  <p className="text-xs text-muted">
                    Check the planned route, dates, and shared crew details before joining.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-border bg-white p-3.5 shadow-sm">
                <Users className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                <div>
                  <p className="text-sm font-bold text-ink">Quick 4–5 Letter Entry</p>
                  <p className="text-xs text-muted">
                    No long passwords—just type the alphabetical trip code your friend shared.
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
                          onClick={focusFirstCodeBox}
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

          {/* Right OTP-style join card */}
          <div className="min-w-0 w-full lg:col-span-7">
            <Card className="min-w-0 w-full overflow-hidden p-5 shadow-md sm:p-8">
              <h2 className="text-xl font-bold text-ink">Enter Your Trip Code</h2>
              <p className="mt-1 text-sm text-muted">
                {tokenAppliedFromLink
                  ? `Invite link ready! Type the 4–5 letter code from ${
                      metaPreview.adminName || "your organizer"
                    } in the boxes below.`
                  : "Paste your trip invite link and enter the 4–5 letter trip code."}
              </p>

              {tokenAppliedFromLink && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-800">
                  <span className="inline-flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>Invite link ready</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowManualLinkInput((s) => !s)}
                    className="text-xs font-semibold text-emerald-700 underline-offset-2 hover:underline"
                  >
                    {showManualLinkInput ? "Hide link" : "Change link"}
                  </button>
                </div>
              )}

              <form onSubmit={handleJoin} className="mt-5 space-y-5">
                {showManualLinkInput && (
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-ink">
                      <Link2 className="h-4 w-4 text-brand" />
                      Trip Invite Link
                    </label>
                    <Input
                      required
                      value={encryptedToken}
                      onChange={(e) => setEncryptedToken(e.target.value)}
                      placeholder="Paste shared invite link here..."
                    />
                  </div>
                )}

                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <label className="text-sm font-semibold text-ink">
                      4–5 Letter Trip Code
                    </label>
                    {joinedCode.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setCodeLetters(["", "", "", "", ""]);
                          focusFirstCodeBox();
                        }}
                        className="text-xs font-semibold text-muted hover:text-ink"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  <div
                    className="grid grid-cols-5 gap-2 sm:gap-3"
                    role="group"
                    aria-label="Trip invite code letter boxes"
                  >
                    {codeLetters.map((letter, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          codeBoxRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="text"
                        autoCapitalize="characters"
                        autoComplete="off"
                        spellCheck={false}
                        maxLength={5}
                        aria-label={`Trip code letter ${idx + 1}`}
                        value={letter}
                        onChange={(e) => handleCodeBoxChange(idx, e.target.value)}
                        onKeyDown={(e) => handleCodeBoxKeyDown(idx, e)}
                        onPaste={(e) => {
                          e.preventDefault();
                          applyPastedLetters(
                            e.clipboardData.getData("text"),
                            idx
                          );
                        }}
                        placeholder="·"
                        className={`h-14 w-full min-w-0 rounded-xl border-2 text-center font-mono text-xl font-black uppercase tracking-wider text-ink transition focus:border-brand focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand/20 sm:h-16 sm:text-2xl ${
                          letter
                            ? "border-brand bg-sky-50/50"
                            : "border-border bg-surface"
                        }`}
                      />
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-muted">
                    Type letters A–Z one box at a time (or paste the whole code).
                  </p>
                </div>

                {user && (
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-ink">
                      Your Name in Trip
                    </label>
                    <div className="relative">
                      <User className="absolute left-3.5 top-3.5 h-5 w-5 text-muted" />
                      <Input
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Your display name"
                        className="h-12 pl-11 text-base"
                      />
                    </div>
                  </div>
                )}

                <Button
                  type="submit"
                  disabled={joining || joinedSuccess || joinedCode.length < 4}
                  className="h-12 w-full rounded-xl text-base font-bold"
                >
                  {joinedSuccess
                    ? "Welcome to the crew! Redirecting..."
                    : joining
                      ? "Checking invite..."
                      : "Join Trip"}
                  <ArrowRight className="h-5 w-5" />
                </Button>
              </form>

              {!user && supabase && (
                <div className="mt-6 border-t border-border pt-4 text-center text-sm text-muted">
                  Sign in first to save this trip to your account.{" "}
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
