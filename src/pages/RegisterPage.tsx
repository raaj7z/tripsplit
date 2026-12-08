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
  Users,
  Receipt,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, Input } from "@/components/ui/primitives";
import { useAuth, useToast } from "@/components/providers";
import { GoogleIcon } from "@/components/shared/GoogleIcon";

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
  const [googleLoading, setGoogleLoading] = useState(false);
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

  async function handleGoogleSignUp() {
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
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        data: { display_name: displayName.trim() },
      },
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

    if (
      data.user &&
      Array.isArray(data.user.identities) &&
      data.user.identities.length === 0
    ) {
      setLoading(false);
      setAlreadyRegistered(true);
      const msg =
        "This email is already registered. Please sign in instead or continue with Google.";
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
    <div className="flex min-h-[100dvh] flex-col bg-surface">
      {/* Top sticky header */}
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

      <main className="mx-auto flex w-full max-w-5xl flex-1 items-start px-4 py-6 sm:items-center sm:px-6 sm:py-10">
        <div className="grid w-full min-w-0 grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left highlights column */}
          <div className="min-w-0 w-full space-y-4 lg:col-span-5">
            <h1 className="text-3xl font-black tracking-tight text-ink sm:text-4xl">
              Create your <span className="text-brand">TripSplit</span> account
            </h1>
            <p className="text-base leading-relaxed text-muted">
              Host group trips, invite friends securely, and let deterministic math split every cost.
            </p>
            <div className="hidden space-y-3 pt-2 lg:block">
              <div className="flex items-start gap-3 rounded-xl border border-border bg-white p-3.5 shadow-sm">
                <Users className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
                <div>
                  <p className="text-sm font-bold text-ink">Instant Group Sync</p>
                  <p className="text-xs text-muted">
                    Add members by invite or offline roster with real-time updates.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-border bg-white p-3.5 shadow-sm">
                <Receipt className="mt-0.5 h-5 w-5 shrink-0 text-positive" />
                <div>
                  <p className="text-sm font-bold text-ink">Zero Daily Limits</p>
                  <p className="text-xs text-muted">
                    Log unlimited trip stops and expenses in any currency for free.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-border bg-white p-3.5 shadow-sm">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                <div>
                  <p className="text-sm font-bold text-ink">Verified Access Only</p>
                  <p className="text-xs text-muted">
                    Google OAuth &amp; brute-force-protected 6-digit email verification.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right registration card */}
          <div className="min-w-0 w-full lg:col-span-7">
            <Card className="min-w-0 w-full overflow-hidden p-5 shadow-md sm:p-8">
              <h2 className="text-xl font-bold text-ink">
                {step === "register" ? "Get Started in Seconds" : "Verify Your Email Code"}
              </h2>
              <p className="mt-1 text-sm text-muted">
                {step === "register"
                  ? "Sign up instantly with Google or your email + 6-digit verification code."
                  : `Enter the 6-digit code sent to ${email}.`}
              </p>

              {step === "register" && (
                <div className="mt-5">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={googleLoading || loading || !supabase}
                    onClick={() => void handleGoogleSignUp()}
                    className="h-12 w-full rounded-xl text-base font-semibold"
                  >
                    <GoogleIcon className="h-5 w-5" />
                    {googleLoading ? "Connecting to Google..." : "Continue with Google"}
                  </Button>

                  <div className="my-5 flex items-center gap-3">
                    <div className="h-px flex-1 bg-border" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                      or register with email
                    </span>
                    <div className="h-px flex-1 bg-border" />
                  </div>
                </div>
              )}

              {step === "register" ? (
                <form onSubmit={handleRegister} className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-ink">
                      Display Name
                    </label>
                    <div className="relative">
                      <User className="absolute left-3.5 top-3.5 h-5 w-5 text-muted" />
                      <Input
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Aman Sharma"
                        className="h-12 pl-11 text-base"
                      />
                    </div>
                  </div>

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
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        className="h-12 pl-11 text-base"
                      />
                    </div>
                  </div>

                  {errorMessage && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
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

                  <Button
                    type="submit"
                    disabled={loading || googleLoading}
                    className="h-12 w-full rounded-xl text-base font-bold"
                  >
                    {loading ? "Sending verification code..." : "Create Account"}
                    <ArrowRight className="h-5 w-5" />
                  </Button>
                </form>
              ) : (
                <form onSubmit={handleVerifyCode} className="mt-5 space-y-5">
                  <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900">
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
                    <label className="mb-1.5 block text-sm font-semibold text-ink">
                      6-Digit Verification Code
                    </label>
                    <div className="relative">
                      <KeyRound className="absolute left-3.5 top-3.5 h-5 w-5 text-muted" />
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
                        className="h-12 pl-11 text-center font-mono text-xl font-bold tracking-[0.35em]"
                      />
                    </div>
                  </div>

                  {errorMessage && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                        <p className="font-semibold">{errorMessage}</p>
                      </div>
                    </div>
                  )}

                  <Button
                    type="submit"
                    disabled={loading || isLocked}
                    className="h-12 w-full rounded-xl text-base font-bold"
                  >
                    {loading ? "Verifying code..." : "Verify & Activate Account"}
                    <ArrowRight className="h-5 w-5" />
                  </Button>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-sm">
                    <button
                      type="button"
                      disabled={resendCooldown > 0 || resending || isLocked}
                      onClick={() => void handleResendCode()}
                      className="inline-flex items-center gap-1.5 font-semibold text-brand hover:underline disabled:opacity-50"
                    >
                      <RefreshCw className={`h-4 w-4 ${resending ? "animate-spin" : ""}`} />
                      {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend code"}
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

              <div className="mt-6 border-t border-border pt-4 text-center text-sm text-muted">
                Already have an account?{" "}
                <Link
                  to="/login"
                  state={{ from: nextPath }}
                  className="font-bold text-brand hover:underline"
                >
                  Sign in
                </Link>
              </div>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
