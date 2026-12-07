import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { timingSafeEqualStr } from "../lib/invite-crypto";
import {
  checkAdminRateLimit,
  clearAdminFailures,
  clearAllAuditAndLocks,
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
    | "revoke-token"
    | "clear-locks"
    | "list-users"
    | "create-user"
    | "block-user"
    | "unblock-user"
    | "delete-user"
    | "list-trips"
    | "trip-action"
    | "toggle-demo";
  username?: string;
  password?: string;
  sessionToken?: string;
  aiChatEnabled?: boolean;
  provider?: AiProvider;
  model?: string;
  apiKey?: string;
  clearApiKey?: boolean;
  tokenToRevoke?: string;
  // User management fields
  userId?: string;
  email?: string;
  userPassword?: string;
  displayName?: string;
  // Trip management fields
  tripId?: string;
  tripOperation?: "close" | "reopen" | "delete";
  // Demo flag
  demoEnabled?: boolean;
}

const DEV_GHOST_FALLBACK = "ghostop-local-dev";
let serverDemoEnabled = true;

function cleanEnv(val: string | undefined): string {
  return (val || "").trim().replace(/^["']|["']$/g, "");
}

function getServiceRoleKey(): string {
  return (
    cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY) ||
    cleanEnv(process.env.SUPABASE_SECRET_KEY) ||
    cleanEnv(process.env.SUPABASE_SERVICE_KEY) ||
    cleanEnv(process.env.SUPABASE_SERVICE_ROLE)
  );
}

function getSupabaseAdmin() {
  const url =
    cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL) ||
    cleanEnv(process.env.VITE_SUPABASE_URL) ||
    cleanEnv(process.env.SUPABASE_URL);
  const serviceKey = getServiceRoleKey();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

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
  req: { method?: string; body?: GhostOpReq | string },
  res: { status: (code: number) => { json: (data: unknown) => void } }
) {
  try {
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
    return res.status(200).json({
      ...getPublicAiSettings(),
      demoEnabled: serverDemoEnabled,
    });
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
    const supaUrl =
      cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL) ||
      cleanEnv(process.env.VITE_SUPABASE_URL);
    const supaPub =
      cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ||
      cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
    const anyAiKey = Boolean(
      cleanEnv(process.env.ANTHROPIC_API_KEY) ||
        cleanEnv(process.env.GEMINI_API_KEY) ||
        cleanEnv(process.env.GROQ_API_KEY) ||
        cleanEnv(process.env.OPENROUTER_API_KEY) ||
        cleanEnv(process.env.AI_API_KEY)
    );
    const serviceRole = Boolean(getServiceRoleKey());
    return res.status(200).json({
      supabaseConfigured: Boolean(supaUrl && supaPub),
      serviceRoleConfigured: serviceRole,
      anthropicConfigured: anyAiKey || getPublicAiSettings().provider === "deterministic",
      externalAiKeyConfigured: anyAiKey,
      inviteSecretConfigured: Boolean(
        cleanEnv(process.env.INVITE_TOKEN_SECRET) || serviceRole || supaUrl
      ),
      customInviteSecretConfigured: Boolean(cleanEnv(process.env.INVITE_TOKEN_SECRET)),
      ghostopPasswordConfigured: Boolean(configuredPass),
      demoEnabled: serverDemoEnabled,
      environment: process.env.VERCEL_ENV || process.env.NODE_ENV || "development",
      aiSettings: getPublicAiSettings(),
    });
  }

  if (body.action === "toggle-demo") {
    if (typeof body.demoEnabled === "boolean") {
      serverDemoEnabled = body.demoEnabled;
      recordAuditEvent(
        "trip_admin_action",
        body.demoEnabled ? "Restored Demo Trip sandbox" : "Removed/disabled Demo Trip sandbox"
      );
    }
    return res.status(200).json({ ok: true, demoEnabled: serverDemoEnabled });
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

  if (body.action === "clear-locks") {
    clearAllAuditAndLocks();
    return res.status(200).json({ ok: true });
  }

  const supaAdmin = getSupabaseAdmin();

  if (body.action === "list-users") {
    if (!supaAdmin) {
      return res.status(200).json({
        requiresServiceRole: true,
        users: [],
      });
    }
    const { data, error } = await supaAdmin.auth.admin.listUsers({
      page: 1,
      perPage: 200,
    });
    if (error) return res.status(500).json({ error: error.message });

    const { data: memberRows } = await supaAdmin
      .from("trip_members")
      .select("user_id, trip_id, role, left_at");

    const memberships = (memberRows ?? []) as {
      user_id: string | null;
      trip_id: string;
      role: string;
      left_at: string | null;
    }[];

    const users = (data.users ?? []).map((u) => {
      const bannedUntil = (u as unknown as { banned_until?: string | null })
        .banned_until;
      const isBlocked = Boolean(
        bannedUntil && new Date(bannedUntil).getTime() > Date.now()
      );
      const userMemberships = memberships.filter((m) => m.user_id === u.id);
      return {
        id: u.id,
        email: u.email ?? "",
        displayName:
          (u.user_metadata?.display_name as string | undefined) ||
          u.email?.split("@")[0] ||
          "Traveler",
        createdAt: u.created_at,
        lastSignInAt: u.last_sign_in_at ?? null,
        isBlocked,
        bannedUntil: bannedUntil ?? null,
        tripCount: userMemberships.length,
        adminTripCount: userMemberships.filter((m) => m.role === "admin").length,
      };
    });

    return res.status(200).json({ requiresServiceRole: false, users });
  }

  if (body.action === "create-user") {
    if (!supaAdmin) {
      return res.status(400).json({
        error: "SUPABASE_SERVICE_ROLE_KEY is required to create Supabase users",
      });
    }
    const email = String(body.email ?? "").trim();
    const userPassword = String(body.userPassword ?? "");
    const displayName = String(body.displayName ?? "").trim() || email.split("@")[0];
    if (!email || userPassword.length < 6) {
      return res.status(400).json({
        error: "Valid email and password (min 6 chars) are required",
      });
    }
    const { data, error } = await supaAdmin.auth.admin.createUser({
      email,
      password: userPassword,
      email_confirm: true,
      user_metadata: { display_name: displayName },
    });
    if (error || !data.user) {
      return res.status(400).json({ error: error?.message || "Create failed" });
    }
    recordAuditEvent("user_created", `Created user ${email}`);
    return res.status(200).json({ ok: true, userId: data.user.id });
  }

  if (body.action === "block-user" || body.action === "unblock-user") {
    if (!supaAdmin) {
      return res.status(400).json({
        error: "SUPABASE_SERVICE_ROLE_KEY is required to block/unblock users",
      });
    }
    const uid = String(body.userId ?? "").trim();
    if (!uid) return res.status(400).json({ error: "userId required" });

    const block = body.action === "block-user";
    const { error } = await supaAdmin.auth.admin.updateUserById(uid, {
      ban_duration: block ? "876000h" : "none",
    });
    if (error) return res.status(400).json({ error: error.message });

    recordAuditEvent(
      block ? "user_blocked" : "user_unblocked",
      `${block ? "Blocked" : "Unblocked"} user ${body.email || uid}`
    );
    return res.status(200).json({ ok: true });
  }

  if (body.action === "delete-user") {
    if (!supaAdmin) {
      return res.status(400).json({
        error: "SUPABASE_SERVICE_ROLE_KEY is required to delete users",
      });
    }
    const uid = String(body.userId ?? "").trim();
    if (!uid) return res.status(400).json({ error: "userId required" });

    // Remove memberships referencing this user first, then delete Auth user
    await supaAdmin.from("trip_members").update({ user_id: null, left_at: new Date().toISOString() }).eq("user_id", uid);
    const { error } = await supaAdmin.auth.admin.deleteUser(uid);
    if (error) return res.status(400).json({ error: error.message });

    recordAuditEvent("user_deleted", `Removed user ${body.email || uid}`);
    return res.status(200).json({ ok: true });
  }

  if (body.action === "list-trips") {
    if (!supaAdmin) {
      return res.status(200).json({ requiresServiceRole: true, trips: [] });
    }
    const [tripsRes, membersRes, expensesRes] = await Promise.all([
      supaAdmin.from("trips").select("*").order("created_at", { ascending: false }).limit(100),
      supaAdmin.from("trip_members").select("trip_id, display_name, role, left_at"),
      supaAdmin.from("expenses").select("trip_id, amount_in_base"),
    ]);
    if (tripsRes.error) {
      return res.status(200).json({
        requiresServiceRole: false,
        trips: [],
        permissionError: tripsRes.error.message,
      });
    }

    const allMembers = (membersRes.data ?? []) as {
      trip_id: string;
      display_name: string;
      role: string;
      left_at: string | null;
    }[];
    const allExpenses = (expensesRes.data ?? []) as {
      trip_id: string;
      amount_in_base: number;
    }[];

    const trips = (tripsRes.data ?? []).map((t) => {
      const mList = allMembers.filter((m) => m.trip_id === t.id);
      const eList = allExpenses.filter((e) => e.trip_id === t.id);
      const totalSpend = eList.reduce((s, e) => s + Number(e.amount_in_base), 0);
      return {
        ...t,
        memberCount: mList.filter((m) => !m.left_at).length,
        adminNames: mList.filter((m) => m.role === "admin").map((m) => m.display_name),
        expenseCount: eList.length,
        totalSpend: Math.round(totalSpend * 100) / 100,
      };
    });

    return res.status(200).json({ requiresServiceRole: false, trips });
  }

  if (body.action === "trip-action") {
    if (!supaAdmin) {
      return res.status(400).json({ error: "SUPABASE_SERVICE_ROLE_KEY required" });
    }
    const tid = String(body.tripId ?? "").trim();
    const op = body.tripOperation;
    if (!tid || !op) return res.status(400).json({ error: "tripId and tripOperation required" });

    if (op === "close" || op === "reopen") {
      const status = op === "close" ? "closed" : "active";
      const { error } = await supaAdmin.from("trips").update({ status }).eq("id", tid);
      if (error) return res.status(400).json({ error: error.message });
      recordAuditEvent("trip_admin_action", `Set trip ${tid} status=${status}`);
      return res.status(200).json({ ok: true });
    }
    if (op === "delete") {
      const { error } = await supaAdmin.from("trips").delete().eq("id", tid);
      if (error) return res.status(400).json({ error: error.message });
      recordAuditEvent("trip_admin_action", `Deleted trip ${tid}`);
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: "Invalid tripOperation" });
  }

  return res.status(400).json({ error: "Invalid action" });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : "Internal admin handler error",
    });
  }
}
