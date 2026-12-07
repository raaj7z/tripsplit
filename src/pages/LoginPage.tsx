import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  Mail,
  Lock,
  ArrowRight,
  ArrowLeft,
  KeyRound,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, Input } from "@/components/ui/primitives";
import { useAuth, useToast } from "@/components/providers";

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const nextPath =
    ((location.state as { from?: string } | null)?.from) || "/dashboard";
  const { toast } = useToast();
  const { user, loading: authLoading, refreshAuth } = useAuth();
  const supabase = createClient();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  // Email OTP code verification state ("email" for passwordless login, "signup" for unconfirmed account)
  const [otpMode, setOtpMode] = useState<"email" | "signup" | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [otpError, setOtpError] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  if (!authLoading && user) {
    return <Navigate to={nextPath} replace />;
  }

  async function requestEmailCode(mode: "email" | "signup") {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      toast("Enter your email address first", "error");
      return;
    }
    setLoading(true);
    setOtpError(null);
    setIsLocked(false);
    try {
      const res = await fetch("/api/verify-email-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "resend",
          email: cleanEmail,
          otpType: mode,
        }),
      });
      const raw = await res.text();
      let json: { ok?: boolean; error?: string; waitSeconds?: number } = {};
      try {
        json = JSON.parse(raw) as typeof json;
      } catch {
        throw new Error(`Email code server returned HTTP ${res.status}`);
      }
      if (!res.ok) {
        if (json.waitSeconds) setResendCooldown(json.waitSeconds);
        throw new Error(json.error || "Could not send verification code");
      }
      setOtpMode(mode);
      setOtpCode("");
      setResendCooldown(60);
      toast(`Verification code sent to ${cleanEmail}`, "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not send code";
      setOtpError(msg);
      toast(msg, "error");
    } finally {
      setLoading(false);
    }
  }

  async function handlePasswordLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) {
      toast("Supabase is not configured in this environment.", "error");
      return;
    }
    setLoading(true);
    const cleanEmail = email.trim();
    const { error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (error) {
      setLoading(false);
      if (error.message.toLowerCase().includes("email not confirmed")) {
        toast("Your email needs code verification. Sending code...", "info");
        await requestEmailCode("signup");
        return;
      }
      toast(error.message, "error");
      return;
    }
    await refreshAuth();
    setLoading(false);
    toast("Welcome back!", "success");
    navigate(nextPath, { replace: true });
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !otpMode) return;
    const cleanCode = otpCode.replace(/\D/g, "");
    if (cleanCode.length < 6) {
      setOtpError("Enter the 6-digit code sent to your email.");
      return;
    }
    setLoading(true);
    setOtpError(null);
    try {
      const res = await fetch("/api/verify-email-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify",
          email: email.trim(),
          code: cleanCode,
          otpType: otpMode,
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
        throw new Error(json.error || "Invalid or expired code");
      }

      await supabase.auth.setSession({
        access_token: json.session.access_token,
        refresh_token: json.session.refresh_token,
      });
      await refreshAuth();
      toast("Verified & signed in!", "success");
      navigate(nextPath, { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Verification failed";
      setOtpError(msg);
      toast(msg, "error");
    } finally {
      setLoading(false);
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
            {otpMode
              ? `Enter the 6-digit verification code sent to ${email}`
              : "Sign in to manage your trips & group expenses"}
          </p>
        </div>

        <Card>
          {otpMode ? (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink">
                  6-Digit Email Code
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-3.5 h-4 w-4 text-muted" />
                  <Input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    maxLength={8}
                    disabled={isLocked}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                    placeholder="000000"
                    className="pl-9 text-center font-mono text-lg font-bold tracking-[0.35em]"
                  />
                </div>
              </div>

              {otpError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <p className="font-semibold">{otpError}</p>
                  </div>
                </div>
              )}

              <Button type="submit" disabled={loading || isLocked} className="w-full">
                {loading ? "Verifying..." : "Verify Code & Sign In"}
                <ArrowRight className="h-4 w-4" />
              </Button>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <button
                  type="button"
                  disabled={resendCooldown > 0 || loading || isLocked}
                  onClick={() => void requestEmailCode(otpMode)}
                  className="inline-flex items-center gap-1.5 font-semibold text-brand hover:underline disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {resendCooldown > 0
                    ? `Resend in ${resendCooldown}s`
                    : "Resend code"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOtpMode(null);
                    setOtpCode("");
                    setOtpError(null);
                  }}
                  className="font-medium text-muted hover:text-ink"
                >
                  Use password instead
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handlePasswordLogin} className="space-y-4">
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
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="pl-9"
                  />
                </div>
              </div>

              <Button type="submit" disabled={loading} className="w-full">
                {loading ? "Signing in..." : "Sign In"}
                <ArrowRight className="h-4 w-4" />
              </Button>

              <Button
                type="button"
                variant="outline"
                disabled={loading || !supabase}
                onClick={() => void requestEmailCode("email")}
                className="w-full"
              >
                <KeyRound className="h-4 w-4" />
                Sign In with Email Code
              </Button>
            </form>
          )}

          <div className="mt-5 border-t border-border pt-4 text-center text-xs text-muted">
            New to TripSplit?{" "}
            <Link
              to="/register"
              state={{ from: nextPath }}
              className="font-semibold text-brand hover:underline"
            >
              Create an account
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
