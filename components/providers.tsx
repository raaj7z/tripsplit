"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type ToastVariant = "success" | "error" | "info";

interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  toast: (message: string, variant?: ToastVariant) => void;
}

interface AuthContextValue {
  user: User | null;
  ghostOpAuthed: boolean;
  loading: boolean;
  refreshAuth: () => Promise<void>;
  signOut: () => Promise<void>;
}

const ToastContext = createContext<ToastContextValue>({
  toast: () => {},
});

const AuthContext = createContext<AuthContextValue>({
  user: null,
  ghostOpAuthed: false,
  loading: true,
  refreshAuth: async () => {},
  signOut: async () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

export function useAuth() {
  return useContext(AuthContext);
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [ghostOpAuthed, setGhostOpAuthed] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);

  const checkGhostOp = useCallback(async () => {
    try {
      const ghostToken = sessionStorage.getItem("tripsplit_ghostop_session");
      if (!ghostToken) return false;
      const res = await fetch("/api/ghostop-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", sessionToken: ghostToken }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    const supabase = createClient();
    const [supaRes, ghostOk] = await Promise.all([
      supabase ? supabase.auth.getSession() : Promise.resolve({ data: { session: null } }),
      checkGhostOp(),
    ]);
    setUser(supaRes.data.session?.user ?? null);
    setGhostOpAuthed(ghostOk);
    setAuthLoading(false);
  }, [checkGhostOp]);

  useEffect(() => {
    const supabase = createClient();
    refreshAuth();

    if (!supabase) return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setAuthLoading(false);
    });
    return () => subscription.unsubscribe();
  }, [refreshAuth]);

  const signOut = useCallback(async () => {
    const supabase = createClient();
    if (supabase) await supabase.auth.signOut();
    sessionStorage.removeItem("tripsplit_ghostop_session");
    setUser(null);
    setGhostOpAuthed(false);
    queryClient.clear();
  }, [queryClient]);

  const toast = useCallback((message: string, variant: ToastVariant = "info") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, variant }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider
        value={{ user, ghostOpAuthed, loading: authLoading, refreshAuth, signOut }}
      >
        <ToastContext.Provider value={{ toast }}>
          {children}
          <div
            aria-live="polite"
            className="no-print fixed bottom-20 right-4 z-50 flex flex-col gap-2 md:bottom-6"
          >
            {toasts.map((t) => (
              <div
                key={t.id}
                className="flex items-center gap-2.5 rounded-xl border border-border bg-white px-4 py-3 text-sm font-medium text-ink shadow-lg"
              >
                {t.variant === "success" && (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-positive" />
                )}
                {t.variant === "error" && (
                  <AlertCircle className="h-4 w-4 shrink-0 text-negative" />
                )}
                {t.variant === "info" && (
                  <Info className="h-4 w-4 shrink-0 text-brand" />
                )}
                <span>{t.message}</span>
                <button
                  onClick={() => dismiss(t.id)}
                  className="ml-2 text-muted hover:text-ink"
                  aria-label="Close notification"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </ToastContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}
