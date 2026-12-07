import crypto from "node:crypto";
import { timingSafeEqualStr } from "../lib/invite-crypto";
import {
  checkAdminRateLimit,
  clearAdminFailures,
  getAuditEvents,
  getPublicAiSettings,
  recordAdminFailure,
  recordAuditEvent,
  revokeInviteToken,
  updateRuntimeAiConfig,
  type AiProvider,
} from "../lib/prompt-guard";

interface GhostOpReq {
  action?:
    | "login"
    | "verify"
    | "health"
    | "public-settings"
    | "update-ai"
    | "audit"
    | "revoke-token";
  username?: string;
  password?: string;
  sessionToken?: string;
  aiChatEnabled?: boolean;
  provider?: AiProvider;
  model?: string;
  apiKey?: string;
  clearApiKey?: boolean;
  tokenToRevoke?: string;
}

const DEV_GHOST_FALLBACK = "ghostop-local-dev";

function getSigningKey(): Buffer {
  const secret =
    process.env.GHOSTOP_ADMIN_PASSWORD ||
    process.env.INVITE_TOKEN_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    DEV_GHOST_FALLBACK;
  return crypto.createHash("sha256").update(`ghostop:${secret}`).digest();
}

function signSession(username: string): string {
  const exp = Date.now() + 4 * 3600 * 1000;
  const nonce = crypto.randomBytes(10).toString("hex");
  const data = `${username}.${exp}.${nonce}`;
  const sig = crypto
    .createHmac("sha256", getSigningKey())
    .update(data)
    .digest("base64url");
  return `${data}.${sig}`;
}

function verifySession(token: string): { valid: boolean; username?: string } {
  try {
    const parts = token.split(".");
    if (parts.length !== 4) return { valid: false };
    const [username, expStr, nonce, sig] = parts;
    const exp = Number(expStr);
    if (!username || !Number.isFinite(exp) || exp < Date.now()) {
      return { valid: false };
    }
    const expected = crypto
      .createHmac("sha256", getSigningKey())
      .update(`${username}.${expStr}.${nonce}`)
      .digest("base64url");
    if (!timingSafeEqualStr(sig, expected)) return { valid: false };
    return { valid: true, username };
  } catch {
    return { valid: false };
  }
}

export default async function handler(
  req: { method?: string; body?: GhostOpReq },
  res: { status: (code: number) => { json: (data: unknown) => void } }
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const isProd =
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV === "production";
  const configuredUser = (process.env.GHOSTOP_ADMIN_USERNAME || "ghostop").trim();
  const configuredPass = (process.env.GHOSTOP_ADMIN_PASSWORD || "").trim();

  const body = (
    typeof req.body === "string"
      ? JSON.parse(req.body || "{}")
      : (req.body ?? {})
  ) as GhostOpReq;

  if (body.action === "public-settings") {
    return res.status(200).json(getPublicAiSettings());
  }

  if (body.action === "login") {
    if (isProd && !configuredPass) {
      return res.status(503).json({
        error:
          "GHOSTOP_ADMIN_PASSWORD is not configured on the server. Set it in environment variables.",
      });
    }
    if (!checkAdminRateLimit("admin")) {
      return res.status(429).json({
        error: "Too many failed admin attempts. Locked for 15 minutes.",
      });
    }

    const expectedPass = configuredPass || DEV_GHOST_FALLBACK;
    const u = String(body.username ?? "").trim();
    const p = String(body.password ?? "");

    if (
      !timingSafeEqualStr(u, configuredUser) ||
      !timingSafeEqualStr(p, expectedPass)
    ) {
      recordAdminFailure("admin");
      recordAuditEvent("admin_login_fail", `Failed login attempt for user "${u}"`);
      return res.status(401).json({ error: "Invalid admin credentials" });
    }

    clearAdminFailures("admin");
    recordAuditEvent("admin_login_ok", `Admin "${configuredUser}" authenticated`);
    return res.status(200).json({
      ok: true,
      sessionToken: signSession(configuredUser),
      username: configuredUser,
      usingDevFallback: !configuredPass,
    });
  }

  if (body.action === "verify") {
    const check = verifySession(String(body.sessionToken ?? ""));
    if (!check.valid) {
      return res.status(401).json({ valid: false });
    }
    return res.status(200).json({ valid: true, username: check.username });
  }

  // All remaining actions require a valid signed admin session
  const sessionCheck = verifySession(String(body.sessionToken ?? ""));
  if (!sessionCheck.valid) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  if (body.action === "health") {
    return res.status(200).json({
      supabaseConfigured: Boolean(
        process.env.NEXT_PUBLIC_SUPABASE_URL &&
          (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
            process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
      ),
      serviceRoleConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
      anthropicConfigured: Boolean(process.env.ANTHROPIC_API_KEY),
      inviteSecretConfigured: Boolean(process.env.INVITE_TOKEN_SECRET),
      ghostopPasswordConfigured: Boolean(configuredPass),
      environment: process.env.VERCEL_ENV || process.env.NODE_ENV || "development",
      aiSettings: getPublicAiSettings(),
    });
  }

  if (body.action === "update-ai") {
    updateRuntimeAiConfig({
      aiChatEnabled: body.aiChatEnabled,
      provider: body.provider,
      model: body.model,
      apiKey: body.apiKey,
      clearApiKey: body.clearApiKey,
    });
    return res.status(200).json({ ok: true, aiSettings: getPublicAiSettings() });
  }

  if (body.action === "audit") {
    return res.status(200).json({ events: getAuditEvents() });
  }

  if (body.action === "revoke-token") {
    if (!body.tokenToRevoke) {
      return res.status(400).json({ error: "Token required" });
    }
    revokeInviteToken(body.tokenToRevoke);
    return res.status(200).json({ ok: true });
  }

  return res.status(400).json({ error: "Invalid action" });
}
