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
  ShieldCheck,
  MapPin,
  Scale,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, Input } from "@/components/ui/primitives";
import { useAuth, useToast } from "@/components/providers";
import { GoogleIcon } from "@/components/shared/GoogleIcon";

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
  const [googleLoading, setGoogleLoading] = useState(false);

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

  async function handleGoogleSignIn() {
    if (!supabase) {
      toast("Supabase is not configured in this environment.", "error");
      return;
    }
    setGoogleLoading(true);
    sessionStorage.setItem("tripsplit_oauth_next", nextPath);
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        skipBrowserRedirect: true,
        queryParams: {
          prompt: "select_account",
        },
      },
    });
    if (error) {
      setGoogleLoading(false);
      toast(error.message, "error");
      return;
    }
    if (data?.url) {
      window.location.assign(data.url);
    }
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
    <div className="flex min-h-[100dvh] flex-col bg-surface">
      {/* Top sticky navigation header */}
      <header className="sticky top-0 z-30 border-b border-border bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link
            to="/"
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl px-2.5 text-sm font-semibold text-ink transition hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Home</span>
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

      {/* Main comfortable responsive workspace */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 items-start px-4 py-6 sm:items-center sm:px-6 sm:py-10">
        <div className="grid w-full min-w-0 grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left info column */}
          <div className="min-w-0 w-full space-y-4 lg:col-span-5">
            <h1 className="text-3xl font-black tracking-tight text-ink sm:text-4xl">
              Welcome back to <span className="text-brand">TripSplit</span>
            </h1>
            <p className="text-base leading-relaxed text-muted">
              Sign in to access your trip itineraries, group expenses, and instant settlements.
            </p>
            <div className="hidden space-y-3 pt-2 lg:block">
              <div className="flex items-start gap-3 rounded-xl border border-border bg-white p-3.5 shadow-sm">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-positive" />
                <div>
                  <p className="text-sm font-bold text-ink">1-Tap Google or Email Code</p>
                  <p className="text-xs text-muted">
                    Protected verification with automatic brute-force lockout.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-border bg-white p-3.5 shadow-sm">
                <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                <div>
                  <p className="text-sm font-bold text-ink">Collaborative Stop Map</p>
                  <p className="text-xs text-muted">
                    Origin, stops, travel modes &amp; stay duration synced live.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-border bg-white p-3.5 shadow-sm">
                <Scale className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
                <div>
                  <p className="text-sm font-bold text-ink">Minimal Settlement Math</p>
                  <p className="text-xs text-muted">
                    Instantly shows who owes whom across all trip currencies.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right auth card */}
          <div className="min-w-0 w-full lg:col-span-7">
            <Card className="min-w-0 w-full overflow-hidden p-5 shadow-md sm:p-8">
              <h2 className="text-xl font-bold text-ink">
                {otpMode ? "Verify With Email Code" : "Sign In to Your Account"}
              </h2>
              <p className="mt-1 text-sm text-muted">
                {otpMode
                  ? `Enter the 6-digit code sent to ${email}`
                  : "Choose Google sign-in, password, or a 6-digit email code."}
              </p>

              {!otpMode && (
                <div className="mt-5">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={googleLoading || loading || !supabase}
                    onClick={() => void handleGoogleSignIn()}
                    className="h-12 w-full rounded-xl text-base font-semibold"
                  >
                    <GoogleIcon className="h-5 w-5" />
                    {googleLoading ? "Redirecting to Google..." : "Continue with Google"}
                  </Button>

                  <div className="my-5 flex items-center gap-3">
                    <div className="h-px flex-1 bg-border" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                      or with email
                    </span>
                    <div className="h-px flex-1 bg-border" />
                  </div>
                </div>
              )}

              {otpMode ? (
                <form onSubmit={handleVerifyOtp} className="mt-5 space-y-5">
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-ink">
                      6-Digit Email Code
                    </label>
                    <div className="relative">
                      <KeyRound className="absolute left-3.5 top-3.5 h-5 w-5 text-muted" />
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
                        className="h-12 pl-11 text-center font-mono text-xl font-bold tracking-[0.35em]"
                      />
                    </div>
                  </div>

                  {otpError && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                        <p className="font-semibold">{otpError}</p>
                      </div>
                    </div>
                  )}

                  <Button
                    type="submit"
                    disabled={loading || isLocked}
                    className="h-12 w-full rounded-xl text-base font-bold"
                  >
                    {loading ? "Verifying..." : "Verify Code & Sign In"}
                    <ArrowRight className="h-5 w-5" />
                  </Button>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-sm">
                    <button
                      type="button"
                      disabled={resendCooldown > 0 || loading || isLocked}
                      onClick={() => void requestEmailCode(otpMode)}
                      className="inline-flex items-center gap-1.5 font-semibold text-brand hover:underline disabled:opacity-50"
                    >
                      <RefreshCw className="h-4 w-4" />
                      {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend code"}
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
                    <label className="mb-1.5 block text-sm font-semibold text-ink">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-3.5 h-5 w-5 text-muted" />
                      <Input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="aman@example.com"
                        className="h-12 pl-11 text-base"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-ink">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-3.5 h-5 w-5 text-muted" />
                      <Input
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="h-12 pl-11 text-base"
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 pt-1 sm:grid-cols-2">
                    <Button
                      type="submit"
                      disabled={loading || googleLoading}
                      className="h-12 w-full rounded-xl text-base font-bold"
                    >
                      {loading ? "Signing in..." : "Sign In"}
                      <ArrowRight className="h-4 w-4" />
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      disabled={loading || googleLoading || !supabase}
                      onClick={() => void requestEmailCode("email")}
                      className="h-12 w-full rounded-xl text-sm font-semibold"
                    >
                      <KeyRound className="h-4 w-4" />
                      Email Code Login
                    </Button>
                  </div>
                </form>
              )}

              <div className="mt-6 border-t border-border pt-4 text-center text-sm text-muted">
                New to TripSplit?{" "}
                <Link
                  to="/register"
                  state={{ from: nextPath }}
                  className="font-bold text-brand hover:underline"
                >
                  Create an account
                </Link>
              </div>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
