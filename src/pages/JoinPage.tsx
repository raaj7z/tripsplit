import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ShieldCheck, KeyRound, Lock, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, Input, Textarea } from "@/components/ui/primitives";
import { useToast } from "@/components/providers";

export default function JoinPage() {
  const { code: routeCode = "" } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const supabase = createClient();

  const [encryptedToken, setEncryptedToken] = useState(routeCode);
  const [secretCode, setSecretCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [isAuthed, setIsAuthed] = useState(false);
  const [joining, setJoining] = useState(false);

  // Strip code from URL immediately if navigated via /join/:code
  useEffect(() => {
    if (routeCode) {
      navigate("/join", { replace: true });
    }
  }, [routeCode, navigate]);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        setIsAuthed(true);
        setDisplayName(
          (data.user.user_metadata?.display_name as string | undefined) ||
            data.user.email?.split("@")[0] ||
            ""
        );
      }
    });
  }, [supabase]);

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    const tokenInput = encryptedToken.trim();
    const secretInput = secretCode.trim();

    if (!tokenInput || !secretInput) {
      toast("Both Encrypted Invite Token and Secret Passcode are required", "error");
      return;
    }

    setJoining(true);
    try {
      // Step 1: Decrypt/verify AES-256-GCM invite token server-side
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
        const data = (await res.json()) as {
          valid?: boolean;
          code?: string;
          error?: string;
        };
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

      // Step 2: Enforce signed-in session before RPC join
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        toast("Please sign in first to complete your encrypted join", "info");
        navigate("/login", { state: { from: "/join" } });
        return;
      }

      // Step 3: Verify join code + secret passcode hash inside Postgres RPC (rate-limited)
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

      toast("Verified & joined trip securely!", "success");
      navigate(`/trips/${joinedTripId as string}`);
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
            Paste the AES-GCM encrypted invite token and enter the secret group
            passcode. Brute-force attempts are locked automatically after 5 failures.
          </p>

          <form onSubmit={handleJoin} className="mt-4 space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">
                Encrypted Invite Token (or Invite Code)
              </label>
              <Textarea
                required
                value={encryptedToken}
                onChange={(e) => setEncryptedToken(e.target.value)}
                placeholder="Paste encrypted token from your trip organizer..."
                className="min-h-[72px] font-mono text-xs"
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

            {isAuthed && (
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

          {!isAuthed && supabase && (
            <div className="mt-4 border-t border-border pt-3 text-center text-xs text-muted">
              You must sign in to complete joining.{" "}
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
