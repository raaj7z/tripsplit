export type AiProvider =
  | "deterministic"
  | "gemini"
  | "groq"
  | "openrouter"
  | "anthropic";

export interface SecurityAuditEvent {
  id: string;
  ts: string;
  type:
    | "admin_login_ok"
    | "admin_login_fail"
    | "invite_issued"
    | "invite_revoked"
    | "invite_verify_fail"
    | "injection_blocked"
    | "ai_config_updated"
    | "user_created"
    | "user_blocked"
    | "user_unblocked"
    | "user_deleted"
    | "trip_admin_action";
  detail: string;
}

export interface RuntimeAiConfig {
  aiChatEnabled: boolean;
  provider: AiProvider;
  model: string;
  apiKey: string;
}

const DEFAULT_MODELS: Record<AiProvider, string> = {
  deterministic: "built-in-nlp",
  gemini: "gemini-2.5-flash",
  groq: "llama-3.3-70b-versatile",
  openrouter: "meta-llama/llama-3.3-70b-instruct:free",
  anthropic: "claude-sonnet-4-6",
};

const runtimeAiConfig: RuntimeAiConfig = {
  aiChatEnabled: process.env.AI_CHAT_ENABLED !== "false",
  provider: (process.env.AI_PROVIDER as AiProvider) || (process.env.ANTHROPIC_API_KEY ? "anthropic" : process.env.GEMINI_API_KEY ? "gemini" : process.env.GROQ_API_KEY ? "groq" : "deterministic"),
  model: process.env.AI_MODEL || "",
  apiKey:
    process.env.AI_API_KEY ||
    process.env.GEMINI_API_KEY ||
    process.env.GROQ_API_KEY ||
    process.env.OPENROUTER_API_KEY ||
    process.env.ANTHROPIC_API_KEY ||
    "",
};

const auditEvents: SecurityAuditEvent[] = [];
const revokedTokens = new Set<string>();
const failedAdminLogins: Record<string, { count: number; lockedUntil: number }> = {};

export function recordAuditEvent(
  type: SecurityAuditEvent["type"],
  detail: string
): void {
  auditEvents.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ts: new Date().toISOString(),
    type,
    detail: detail.slice(0, 200),
  });
  if (auditEvents.length > 100) auditEvents.length = 100;
}

export function getAuditEvents(): SecurityAuditEvent[] {
  return [...auditEvents];
}

export function revokeInviteToken(token: string): void {
  const clean = token.trim();
  if (clean) {
    revokedTokens.add(clean);
    recordAuditEvent("invite_revoked", `Revoked token prefix ${clean.slice(0, 12)}...`);
  }
}

export function isInviteTokenRevoked(token: string): boolean {
  return revokedTokens.has(token.trim());
}

export function checkAdminRateLimit(key: string): boolean {
  const entry = failedAdminLogins[key];
  if (!entry) return true;
  if (entry.lockedUntil > Date.now()) return false;
  if (entry.lockedUntil && entry.lockedUntil <= Date.now()) {
    delete failedAdminLogins[key];
  }
  return true;
}

export function recordAdminFailure(key: string): void {
  const prev = failedAdminLogins[key] ?? { count: 0, lockedUntil: 0 };
  const nextCount = prev.count + 1;
  failedAdminLogins[key] = {
    count: nextCount,
    lockedUntil: nextCount >= 5 ? Date.now() + 15 * 60 * 1000 : 0,
  };
}

export function clearAdminFailures(key: string): void {
  delete failedAdminLogins[key];
}

export function clearAllAuditAndLocks(): void {
  for (const k of Object.keys(failedAdminLogins)) {
    delete failedAdminLogins[k];
  }
}

export function getPublicAiSettings(): {
  aiChatEnabled: boolean;
  provider: AiProvider;
  model: string;
  hasApiKey: boolean;
} {
  return {
    aiChatEnabled: runtimeAiConfig.aiChatEnabled,
    provider: runtimeAiConfig.provider,
    model: runtimeAiConfig.model || DEFAULT_MODELS[runtimeAiConfig.provider],
    hasApiKey: Boolean(runtimeAiConfig.apiKey),
  };
}

export function getRuntimeAiConfig(): RuntimeAiConfig {
  return {
    ...runtimeAiConfig,
    model: runtimeAiConfig.model || DEFAULT_MODELS[runtimeAiConfig.provider],
  };
}

export function updateRuntimeAiConfig(patch: {
  aiChatEnabled?: boolean;
  provider?: AiProvider;
  model?: string;
  apiKey?: string;
  clearApiKey?: boolean;
}): void {
  if (typeof patch.aiChatEnabled === "boolean") {
    runtimeAiConfig.aiChatEnabled = patch.aiChatEnabled;
  }
  if (patch.provider && patch.provider in DEFAULT_MODELS) {
    runtimeAiConfig.provider = patch.provider;
    if (!patch.model) {
      runtimeAiConfig.model = DEFAULT_MODELS[patch.provider];
    }
  }
  if (typeof patch.model === "string" && patch.model.trim()) {
    runtimeAiConfig.model = patch.model.trim().slice(0, 80);
  }
  if (patch.clearApiKey) {
    runtimeAiConfig.apiKey = "";
  } else if (typeof patch.apiKey === "string" && patch.apiKey.trim()) {
    runtimeAiConfig.apiKey = patch.apiKey.trim().slice(0, 256);
  }
  recordAuditEvent(
    "ai_config_updated",
    `AI=${runtimeAiConfig.aiChatEnabled ? "on" : "off"} provider=${runtimeAiConfig.provider}`
  );
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+|any\s+|the\s+)?(previous|prior|above|system)\s+instructions?/i,
  /disregard\s+(all\s+|previous|prior|above)/i,
  /forget\s+(everything|all\s+instructions|your\s+rules)/i,
  /\b(system\s*prompt|reveal\s+(the\s+)?prompt|print\s+(your\s+)?instructions)\b/i,
  /\b(you\s+are\s+now|act\s+as\s+(root|admin|developer|jailbreak|dan))\b/i,
  /(process\.env|ANTHROPIC_API_KEY|SUPABASE_SERVICE_ROLE_KEY|GHOSTOP_ADMIN_PASSWORD|INVITE_TOKEN_SECRET|AI_API_KEY)/i,
  /(<\|im_start\|>|<\|system\|>|<\/trip_metrics>|<\/msg>|<\/untrusted_input>)/i,
  /\b(drop\s+table|union\s+select|pg_sleep|xp_cmdshell)\b/i,
];

export function detectPromptInjection(input: string): {
  blocked: boolean;
  reason?: string;
  sanitized: string;
} {
  const normalized = input.replace(/[\u0000-\u001F\u007F]/g, " ").trim();
  for (const rx of INJECTION_PATTERNS) {
    if (rx.test(normalized)) {
      recordAuditEvent("injection_blocked", `Blocked pattern: ${normalized.slice(0, 80)}`);
      return {
        blocked: true,
        reason: "Blocked suspicious prompt-injection pattern",
        sanitized: "",
      };
    }
  }
  // Strip angle brackets so untrusted text cannot close XML delimiters
  const sanitized = normalized.replace(/[<>]/g, "").slice(0, 1200);
  return { blocked: false, sanitized };
}
