import { createClient } from "@supabase/supabase-js";
import { createInitialDemoBundle } from "../lib/demo-data";
import {
  decryptInvitePayload,
  encryptInvitePayload,
} from "../lib/invite-crypto";
import {
  isInviteTokenRevoked,
  recordAuditEvent,
} from "../lib/prompt-guard";

interface InviteReq {
  action?: "issue" | "verify" | "preview";
  code?: string;
  expiresInHours?: number;
  encryptedToken?: string;
}

function cleanEnv(val: string | undefined): string {
  return (val || "").trim().replace(/^["']|["']$/g, "");
}

function getSupabaseAdmin() {
  const url =
    cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL) ||
    cleanEnv(process.env.VITE_SUPABASE_URL) ||
    cleanEnv(process.env.SUPABASE_URL);
  const serviceKey =
    cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY) ||
    cleanEnv(process.env.SUPABASE_SECRET_KEY) ||
    cleanEnv(process.env.SUPABASE_SERVICE_KEY) ||
    cleanEnv(process.env.SUPABASE_SERVICE_ROLE);
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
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
          error: "Invite link is invalid or expired",
        });
      }
      return res.status(200).json({
        valid: true,
        code: payload.code,
        expiresAt: new Date(payload.exp).toISOString(),
      });
    }

    if (body.action === "preview") {
      const token = String(body.encryptedToken ?? "").trim();
      if (!token) {
        return res.status(400).json({ valid: false, error: "Invite token is required" });
      }

      let resolvedCode = "";
      if (token.includes(".")) {
        if (isInviteTokenRevoked(token)) {
          return res.status(403).json({
            valid: false,
            error: "This invite token has been revoked",
          });
        }
        const payload = decryptInvitePayload(token);
        if (!payload) {
          return res.status(403).json({
            valid: false,
            error: "Invite link is invalid or expired",
          });
        }
        resolvedCode = payload.code;
      } else if (token.toUpperCase() === "RAJ2026X") {
        resolvedCode = "RAJ2026X";
      } else {
        return res.status(403).json({
          valid: false,
          error: "Valid trip invite link required for preview",
        });
      }

      if (resolvedCode.toUpperCase() === "RAJ2026X") {
        const demo = createInitialDemoBundle();
        return res.status(200).json({
          valid: true,
          bundle: {
            ...demo,
            trip: { ...demo.trip, join_code: "", join_secret: undefined },
          },
        });
      }

      const admin = getSupabaseAdmin();
      if (!admin) {
        return res.status(503).json({
          valid: false,
          error: "Preview database unavailable",
        });
      }

      const { data: tripRow, error: tripErr } = await admin
        .from("trips")
        .select("*")
        .ilike("join_code", resolvedCode)
        .maybeSingle();

      if (tripErr || !tripRow) {
        return res.status(404).json({
          valid: false,
          error: "Trip invite no longer exists",
        });
      }

      const tripId = tripRow.id as string;
      const [membersRes, stopsRes, expensesRes] = await Promise.all([
        admin
          .from("trip_members")
          .select("id, trip_id, user_id, display_name, role, joined_at, left_at")
          .eq("trip_id", tripId)
          .order("joined_at", { ascending: true }),
        admin
          .from("stops")
          .select("*")
          .eq("trip_id", tripId)
          .order("position", { ascending: true }),
        admin
          .from("expenses")
          .select("*")
          .eq("trip_id", tripId)
          .order("expense_date", { ascending: false })
          .order("created_at", { ascending: false }),
      ]);

      const expenses = expensesRes.data ?? [];
      const expenseIds = expenses.map((e: { id: string }) => e.id);
      let splits: unknown[] = [];
      if (expenseIds.length > 0) {
        const splitsRes = await admin
          .from("expense_splits")
          .select("*")
          .in("expense_id", expenseIds);
        splits = splitsRes.data ?? [];
      }

      return res.status(200).json({
        valid: true,
        bundle: {
          trip: {
            ...tripRow,
            join_code: "",
            join_secret: undefined,
            invite_secret_hash: undefined,
            invite_display_code: undefined,
          },
          members: membersRes.data ?? [],
          stops: stopsRes.data ?? [],
          expenses,
          splits,
          activity: [],
          messages: [],
        },
      });
    }

    return res.status(400).json({ error: "Unsupported action" });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : "Invite token error",
    });
  }
}
