import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  User,
  Mail,
  Lock,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  ShieldCheck,
  KeyRound,
  RefreshCw,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, Input } from "@/components/ui/primitives";
import { useAuth, useToast } from "@/components/providers";

export default function RegisterPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const nextPath =
    ((location.state as { from?: string } | null)?.from) || "/dashboard";
  const { toast } = useToast();
  const { user, loading: authLoading, refreshAuth } = useAuth();
  const supabase = createClient();

  const [step, setStep] = useState<"register" | "verify">("register");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [alreadyRegistered, setAlreadyRegistered] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  if (!authLoading && user) {
    return <Navigate to={nextPath} replace />;
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) {
      toast("Supabase is not configured in this environment.", "error");
      return;
    }
    setLoading(true);
    setAlreadyRegistered(false);
    setErrorMessage(null);
    setIsLocked(false);

    const normalizedEmail = email.trim();
    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
      options: { data: { display_name: displayName.trim() } },
    });

    if (error) {
      setLoading(false);
      const lower = error.message.toLowerCase();
      if (
        lower.includes("already registered") ||
        lower.includes("already exists") ||
        lower.includes("user already")
      ) {
        setAlreadyRegistered(true);
        const msg =
          "This email is already registered. Please sign in to your existing account.";
        setErrorMessage(msg);
        toast(msg, "error");
        return;
      }
      setErrorMessage(error.message);
      toast(error.message, "error");
      return;
    }

    // Supabase returns empty identities when an already-registered email attempts signup
    if (
      data.user &&
      Array.isArray(data.user.identities) &&
      data.user.identities.length === 0
    ) {
      setLoading(false);
      setAlreadyRegistered(true);
      const msg =
        "This email is already registered. Please sign in instead or reset your password.";
      setErrorMessage(msg);
      toast(msg, "error");
      return;
    }

    if (data.session) {
      await refreshAuth();
      setLoading(false);
      toast("Account created!", "success");
      navigate(nextPath, { replace: true });
      return;
    }

    setLoading(false);
    setEmail(normalizedEmail);
    setStep("verify");
    setResendCooldown(60);
    toast("Verification code sent to your email!", "success");
  }

  async function handleVerifyCode(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    const cleanCode = otpCode.replace(/\D/g, "");
    if (cleanCode.length < 6) {
      setErrorMessage("Please enter the 6-digit verification code from your email.");
      return;
    }
    setLoading(true);
    setErrorMessage(null);

    try {
      const res = await fetch("/api/verify-email-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify",
          email: email.trim(),
          code: cleanCode,
          otpType: "signup",
        }),
      });
      const raw = await res.text();
      let json: {
        ok?: boolean;
        error?: string;
        locked?: boolean;
        session?: { access_token: string; refresh_token: string };
      } = {};
      try {
        json = JSON.parse(raw) as typeof json;
      } catch {
        throw new Error(`Verification server returned HTTP ${res.status}`);
      }

      if (!res.ok || !json.ok || !json.session) {
        if (json.locked || res.status === 429) {
          setIsLocked(true);
        }
        throw new Error(json.error || "Invalid or expired verification code");
      }

      await supabase.auth.setSession({
        access_token: json.session.access_token,
        refresh_token: json.session.refresh_token,
      });
      await refreshAuth();
      toast("Email verified! Account ready.", "success");
      navigate(nextPath, { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Verification failed";
      setErrorMessage(msg);
      toast(msg, "error");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendCode() {
    if (resendCooldown > 0 || resending || isLocked) return;
    setResending(true);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/verify-email-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "resend",
          email: email.trim(),
          otpType: "signup",
        }),
      });
      const raw = await res.text();
      let json: { ok?: boolean; error?: string; waitSeconds?: number } = {};
      try {
        json = JSON.parse(raw) as typeof json;
      } catch {
        throw new Error(`Resend failed (HTTP ${res.status})`);
      }
      if (!res.ok) {
        if (json.waitSeconds) setResendCooldown(json.waitSeconds);
        throw new Error(json.error || "Could not resend code");
      }
      setResendCooldown(60);
      toast("Fresh verification code sent!", "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not resend code";
      setErrorMessage(msg);
      toast(msg, "error");
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-4 py-12">
      <div className="w-full max-w-md space-y-5">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
        </div>

        <div className="text-center">
          <Link to="/" className="inline-flex items-center gap-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand font-black text-white">
              TS
            </span>
            <span className="text-2xl font-black tracking-tight text-ink">
              Trip<span className="text-brand">Split</span>
            </span>
          </Link>
          <p className="mt-2 text-sm text-muted">
            {step === "register"
              ? "Create your TripSplit account to join or host trips"
              : "Enter the verification code sent to your inbox"}
          </p>
        </div>

        <Card>
          {step === "register" ? (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink">
                  Display Name
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-3 h-4 w-4 text-muted" />
                  <Input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Aman Sharma"
                    className="pl-9"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink">
                  Email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 h-4 w-4 text-muted" />
                  <Input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="aman@example.com"
                    className="pl-9"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-4 w-4 text-muted" />
                  <Input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="pl-9"
                  />
                </div>
              </div>

              {errorMessage && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <div className="space-y-1">
                      <p className="font-semibold">{errorMessage}</p>
                      {alreadyRegistered && (
                        <Link
                          to="/login"
                          state={{ from: nextPath }}
                          className="inline-flex items-center gap-1 font-bold text-brand hover:underline"
                        >
                          Go to Sign In <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <Button type="submit" disabled={loading} className="w-full">
                {loading ? "Sending verification code..." : "Create Account"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyCode} className="space-y-4">
              <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-3 text-xs text-sky-900">
                <div className="flex items-center gap-2 font-bold">
                  <ShieldCheck className="h-4 w-4 text-brand" />
                  Email Verification Code Sent
                </div>
                <p className="mt-1">
                  Enter the 6-digit code sent to{" "}
                  <span className="font-semibold">{email}</span>. Max 5 tries allowed before
                  temporary lockout.
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink">
                  6-Digit Verification Code
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-3.5 h-4 w-4 text-muted" />
                  <Input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    maxLength={8}
                    value={otpCode}
                    disabled={isLocked}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                    placeholder="000000"
                    className="pl-9 text-center font-mono text-lg font-bold tracking-[0.35em]"
                  />
                </div>
              </div>

              {errorMessage && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <p className="font-semibold">{errorMessage}</p>
                  </div>
                </div>
              )}

              <Button type="submit" disabled={loading || isLocked} className="w-full">
                {loading ? "Verifying code..." : "Verify & Activate Account"}
                <ArrowRight className="h-4 w-4" />
              </Button>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <button
                  type="button"
                  disabled={resendCooldown > 0 || resending || isLocked}
                  onClick={() => void handleResendCode()}
                  className="inline-flex items-center gap-1.5 font-semibold text-brand hover:underline disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${resending ? "animate-spin" : ""}`} />
                  {resendCooldown > 0
                    ? `Resend code in ${resendCooldown}s`
                    : "Resend code"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep("register");
                    setOtpCode("");
                    setErrorMessage(null);
                  }}
                  className="font-medium text-muted hover:text-ink"
                >
                  Change email
                </button>
              </div>
            </form>
          )}

          <div className="mt-5 border-t border-border pt-4 text-center text-xs text-muted">
            Already have an account?{" "}
            <Link
              to="/login"
              state={{ from: nextPath }}
              className="font-semibold text-brand hover:underline"
            >
              Sign in
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
