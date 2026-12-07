import crypto from "node:crypto";

const DEV_EPHEMERAL_SECRET = crypto
  .createHash("sha256")
  .update(`tripsplit-dev-${process.cwd()}`)
  .digest();

function getInviteKey(): Buffer {
  const explicitSecret =
    process.env.INVITE_TOKEN_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (explicitSecret && explicitSecret.length >= 16) {
    return crypto.createHash("sha256").update(explicitSecret).digest();
  }
  const projectSeed =
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (projectSeed) {
    return crypto
      .createHash("sha256")
      .update(`tripsplit-invite-v1:${projectSeed}`)
      .digest();
  }
  return DEV_EPHEMERAL_SECRET;
}

export interface InvitePayload {
  code: string;
  exp: number; // unix ms
  nonce: string;
}

export function encryptInvitePayload(code: string, expiresInHours = 168): string {
  const key = getInviteKey();
  const iv = crypto.randomBytes(12);
  const payload: InvitePayload = {
    code: code.trim(),
    exp: Date.now() + Math.max(1, Math.min(720, expiresInHours)) * 3600 * 1000,
    nonce: crypto.randomBytes(8).toString("hex"),
  };
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(payload), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    iv.toString("base64url"),
    encrypted.toString("base64url"),
    tag.toString("base64url"),
  ].join(".");
}

export function decryptInvitePayload(token: string): InvitePayload | null {
  try {
    const parts = token.trim().split(".");
    if (parts.length !== 3) return null;
    const [ivB64, encB64, tagB64] = parts;
    const key = getInviteKey();
    const iv = Buffer.from(ivB64, "base64url");
    const encrypted = Buffer.from(encB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    if (iv.length !== 12 || tag.length !== 16) return null;

    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]).toString("utf8");
    const payload = JSON.parse(decrypted) as InvitePayload;
    if (!payload.code || !payload.exp || payload.exp < Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = crypto.createHash("sha256").update(a).digest();
  const bufB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(bufA, bufB);
}
