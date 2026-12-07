import { createClient } from "@supabase/supabase-js";
import {
  checkOtpAttemptAllowed,
  checkOtpResendAllowed,
  clearOtpFailures,
  recordAuditEvent,
  recordOtpFailure,
} from "../lib/prompt-guard";

interface VerifyOtpReq {
  action?: "verify" | "resend";
  email?: string;
  code?: string;
  otpType?: "signup" | "email";
}

function getSupabasePublicClient() {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    "";
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    "";
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function getClientIp(req: {
  headers?: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}): string {
  const xff = req.headers?.["x-forwarded-for"];
  if (typeof xff === "string" && xff.trim()) {
    return xff.split(",")[0].trim().slice(0, 64);
  }
  if (Array.isArray(xff) && xff[0]) {
    return String(xff[0]).split(",")[0].trim().slice(0, 64);
  }
  return (req.socket?.remoteAddress || "unknown").slice(0, 64);
}

export default async function handler(
  req: {
    method?: string;
    body?: VerifyOtpReq | string;
    headers?: Record<string, string | string[] | undefined>;
    socket?: { remoteAddress?: string };
  },
  res: { status: (code: number) => { json: (data: unknown) => void } }
) {
  try {
    if (req.method !== "POST") {
      return res.status(405).json({ error: "Method not allowed" });
    }

    const body = (
      typeof req.body === "string"
        ? JSON.parse(req.body || "{}")
        : (req.body ?? {})
    ) as VerifyOtpReq;

    const email = String(body.email ?? "").trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "Valid email address is required" });
    }

    const supabase = getSupabasePublicClient();
    if (!supabase) {
      return res.status(503).json({
        error: "Supabase public credentials are not configured on the server.",
      });
    }

    const ip = getClientIp(req);
    const emailKey = `otp-email:${email}`;
    const ipKey = `otp-ip:${ip}`;
    const otpType = body.otpType === "email" ? "email" : "signup";

    if (body.action === "resend") {
      const emailWait = checkOtpResendAllowed(emailKey);
      const ipWait = checkOtpResendAllowed(ipKey);
      if (!emailWait.allowed || !ipWait.allowed) {
        const waitSeconds = Math.max(emailWait.waitSeconds, ipWait.waitSeconds);
        return res.status(429).json({
          error: `Please wait ${waitSeconds}s before requesting another verification code.`,
          waitSeconds,
        });
      }

      if (otpType === "email") {
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: { shouldCreateUser: false },
        });
        if (error) {
          return res.status(400).json({ error: error.message });
        }
      } else {
        const { error } = await supabase.auth.resend({
          type: "signup",
          email,
        });
        if (error) {
          return res.status(400).json({ error: error.message });
        }
      }

      return res.status(200).json({
        ok: true,
        message: "Verification code sent to your email.",
      });
    }

    if (body.action === "verify") {
      const emailCheck = checkOtpAttemptAllowed(emailKey);
      const ipCheck = checkOtpAttemptAllowed(ipKey);
      if (!emailCheck.allowed || !ipCheck.allowed) {
        const retryAfter = Math.max(
          emailCheck.retryAfterSeconds,
          ipCheck.retryAfterSeconds
        );
        const mins = Math.max(1, Math.ceil(retryAfter / 60));
        return res.status(429).json({
          error: `Too many incorrect verification attempts. Locked for ${mins} minute(s).`,
          locked: true,
          retryAfterSeconds: retryAfter,
          remainingAttempts: 0,
        });
      }

      const code = String(body.code ?? "").replace(/\s+/g, "");
      if (!/^\d{6,8}$/.test(code)) {
        return res.status(400).json({
          error: "Enter the numeric verification code from your email.",
          remainingAttempts: Math.min(
            emailCheck.remainingAttempts,
            ipCheck.remainingAttempts
          ),
        });
      }

      const { data, error } = await supabase.auth.verifyOtp({
        email,
        token: code,
        type: otpType,
      });

      if (error || !data.session) {
        const failEmail = recordOtpFailure(emailKey);
        const failIp = recordOtpFailure(ipKey);
        const locked = failEmail.locked || failIp.locked;
        const remainingAttempts = Math.min(
          failEmail.remainingAttempts,
          failIp.remainingAttempts
        );

        if (locked) {
          recordAuditEvent(
            "otp_bruteforce_locked",
            `Locked OTP verification for ${email} from ${ip} after repeated failures`
          );
          return res.status(429).json({
            error:
              "Too many incorrect verification codes. Locked for 15 minutes to prevent brute-forcing.",
            locked: true,
            retryAfterSeconds: Math.max(
              failEmail.retryAfterSeconds,
              failIp.retryAfterSeconds
            ),
            remainingAttempts: 0,
          });
        }

        return res.status(401).json({
          error:
            (error?.message || "Invalid or expired verification code") +
            ` (${remainingAttempts} attempt${remainingAttempts === 1 ? "" : "s"} remaining).`,
          locked: false,
          remainingAttempts,
        });
      }

      clearOtpFailures(emailKey);
      clearOtpFailures(ipKey);

      return res.status(200).json({
        ok: true,
        session: {
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        },
        user: data.user,
      });
    }

    return res.status(400).json({ error: "Invalid action" });
  } catch (err) {
    return res.status(500).json({
      error:
        err instanceof Error ? err.message : "Email verification server error",
    });
  }
}
