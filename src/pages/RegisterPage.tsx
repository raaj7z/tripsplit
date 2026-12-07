import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { User, Mail, Lock, ArrowRight, ArrowLeft, AlertCircle } from "lucide-react";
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

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [alreadyRegistered, setAlreadyRegistered] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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

    // Supabase returns an empty identities array (with no error) when email confirmation
    // is enabled and a signup is attempted for an already-registered email address.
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
    } else {
      setLoading(false);
      toast("Check your email to confirm your account, then sign in.", "success");
      navigate("/login", { state: { from: nextPath } });
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-4 py-12">
      <div className="w-full max-w-md space-y-5">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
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
            Create your TripSplit account to join or host trips
          </p>
        </div>

        <Card>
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
                        Go to Sign In <ArrowRight className="h-3 w-3" />
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            )}

            <Button type="submit" disabled={loading} className="w-full">
              {loading ? "Creating account..." : "Create Account"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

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
