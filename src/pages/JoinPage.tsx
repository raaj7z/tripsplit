import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ShieldCheck, KeyRound, Lock, ArrowRight, ArrowLeft, CheckCircle2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, Input, Textarea } from "@/components/ui/primitives";
import { useAuth, useToast } from "@/components/providers";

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

  useEffect(() => {
    if (urlToken) {
      setEncryptedToken(urlToken);
      setTokenAppliedFromLink(true);
      sessionStorage.setItem(PENDING_JOIN_TOKEN_KEY, urlToken);
    }
  }, [urlToken]);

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
          toast("Demo invite verified!", "success");
          navigate("/demo");
          return;
        }
        throw new Error(
          "Invalid invite credentials (or connect Supabase for live trips)."
        );
      }

      if (!user) {
        toast("Please sign in first to complete your encrypted join", "info");
        navigate("/login", { state: { from: "/join" } });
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
      toast("Verified & joined trip securely!", "success");
      navigate("/trip", { state: { tripId: resolvedId } });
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
    <div className="flex min-h-screen items-center justify-center bg-surface px-4 py-12">
      <div className="w-full max-w-md space-y-4">
        <div>
          <Link
            to={user ? "/dashboard" : "/"}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {user ? "Back to My Trips" : "Back to Home"}
          </Link>
        </div>

        <div className="text-center">
          <Link to="/" className="inline-flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-sm font-black text-white">
              TS
            </span>
            <span className="text-xl font-black text-ink">
              Trip<span className="text-brand">Split</span>
            </span>
          </Link>
        </div>

        <Card>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand">
            <ShieldCheck className="h-4 w-4 text-positive" />
            Encrypted Invite Verification
          </div>
          <h1 className="mt-2 text-xl font-black tracking-tight text-ink">
            Join a Protected Trip
          </h1>
          <p className="mt-1 text-xs text-muted">
            {tokenAppliedFromLink
              ? "Your encrypted invite token is already loaded from the invite link. Enter the secret passcode from your trip organizer."
              : "Open a shared invite link or paste the encrypted invite token and enter the secret passcode from your trip organizer."}
          </p>

          {tokenAppliedFromLink && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>Encrypted invite token applied from link</span>
            </div>
          )}

          <form onSubmit={handleJoin} className="mt-4 space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">
                Encrypted Invite Token (or Invite Code)
              </label>
              <Textarea
                required
                value={encryptedToken}
                onChange={(e) => setEncryptedToken(e.target.value)}
                placeholder="Paste encrypted token or full invite text..."
                className="min-h-[76px] font-mono text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">
                Secret Join Passcode
              </label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-3 h-4 w-4 text-muted" />
                <Input
                  type="password"
                  required
                  value={secretCode}
                  onChange={(e) => setSecretCode(e.target.value)}
                  placeholder="Enter secret passcode"
                  className="pl-9"
                />
              </div>
            </div>

            {user && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink">
                  Your Display Name
                </label>
                <Input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name"
                />
              </div>
            )}

            <Button
              type="submit"
              disabled={joining}
              className="w-full"
              size="lg"
            >
              <Lock className="h-4 w-4" />
              {joining ? "Decrypting & Verifying..." : "Verify & Join Trip"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          {!user && supabase && (
            <div className="mt-4 border-t border-border pt-3 text-center text-xs text-muted">
              Sign in first to link your account.{" "}
              <Link
                to="/login"
                state={{ from: "/join" }}
                className="font-semibold text-brand hover:underline"
              >
                Sign in here
              </Link>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
