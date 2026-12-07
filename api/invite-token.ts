import {
  decryptInvitePayload,
  encryptInvitePayload,
} from "../lib/invite-crypto";
import {
  isInviteTokenRevoked,
  recordAuditEvent,
} from "../lib/prompt-guard";

interface InviteReq {
  action?: "issue" | "verify";
  code?: string;
  expiresInHours?: number;
  encryptedToken?: string;
}

export default async function handler(
  req: { method?: string; body?: InviteReq },
  res: { status: (code: number) => { json: (data: unknown) => void } }
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const body = (
      typeof req.body === "string"
        ? JSON.parse(req.body || "{}")
        : (req.body ?? {})
    ) as InviteReq;
    if (body.action === "issue") {
      const code = String(body.code ?? "").trim();
      if (!code || code.length < 4 || code.length > 64) {
        return res.status(400).json({ error: "Invalid join code" });
      }
      const hours = Number(body.expiresInHours ?? 168);
      const encryptedToken = encryptInvitePayload(code, hours);
      recordAuditEvent("invite_issued", `Issued encrypted token (${hours}h TTL)`);
      return res.status(200).json({ encryptedToken });
    }

    if (body.action === "verify") {
      const token = String(body.encryptedToken ?? "").trim();
      if (isInviteTokenRevoked(token)) {
        recordAuditEvent("invite_verify_fail", "Attempted use of revoked invite token");
        return res.status(403).json({
          valid: false,
          error: "This invite token has been revoked by an administrator",
        });
      }
      const payload = decryptInvitePayload(token);
      if (!payload) {
        recordAuditEvent("invite_verify_fail", "Invalid or expired invite token");
        return res.status(403).json({
          valid: false,
          error: "Encrypted invite token is invalid or expired",
        });
      }
      return res.status(200).json({
        valid: true,
        code: payload.code,
        expiresAt: new Date(payload.exp).toISOString(),
      });
    }

    return res.status(400).json({ error: "Unsupported action" });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : "Invite token error",
    });
  }
}
