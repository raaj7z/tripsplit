import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { getGoogleClientId } from "@/lib/supabase/config";
import { useAuth, useToast } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { GoogleIcon } from "@/components/shared/GoogleIcon";

interface GoogleCredentialResponse {
  credential: string;
}

interface GoogleAccountsId {
  initialize: (cfg: {
    client_id: string;
    nonce?: string;
    callback: (res: GoogleCredentialResponse) => void;
    ux_mode?: "popup" | "redirect";
    auto_select?: boolean;
    itp_support?: boolean;
    use_fedcm_for_prompt?: boolean;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      theme?: "outline" | "filled_blue" | "filled_black";
      size?: "large" | "medium" | "small";
      text?: "signin_with" | "signup_with" | "continue_with";
      shape?: "rectangular" | "pill";
      width?: number;
    }
  ) => void;
  prompt: () => void;
  cancel?: () => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

async function generateNoncePair(): Promise<{ rawNonce: string; hashedNonce: string }> {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const rawNonce = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const encoded = new TextEncoder().encode(rawNonce);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  const hashedNonce = Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
  return { rawNonce, hashedNonce };
}

export function GoogleAuthButton({
  nextPath,
  mode = "signin",
  disabled = false,
  fallbackLoading = false,
  onFallbackOAuth,
}: {
  nextPath: string;
  mode?: "signin" | "signup";
  disabled?: boolean;
  fallbackLoading?: boolean;
  onFallbackOAuth: () => void;
}) {
  const googleClientId = getGoogleClientId();
  const supabase = createClient();
  const { refreshAuth } = useAuth();
  const { toast } = useToast();

  const btnHostRef = useRef<HTMLDivElement | null>(null);
  const [gsiReady, setGsiReady] = useState(false);
  const [signingInGsi, setSigningInGsi] = useState(false);

  useEffect(() => {
    if (!googleClientId || !supabase || typeof window === "undefined") {
      return;
    }

    let cancelled = false;
    let scriptEl = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );

    const initGsi = async () => {
      if (cancelled || !window.google?.accounts?.id || !btnHostRef.current) return;
      try {
        const { rawNonce, hashedNonce } = await generateNoncePair();
        if (cancelled || !window.google?.accounts?.id || !btnHostRef.current) return;

        window.google.accounts.id.initialize({
          client_id: googleClientId,
          nonce: hashedNonce,
          ux_mode: "popup",
          auto_select: false,
          itp_support: true,
          use_fedcm_for_prompt: true,
          callback: async (response: GoogleCredentialResponse) => {
            if (!response.credential) return;
            setSigningInGsi(true);
            try {
              const { error } = await supabase.auth.signInWithIdToken({
                provider: "google",
                token: response.credential,
                nonce: rawNonce,
              });
              if (error) {
                throw new Error(error.message);
              }
              await refreshAuth();
              window.location.replace(nextPath.startsWith("/") ? nextPath : "/dashboard");
            } catch (err) {
              setSigningInGsi(false);
              toast(
                err instanceof Error ? err.message : "Could not complete Google sign-in",
                "error"
              );
            }
          },
        });

        btnHostRef.current.innerHTML = "";
        const width = Math.min(380, Math.max(240, btnHostRef.current.offsetWidth || 320));
        window.google.accounts.id.renderButton(btnHostRef.current, {
          theme: "outline",
          size: "large",
          text: mode === "signup" ? "signup_with" : "continue_with",
          shape: "rectangular",
          width,
        });
        setGsiReady(true);

        // Trigger native in-page Google One-Tap bottom sheet
        window.google.accounts.id.prompt();
      } catch {
        setGsiReady(false);
      }
    };

    if (window.google?.accounts?.id) {
      void initGsi();
    } else {
      if (!scriptEl) {
        scriptEl = document.createElement("script");
        scriptEl.src = "https://accounts.google.com/gsi/client";
        scriptEl.async = true;
        scriptEl.defer = true;
        document.head.appendChild(scriptEl);
      }
      scriptEl.addEventListener("load", initGsi);
    }

    return () => {
      cancelled = true;
      scriptEl?.removeEventListener("load", initGsi);
      window.google?.accounts?.id?.cancel?.();
    };
  }, [googleClientId, mode, nextPath, refreshAuth, supabase, toast]);

  return (
    <div className="space-y-2">
      {googleClientId && (
        <div
          ref={btnHostRef}
          className={`flex min-h-[44px] w-full justify-center overflow-hidden rounded-xl ${
            gsiReady ? "block" : "hidden"
          }`}
        />
      )}

      {(!googleClientId || !gsiReady) && (
        <Button
          type="button"
          variant="outline"
          disabled={disabled || fallbackLoading || signingInGsi}
          onClick={onFallbackOAuth}
          className="h-12 w-full rounded-xl text-base font-semibold"
        >
          <GoogleIcon className="h-5 w-5" />
          {signingInGsi || fallbackLoading
            ? "Connecting to Google..."
            : mode === "signup"
              ? "Sign up with Google"
              : "Continue with Google"}
        </Button>
      )}

      {googleClientId && gsiReady && (
        <button
          type="button"
          disabled={disabled || fallbackLoading || signingInGsi}
          onClick={onFallbackOAuth}
          className="block w-full text-center text-xs font-medium text-muted hover:text-brand hover:underline"
        >
          {signingInGsi
            ? "Completing in-page Google sign-in..."
            : "Or use redirect sign-in instead"}
        </button>
      )}
    </div>
  );
}
