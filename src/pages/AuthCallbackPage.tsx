import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth, useToast } from "@/components/providers";

export default function AuthCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { refreshAuth } = useAuth();
  const { toast } = useToast();
  const [statusText, setStatusText] = useState("Completing secure sign-in...");

  useEffect(() => {
    let active = true;
    async function finalizeAuth() {
      const supabase = createClient();
      if (!supabase) {
        navigate("/login", { replace: true });
        return;
      }

      const errDesc =
        searchParams.get("error_description") || searchParams.get("error");
      if (errDesc) {
        if (active) {
          toast(errDesc, "error");
          navigate("/login", { replace: true });
        }
        return;
      }

      const nextRaw = searchParams.get("next") || sessionStorage.getItem("tripsplit_oauth_next") || "/dashboard";
      const safeNext = nextRaw.startsWith("/") ? nextRaw : "/dashboard";
      sessionStorage.removeItem("tripsplit_oauth_next");

      try {
        const code = searchParams.get("code");
        if (code) {
          setStatusText("Verifying Google authentication token...");
          const { data: existing } = await supabase.auth.getSession();
          if (!existing.session) {
            const { error } = await supabase.auth.exchangeCodeForSession(code);
            if (error) {
              throw new Error(error.message);
            }
          }
        }
        await refreshAuth();
        if (active) {
          // Force a clean top-level mobile load so no external OAuth zoom/viewport state carries over
          window.location.replace(safeNext);
        }
      } catch (err) {
        if (active) {
          toast(
            err instanceof Error ? err.message : "Could not complete authentication",
            "error"
          );
          navigate("/login", { replace: true });
        }
      }
    }

    void finalizeAuth();
    return () => {
      active = false;
    };
  }, [navigate, refreshAuth, searchParams, toast]);

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-surface px-4">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-white p-6 text-center shadow-sm">
        <ShieldCheck className="mx-auto h-8 w-8 animate-pulse text-brand" />
        <p className="mt-3 text-base font-bold text-ink">{statusText}</p>
        <div className="mt-4 h-2 w-full animate-pulse rounded-full bg-gray-200" />
      </div>
    </div>
  );
}
