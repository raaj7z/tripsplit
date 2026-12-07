import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Mail, Lock, ArrowRight, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, Input } from "@/components/ui/primitives";
import { useToast } from "@/components/providers";

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const nextPath =
    ((location.state as { from?: string } | null)?.from) || "/dashboard";
  const { toast } = useToast();
  const supabase = createClient();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [magicSent, setMagicSent] = useState(false);

  async function handlePasswordLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) {
      toast("Supabase env vars not set — opening Demo Trip instead.", "info");
      navigate("/demo");
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) {
      toast(error.message, "error");
      return;
    }
    toast("Welcome back!", "success");
    navigate(nextPath);
  }

  async function handleMagicLink() {
    if (!supabase || !email) {
      toast("Enter your email address first", "error");
      return;
    }
    setLoading(true);
    const redirectTo = `${window.location.origin}${nextPath}`;
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirectTo },
    });
    setLoading(false);
    if (error) {
      toast(error.message, "error");
      return;
    }
    setMagicSent(true);
    toast("Magic link sent! Check your inbox.", "success");
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-4 py-12">
      <div className="w-full max-w-md space-y-5">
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
            Sign in to collaborate on trips & live expenses
          </p>
        </div>

        {!supabase && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            Supabase environment variables are not configured in this environment.
            You can test the full app immediately in the{" "}
            <Link to="/demo" className="font-bold underline">
              Rajasthan Live Demo
            </Link>
            .
          </div>
        )}

        <Card>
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
              onClick={handleMagicLink}
              className="w-full"
            >
              Send Magic Link Instead
            </Button>

            {magicSent && (
              <p className="text-center text-xs font-medium text-positive">
                Magic link sent to {email}
              </p>
            )}
          </form>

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

        <div className="text-center">
          <Link
            to="/demo"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Or explore the prefilled Rajasthan Demo Trip without logging in
          </Link>
        </div>
      </div>
    </div>
  );
}
