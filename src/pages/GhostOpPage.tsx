import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowLeft,
  Ban,
  Bot,
  CheckCircle2,
  Cpu,
  Download,
  KeyRound,
  Lock,
  LogOut,
  MapPin,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import type { AiProvider, SecurityAuditEvent } from "@/lib/prompt-guard";
import { DEMO_TRIP_ID } from "@/lib/demo-data";
import { formatMoney } from "@/lib/currency";
import { downloadCsv, escapeCsv } from "@/lib/export";
import {
  addTripMember,
  fetchTripBundle,
  isDemoHidden,
  removeTripMember,
  resetDemoBundle,
  setDemoHidden,
  setMemberLeftStatus,
  setMemberRole,
  updateTripStatus,
} from "@/lib/trip-service";
import type { MemberRole, TripBundle } from "@/types";

const GHOST_SESSION_KEY = "tripsplit_ghostop_session";

type AdminTab = "users" | "trips" | "ai" | "security";

interface HealthPayload {
  supabaseConfigured: boolean;
  serviceRoleConfigured: boolean;
  anthropicConfigured: boolean;
  externalAiKeyConfigured?: boolean;
  inviteSecretConfigured: boolean;
  customInviteSecretConfigured?: boolean;
  ghostopPasswordConfigured: boolean;
  environment: string;
  aiSettings: {
    aiChatEnabled: boolean;
    provider: AiProvider;
    model: string;
    hasApiKey: boolean;
  };
}

interface AdminUserRow {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
  lastSignInAt: string | null;
  isBlocked: boolean;
  bannedUntil: string | null;
  tripCount: number;
  adminTripCount: number;
}

interface AdminTripRow {
  id: string;
  name: string;
  origin: string;
  destination: string;
  start_date: string;
  end_date: string;
  currency: string;
  status: "active" | "closed";
  memberCount: number;
  adminNames: string[];
  expenseCount: number;
  totalSpend: number;
}

const PROVIDER_META: Record<
  AiProvider,
  { label: string; defaultModel: string; hint: string; badge: string }
> = {
  deterministic: {
    label: "Built-in NLP Parser (Free, Offline)",
    defaultModel: "built-in-nlp",
    hint: "Zero external API calls. Instant deterministic bill & split parsing.",
    badge: "Default · $0",
  },
  gemini: {
    label: "Google Gemini (Free Tier)",
    defaultModel: "gemini-2.5-flash",
    hint: "Generous Google AI Studio free tier with fast structured outputs.",
    badge: "Free Tier",
  },
  groq: {
    label: "Groq Cloud (Free Tier)",
    defaultModel: "llama-3.3-70b-versatile",
    hint: "Ultra-low latency Llama 3.3 inference via Groq API.",
    badge: "Fast · Free Tier",
  },
  openrouter: {
    label: "OpenRouter Free Models",
    defaultModel: "meta-llama/llama-3.3-70b-instruct:free",
    hint: "Route to :free community models with one OpenRouter key.",
    badge: "Community Free",
  },
  anthropic: {
    label: "Anthropic Claude",
    defaultModel: "claude-sonnet-4-6",
    hint: "Highest reasoning quality; uses ANTHROPIC_API_KEY or runtime key.",
    badge: "Pro API",
  },
};

const AUDIT_LABELS: Record<SecurityAuditEvent["type"], string> = {
  admin_login_ok: "Admin Login",
  admin_login_fail: "Failed Login",
  invite_issued: "Invite Issued",
  invite_revoked: "Invite Revoked",
  invite_verify_fail: "Invalid Invite",
  injection_blocked: "Injection Blocked",
  ai_config_updated: "AI Updated",
  user_created: "User Created",
  user_blocked: "User Blocked",
  user_unblocked: "User Unblocked",
  user_deleted: "User Deleted",
  trip_admin_action: "Trip Admin",
  otp_bruteforce_locked: "OTP Lockout",
};

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "Never";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function GhostOpPage() {
  const navigate = useNavigate();

  // Auth gate state
  const [sessionToken, setSessionToken] = useState<string>("");
  const [adminUsername, setAdminUsername] = useState<string>("");
  const [checkingSession, setCheckingSession] = useState(true);
  const [usernameInput, setUsernameInput] = useState("ghostop");
  const [passwordInput, setPasswordInput] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  // Navigation & feedback
  const [activeTab, setActiveTab] = useState<AdminTab>("users");
  const [loadingData, setLoadingData] = useState(false);
  const [banner, setBanner] = useState<{
    tone: "ok" | "err" | "warn";
    text: string;
  } | null>(null);

  // Server health & AI state
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [aiEnabled, setAiEnabled] = useState(true);
  const [aiProvider, setAiProvider] = useState<AiProvider>("deterministic");
  const [aiModel, setAiModel] = useState("built-in-nlp");
  const [aiApiKey, setAiApiKey] = useState("");
  const [savingAi, setSavingAi] = useState(false);

  // Users directory state
  const [requiresServiceRoleUsers, setRequiresServiceRoleUsers] = useState(false);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [userFilter, setUserFilter] = useState<"all" | "active" | "blocked">("all");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserName, setNewUserName] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [creatingUser, setCreatingUser] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  // Trips directory state
  const [requiresServiceRoleTrips, setRequiresServiceRoleTrips] = useState(false);
  const [tripsPermissionError, setTripsPermissionError] = useState<string | null>(null);
  const [trips, setTrips] = useState<AdminTripRow[]>([]);
  const [tripSearch, setTripSearch] = useState("");
  const [tripFilter, setTripFilter] = useState<"all" | "active" | "closed">("all");
  const [busyTripId, setBusyTripId] = useState<string | null>(null);
  const [confirmDeleteTripId, setConfirmDeleteTripId] = useState<string | null>(null);

  // Local Demo fallback state (always available even without service role key)
  const [demoBundle, setDemoBundle] = useState<TripBundle | null>(null);
  const [demoHidden, setDemoHiddenState] = useState(() => isDemoHidden());
  const [demoMemberName, setDemoMemberName] = useState("");
  const [demoMemberRole, setDemoMemberRole] = useState<MemberRole>("member");
  const [busyDemoMemberId, setBusyDemoMemberId] = useState<string | null>(null);

  // Security & Audit state
  const [auditEvents, setAuditEvents] = useState<SecurityAuditEvent[]>([]);
  const [auditSearch, setAuditSearch] = useState("");
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [tokenTtlHours, setTokenTtlHours] = useState("168");
  const [issuedToken, setIssuedToken] = useState("");
  const [revokeInput, setRevokeInput] = useState("");

  const notify = useCallback((tone: "ok" | "err" | "warn", text: string) => {
    setBanner({ tone, text });
  }, []);

  const postAdmin = useCallback(
    async <T,>(payload: Record<string, unknown>, tokenOverride?: string): Promise<T> => {
      const token = tokenOverride ?? sessionToken;
      const res = await fetch("/api/ghostop-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, sessionToken: token }),
      });
      const rawText = await res.text();
      let json: (T & { error?: string }) | null = null;
      try {
        json = JSON.parse(rawText) as T & { error?: string };
      } catch {
        throw new Error(
          `Admin auth endpoint returned HTTP ${res.status} (check Vercel function logs & env vars)`
        );
      }
      if (!res.ok) {
        if (res.status === 401) {
          sessionStorage.removeItem(GHOST_SESSION_KEY);
          setSessionToken("");
        }
        throw new Error(json?.error || `Request failed (${res.status})`);
      }
      return json;
    },
    [sessionToken]
  );

  const loadDemoData = useCallback(async () => {
    try {
      const bundle = await fetchTripBundle(DEMO_TRIP_ID);
      setDemoBundle(bundle);
    } catch {
      // ignore demo fetch failures
    }
  }, []);

  const refreshConsole = useCallback(
    async (tokenOverride?: string) => {
      const activeToken = tokenOverride ?? sessionToken;
      if (!activeToken) return;
      setLoadingData(true);
      setTripsPermissionError(null);
      try {
        const [healthSettled, usersSettled, tripsSettled, auditSettled] =
          await Promise.allSettled([
            postAdmin<HealthPayload>({ action: "health" }, activeToken),
            postAdmin<{ requiresServiceRole?: boolean; users: AdminUserRow[] }>(
              { action: "list-users" },
              activeToken
            ),
            postAdmin<{
              requiresServiceRole?: boolean;
              trips: AdminTripRow[];
              permissionError?: string;
            }>({ action: "list-trips" }, activeToken),
            postAdmin<{ events: SecurityAuditEvent[] }>(
              { action: "audit" },
              activeToken
            ),
          ]);

        const errors: string[] = [];

        if (healthSettled.status === "fulfilled") {
          const h = healthSettled.value;
          setHealth(h);
          setAiEnabled(h.aiSettings.aiChatEnabled);
          setAiProvider(h.aiSettings.provider);
          setAiModel(h.aiSettings.model);
        } else {
          errors.push(
            healthSettled.reason instanceof Error
              ? healthSettled.reason.message
              : "Health check failed"
          );
        }

        if (usersSettled.status === "fulfilled") {
          setRequiresServiceRoleUsers(Boolean(usersSettled.value.requiresServiceRole));
          setUsers(usersSettled.value.users || []);
        } else {
          errors.push(
            usersSettled.reason instanceof Error
              ? usersSettled.reason.message
              : "Users directory check failed"
          );
        }

        if (tripsSettled.status === "fulfilled") {
          setRequiresServiceRoleTrips(Boolean(tripsSettled.value.requiresServiceRole));
          setTrips(tripsSettled.value.trips || []);
          if (tripsSettled.value.permissionError) {
            setTripsPermissionError(tripsSettled.value.permissionError);
            errors.push(`Trips table: ${tripsSettled.value.permissionError}`);
          }
        } else {
          const reason =
            tripsSettled.reason instanceof Error
              ? tripsSettled.reason.message
              : "Trips check failed";
          setTripsPermissionError(reason);
          errors.push(reason);
        }

        if (auditSettled.status === "fulfilled") {
          setAuditEvents(auditSettled.value.events || []);
        }

        if (errors.length > 0) {
          notify("warn", errors.join(" · "));
        }
      } catch (err) {
        notify("err", err instanceof Error ? err.message : "Failed to load console data");
      } finally {
        setLoadingData(false);
        void loadDemoData();
      }
    },
    [loadDemoData, notify, postAdmin, sessionToken]
  );

  useEffect(() => {
    let active = true;
    async function restore() {
      const saved = sessionStorage.getItem(GHOST_SESSION_KEY);
      if (!saved) {
        if (active) setCheckingSession(false);
        return;
      }
      try {
        const res = await fetch("/api/ghostop-auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "verify", sessionToken: saved }),
        });
        const data = (await res.json()) as { valid?: boolean; username?: string };
        if (active && res.ok && data.valid) {
          setSessionToken(saved);
          setAdminUsername(data.username || "ghostop");
          await refreshConsole(saved);
        } else {
          sessionStorage.removeItem(GHOST_SESSION_KEY);
        }
      } catch {
        sessionStorage.removeItem(GHOST_SESSION_KEY);
      } finally {
        if (active) setCheckingSession(false);
      }
    }
    void restore();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const res = await fetch("/api/ghostop-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "login",
          username: usernameInput.trim(),
          password: passwordInput,
        }),
      });
      const rawText = await res.text();
      let data: {
        ok?: boolean;
        sessionToken?: string;
        username?: string;
        error?: string;
      } = {};
      try {
        data = JSON.parse(rawText) as typeof data;
      } catch {
        throw new Error(
          `Admin auth endpoint returned HTTP ${res.status} — ensure /api/ghostop-auth is running and GHOSTOP_ADMIN_PASSWORD is set.`
        );
      }
      if (!res.ok || !data.sessionToken) {
        throw new Error(data.error || "Authentication rejected");
      }
      sessionStorage.setItem(GHOST_SESSION_KEY, data.sessionToken);
      setSessionToken(data.sessionToken);
      setAdminUsername(data.username || usernameInput.trim());
      setPasswordInput("");
      await refreshConsole(data.sessionToken);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "Unable to authenticate");
    } finally {
      setLoggingIn(false);
    }
  }

  function handleLogout() {
    sessionStorage.removeItem(GHOST_SESSION_KEY);
    setSessionToken("");
    setAdminUsername("");
    setUsers([]);
    setTrips([]);
    setAuditEvents([]);
    setBanner(null);
  }

  // User moderation actions
  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    if (!newUserEmail.trim() || !newUserPassword) return;
    setCreatingUser(true);
    try {
      const created = await postAdmin<{ ok: boolean; userId: string }>({
        action: "create-user",
        email: newUserEmail.trim(),
        displayName: newUserName.trim() || undefined,
        userPassword: newUserPassword,
      });
      const emailClean = newUserEmail.trim();
      const nameClean = newUserName.trim() || emailClean.split("@")[0] || emailClean;
      setUsers((prev) => [
        {
          id: created.userId,
          email: emailClean,
          displayName: nameClean,
          createdAt: new Date().toISOString(),
          lastSignInAt: null,
          isBlocked: false,
          bannedUntil: null,
          tripCount: 0,
          adminTripCount: 0,
        },
        ...prev,
      ]);
      notify("ok", `Created verified user account for ${emailClean}.`);
      setNewUserEmail("");
      setNewUserName("");
      setNewUserPassword("");
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Failed to create user");
    } finally {
      setCreatingUser(false);
    }
  }

  async function handleToggleBlock(u: AdminUserRow) {
    setBusyUserId(u.id);
    const nextBlocked = !u.isBlocked;
    try {
      await postAdmin({
        action: u.isBlocked ? "unblock-user" : "block-user",
        userId: u.id,
        email: u.email,
      });
      setUsers((prev) =>
        prev.map((row) =>
          row.id === u.id ? { ...row, isBlocked: nextBlocked } : row
        )
      );
      notify(
        "ok",
        nextBlocked
          ? `Blocked ${u.email} for 10 years.`
          : `Unblocked ${u.email}. Sign-in access restored.`
      );
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Moderation update failed");
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleDeleteUser(u: AdminUserRow) {
    setBusyUserId(u.id);
    try {
      await postAdmin({
        action: "delete-user",
        userId: u.id,
        email: u.email,
      });
      setConfirmDeleteUserId(null);
      setUsers((prev) => prev.filter((row) => row.id !== u.id));
      notify("ok", `Deleted user ${u.email} permanently.`);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Delete user failed");
    } finally {
      setBusyUserId(null);
    }
  }

  // Demo member controls (optimistic & instant)
  async function handleAddDemoMember(e: React.FormEvent) {
    e.preventDefault();
    if (!demoMemberName.trim()) return;
    setBusyDemoMemberId("new");
    try {
      const added = await addTripMember(DEMO_TRIP_ID, {
        displayName: demoMemberName.trim(),
        role: demoMemberRole,
      });
      setDemoBundle((prev) =>
        prev ? { ...prev, members: [...prev.members, added] } : prev
      );
      notify("ok", `Added "${added.display_name}" to Rajasthan Demo trip.`);
      setDemoMemberName("");
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Failed to add demo member");
    } finally {
      setBusyDemoMemberId(null);
    }
  }

  async function handleToggleDemoLeft(memberId: string, currentlyLeft: boolean) {
    setBusyDemoMemberId(memberId);
    const nextLeftAt = currentlyLeft ? null : new Date().toISOString();
    setDemoBundle((prev) =>
      prev
        ? {
            ...prev,
            members: prev.members.map((m) =>
              m.id === memberId ? { ...m, left_at: nextLeftAt } : m
            ),
          }
        : prev
    );
    try {
      await setMemberLeftStatus(DEMO_TRIP_ID, memberId, !currentlyLeft);
      notify(
        "ok",
        currentlyLeft
          ? "Member restored to active split roster."
          : "Member marked as left (blocked from new expense splits)."
      );
    } catch (err) {
      await loadDemoData();
      notify("err", err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusyDemoMemberId(null);
    }
  }

  async function handleToggleDemoRole(memberId: string, role: MemberRole) {
    setBusyDemoMemberId(memberId);
    const nextRole: MemberRole = role === "admin" ? "member" : "admin";
    setDemoBundle((prev) =>
      prev
        ? {
            ...prev,
            members: prev.members.map((m) =>
              m.id === memberId ? { ...m, role: nextRole } : m
            ),
          }
        : prev
    );
    try {
      await setMemberRole(DEMO_TRIP_ID, memberId, nextRole);
      notify("ok", `Updated member role to ${nextRole}.`);
    } catch (err) {
      await loadDemoData();
      notify("err", err instanceof Error ? err.message : "Role update failed");
    } finally {
      setBusyDemoMemberId(null);
    }
  }

  async function handleRemoveDemoMember(memberId: string, name: string) {
    setBusyDemoMemberId(memberId);
    setDemoBundle((prev) =>
      prev
        ? {
            ...prev,
            members: prev.members.filter((m) => m.id !== memberId),
          }
        : prev
    );
    try {
      await removeTripMember(DEMO_TRIP_ID, memberId);
      notify("ok", `Removed "${name}" from Demo trip roster.`);
    } catch (err) {
      await loadDemoData();
      notify("err", err instanceof Error ? err.message : "Remove failed");
    } finally {
      setBusyDemoMemberId(null);
    }
  }

  // Live Trip moderation actions
  async function handleTripAction(
    trip: AdminTripRow,
    tripOperation: "close" | "reopen" | "delete"
  ) {
    setBusyTripId(trip.id);
    try {
      await postAdmin({
        action: "trip-action",
        tripId: trip.id,
        tripOperation,
      });
      setConfirmDeleteTripId(null);
      if (tripOperation === "delete") {
        setTrips((prev) => prev.filter((row) => row.id !== trip.id));
      } else {
        const nextStatus = tripOperation === "close" ? "closed" : "active";
        setTrips((prev) =>
          prev.map((row) =>
            row.id === trip.id ? { ...row, status: nextStatus } : row
          )
        );
      }
      notify(
        "ok",
        tripOperation === "delete"
          ? `Deleted trip "${trip.name}".`
          : `Trip "${trip.name}" is now ${tripOperation === "close" ? "closed" : "active"}.`
      );
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Trip action failed");
    } finally {
      setBusyTripId(null);
    }
  }

  async function handleToggleDemoTripStatus() {
    if (!demoBundle) return;
    const nextStatus = demoBundle.trip.status === "active" ? "closed" : "active";
    setDemoBundle((prev) =>
      prev ? { ...prev, trip: { ...prev.trip, status: nextStatus } } : prev
    );
    try {
      await updateTripStatus(DEMO_TRIP_ID, nextStatus);
      notify("ok", `Rajasthan Demo trip marked ${nextStatus}.`);
    } catch (err) {
      await loadDemoData();
      notify("err", err instanceof Error ? err.message : "Could not update demo trip");
    }
  }

  async function handleToggleDemoRemoved(disable: boolean) {
    setDemoHidden(disable);
    setDemoHiddenState(disable);
    if (!disable) {
      const fresh = resetDemoBundle();
      setDemoBundle(fresh);
    } else {
      setDemoBundle(null);
    }
    try {
      await postAdmin({ action: "toggle-demo", demoEnabled: !disable });
    } catch {
      // local removal still succeeded cleanly
    }
    notify(
      "ok",
      disable
        ? "Demo mode removed and hidden from Home & /demo."
        : "Demo trip restored and enabled."
    );
  }

  function handleResetDemo() {
    const fresh = resetDemoBundle();
    setDemoHiddenState(false);
    setDemoBundle(fresh);
    notify("ok", "Rajasthan Demo trip restored to clean baseline.");
  }

  // AI configuration save
  async function handleSaveAi(e: React.FormEvent, clearApiKey = false) {
    e.preventDefault();
    setSavingAi(true);
    try {
      const res = await postAdmin<{
        ok: boolean;
        aiSettings: HealthPayload["aiSettings"];
      }>({
        action: "update-ai",
        aiChatEnabled: aiEnabled,
        provider: aiProvider,
        model: aiModel.trim() || PROVIDER_META[aiProvider].defaultModel,
        apiKey: aiApiKey.trim() || undefined,
        clearApiKey,
      });
      setHealth((prev) => (prev ? { ...prev, aiSettings: res.aiSettings } : prev));
      setAiApiKey("");
      notify(
        "ok",
        clearApiKey
          ? "Cleared custom API key from runtime memory."
          : `Saved AI settings (${PROVIDER_META[res.aiSettings.provider].label}).`
      );
      await refreshConsole();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Failed to save AI config");
    } finally {
      setSavingAi(false);
    }
  }

  // Invite & security handlers
  async function handleIssueInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!joinCodeInput.trim()) return;
    try {
      const res = await fetch("/api/invite-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "issue",
          code: joinCodeInput.trim(),
          expiresInHours: Number(tokenTtlHours) || 168,
        }),
      });
      const json = (await res.json()) as { encryptedToken?: string; error?: string };
      if (!res.ok || !json.encryptedToken) {
        throw new Error(json.error || "Failed to encrypt invite");
      }
      setIssuedToken(json.encryptedToken);
      notify("ok", "Issued fresh AES-256-GCM encrypted invite token.");
      await refreshConsole();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Invite generation failed");
    }
  }

  async function handleRevokeInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!revokeInput.trim()) return;
    try {
      await postAdmin({
        action: "revoke-token",
        tokenToRevoke: revokeInput.trim(),
      });
      setRevokeInput("");
      notify("ok", "Invite token added to server revocation blocklist.");
      await refreshConsole();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Revocation failed");
    }
  }

  async function handleClearLocks() {
    try {
      await postAdmin({ action: "clear-locks" });
      notify("ok", "Cleared all admin login rate-limit locks.");
      await refreshConsole();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Failed to clear locks");
    }
  }

  function handleExportAuditCsv() {
    const header = ["id", "timestamp", "type", "detail"].map(escapeCsv).join(",");
    const rows = auditEvents.map((ev) =>
      [ev.id, ev.ts, ev.type, ev.detail].map(escapeCsv).join(",")
    );
    downloadCsv(`tripsplit-security-audit-${new Date().toISOString().slice(0, 10)}.csv`, [
      header,
      ...rows,
    ].join("\n"));
    notify("ok", `Exported ${auditEvents.length} audit events to CSV.`);
  }

  // Filtered lists & KPIs
  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter === "active" && u.isBlocked) return false;
      if (userFilter === "blocked" && !u.isBlocked) return false;
      if (!q) return true;
      return (
        u.email.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, userFilter]);

  const filteredTrips = useMemo(() => {
    const q = tripSearch.trim().toLowerCase();
    return trips.filter((t) => {
      if (tripFilter === "active" && t.status !== "active") return false;
      if (tripFilter === "closed" && t.status !== "closed") return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.origin.toLowerCase().includes(q) ||
        t.destination.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q)
      );
    });
  }, [trips, tripSearch, tripFilter]);

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditEvents;
    return auditEvents.filter(
      (ev) =>
        ev.type.toLowerCase().includes(q) ||
        ev.detail.toLowerCase().includes(q) ||
        ev.ts.toLowerCase().includes(q)
    );
  }, [auditEvents, auditSearch]);

  const kpiStats = useMemo(() => {
    const blockedCount = users.filter((u) => u.isBlocked).length;
    const activeTripsCount = trips.filter((t) => t.status === "active").length;
    const securityAlerts = auditEvents.filter(
      (e) =>
        e.type === "admin_login_fail" ||
        e.type === "injection_blocked" ||
        e.type === "invite_verify_fail"
    ).length;
    return {
      totalUsers: requiresServiceRoleUsers
        ? (demoBundle?.members.length ?? 0)
        : users.length,
      blockedUsers: requiresServiceRoleUsers
        ? (demoBundle?.members.filter((m) => Boolean(m.left_at)).length ?? 0)
        : blockedCount,
      activeTrips: requiresServiceRoleTrips
        ? demoBundle?.trip.status === "active"
          ? 1
          : 0
        : activeTripsCount,
      totalTrips: requiresServiceRoleTrips ? 1 : trips.length,
      securityAlerts,
    };
  }, [
    auditEvents,
    demoBundle,
    requiresServiceRoleTrips,
    requiresServiceRoleUsers,
    trips,
    users,
  ]);

  if (checkingSession) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-300">
        Verifying restricted operations session...
      </div>
    );
  }

  // Unauthenticated gate
  if (!sessionToken) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-4 py-8 text-slate-100">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl sm:p-8">
          <div className="mb-6 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight text-white">
                  Operations Console
                </h1>
                <p className="text-xs text-slate-400">
                  Restricted administrative access · Signed HMAC session
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate("/")}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Home
            </button>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-slate-400">
                Operator Username
              </label>
              <input
                type="text"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                required
                autoComplete="username"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-slate-400">
                Operations Password
              </label>
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                required
                autoComplete="current-password"
                placeholder="Enter admin password"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500"
              />
            </div>

            {loginError && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-300">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loggingIn}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
            >
              <Lock className="h-4 w-4" />
              {loggingIn ? "Authenticating..." : "Unlock Admin Console"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top sticky header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate("/")}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              App
            </button>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
                <Shield className="h-4 w-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-sm font-bold text-white sm:text-base">
                    TripSplit Admin Console
                  </h1>
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-300">
                    {health?.environment || "live"}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Signed in as <span className="text-slate-200">{adminUsername}</span>
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refreshConsole()}
              disabled={loadingData}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingData ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
            >
              <LogOut className="h-3.5 w-3.5" />
              Lock
            </button>
          </div>
        </div>

        {/* Navigation tabs */}
        <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-2">
          {(
            [
              { id: "users", label: "Users & Roster", icon: Users },
              { id: "trips", label: "Trips & Spend", icon: MapPin },
              { id: "ai", label: "AI & LLM", icon: Bot },
              { id: "security", label: "Security & Audit", icon: ShieldCheck },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  selected
                    ? "bg-amber-500 text-slate-950"
                    : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        {/* Feedback banner */}
        {banner && (
          <div
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
              banner.tone === "ok"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                : banner.tone === "warn"
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                  : "border-rose-500/40 bg-rose-500/10 text-rose-200"
            }`}
          >
            <div className="flex items-center gap-2">
              {banner.tone === "ok" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <ShieldAlert className="h-4 w-4 shrink-0" />
              )}
              <span>{banner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-xs opacity-75 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Executive KPI cards */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{requiresServiceRoleUsers ? "Roster Members" : "Registered Users"}</span>
              <Users className="h-4 w-4 text-sky-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">{kpiStats.totalUsers}</p>
            <p className="mt-0.5 text-xs text-slate-400">
              {kpiStats.blockedUsers}{" "}
              {requiresServiceRoleUsers ? "departed / inactive" : "blocked"}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Tracked Trips</span>
              <MapPin className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">{kpiStats.totalTrips}</p>
            <p className="mt-0.5 text-xs text-slate-400">
              {kpiStats.activeTrips} active · {kpiStats.totalTrips - kpiStats.activeTrips} closed
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>AI Chat Engine</span>
              <Cpu className="h-4 w-4 text-violet-400" />
            </div>
            <p className="mt-2 truncate text-base font-bold text-white">
              {health?.aiSettings.aiChatEnabled
                ? health.aiSettings.provider.toUpperCase()
                : "DISABLED"}
            </p>
            <p className="mt-0.5 truncate text-xs text-slate-400">
              {health?.aiSettings.model || "built-in-nlp"}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Security Telemetry</span>
              <Activity className="h-4 w-4 text-amber-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">{auditEvents.length}</p>
            <p className="mt-0.5 text-xs text-slate-400">
              {kpiStats.securityAlerts} blocked / alert events
            </p>
          </div>
        </section>

        {/* USERS TAB */}
        {activeTab === "users" && (
          <div className="space-y-6">
            {requiresServiceRoleUsers && (
              <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-200">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <div className="space-y-1">
                      <p className="font-semibold text-amber-100">
                        Registered Users Directory requires{" "}
                        <code className="rounded bg-slate-950/60 px-1.5 py-0.5">
                          SUPABASE_SERVICE_ROLE_KEY
                        </code>{" "}
                        (or{" "}
                        <code className="rounded bg-slate-950/60 px-1.5 py-0.5">
                          SUPABASE_SECRET_KEY
                        </code>
                        )
                      </p>
                      <p className="text-amber-200/85">
                        Supabase protects <code className="font-mono">auth.users</code> behind
                        your project&apos;s secret key (never exposed to browsers). Copy your
                        Supabase <code className="font-mono">service_role</code> /{" "}
                        <code className="font-mono">sb_secret_...</code> key into Vercel
                        Environment Variables and redeploy to list, add, block, and delete
                        registered users here.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={loadingData}
                    onClick={() => void refreshConsole()}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-400/40 bg-slate-950/60 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-slate-900"
                  >
                    <RefreshCw className={`h-3 w-3 ${loadingData ? "animate-spin" : ""}`} />
                    Re-check Env Key
                  </button>
                </div>
              </div>
            )}

            {/* Live Supabase User Directory + Create User */}
            {!requiresServiceRoleUsers && (
              <div className="grid gap-6 lg:grid-cols-3">
                {/* Create User Card */}
                <form
                  onSubmit={handleCreateUser}
                  className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
                >
                  <div className="flex items-center gap-2">
                    <UserPlus className="h-4 w-4 text-amber-400" />
                    <h2 className="text-sm font-bold text-white">Add Verified User</h2>
                  </div>
                  <p className="text-xs text-slate-400">
                    Provisions a pre-confirmed Supabase Auth account immediately.
                  </p>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-400">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={newUserEmail}
                      onChange={(e) => setNewUserEmail(e.target.value)}
                      placeholder="traveler@example.com"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-400">
                      Display Name
                    </label>
                    <input
                      type="text"
                      value={newUserName}
                      onChange={(e) => setNewUserName(e.target.value)}
                      placeholder="Optional name"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-400">
                      Temporary Password (min 8 chars)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={newUserPassword}
                      onChange={(e) => setNewUserPassword(e.target.value)}
                      placeholder="Strong initial password"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-amber-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={creatingUser}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {creatingUser ? "Creating..." : "Create User"}
                  </button>
                </form>

                {/* Directory Card */}
                <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 lg:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-bold text-white">
                        User Accounts ({filteredUsers.length})
                      </h2>
                      <p className="text-xs text-slate-400">
                        Track sign-ins, trip membership, and block or remove accounts.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
                        <input
                          type="search"
                          value={userSearch}
                          onChange={(e) => setUserSearch(e.target.value)}
                          placeholder="Search email or name..."
                          className="w-44 rounded-xl border border-slate-700 bg-slate-950 py-1.5 pl-8 pr-3 text-xs text-white outline-none focus:border-amber-500 sm:w-52"
                        />
                      </div>
                      <select
                        value={userFilter}
                        onChange={(e) =>
                          setUserFilter(e.target.value as "all" | "active" | "blocked")
                        }
                        className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-amber-500"
                      >
                        <option value="all">All Status</option>
                        <option value="active">Active Only</option>
                        <option value="blocked">Blocked Only</option>
                      </select>
                    </div>
                  </div>

                  {filteredUsers.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-800 py-8 text-center text-xs text-slate-400">
                      No matching users found.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {filteredUsers.map((u) => (
                        <div
                          key={u.id}
                          className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 sm:flex-row sm:items-center"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate text-xs font-semibold text-white">
                                {u.displayName || u.email}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                                  u.isBlocked
                                    ? "bg-rose-500/15 text-rose-300"
                                    : "bg-emerald-500/15 text-emerald-300"
                                }`}
                              >
                                {u.isBlocked ? "Blocked" : "Active"}
                              </span>
                              {u.adminTripCount > 0 && (
                                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-300">
                                  Admin on {u.adminTripCount} trip
                                  {u.adminTripCount > 1 ? "s" : ""}
                                </span>
                              )}
                            </div>
                            <p className="truncate text-xs text-slate-400">{u.email}</p>
                            <p className="text-xs text-slate-500">
                              Joined {formatDateTime(u.createdAt)} · Last sign-in{" "}
                              {formatDateTime(u.lastSignInAt)} · {u.tripCount} trip
                              {u.tripCount === 1 ? "" : "s"}
                            </p>
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={busyUserId === u.id}
                              onClick={() => void handleToggleBlock(u)}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                                u.isBlocked
                                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                                  : "border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
                              }`}
                            >
                              {u.isBlocked ? (
                                <>
                                  <UserCheck className="h-3.5 w-3.5" /> Unblock
                                </>
                              ) : (
                                <>
                                  <Ban className="h-3.5 w-3.5" /> Block
                                </>
                              )}
                            </button>

                            {confirmDeleteUserId === u.id ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busyUserId === u.id}
                                  onClick={() => void handleDeleteUser(u)}
                                  className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                                >
                                  Confirm Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteUserId(null)}
                                  className="rounded-lg border border-slate-700 px-2 py-1.5 text-xs text-slate-300"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={busyUserId === u.id}
                                onClick={() => setConfirmDeleteUserId(u.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                              >
                                <Trash2 className="h-3.5 w-3.5" /> Delete
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Demo Sandbox Roster Controls (always available) */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-white">
                    Rajasthan Demo Roster Controls
                  </h2>
                  <p className="text-xs text-slate-400">
                    Add members, toggle organizer roles, or mark early departures locally.
                  </p>
                </div>
                <form
                  onSubmit={handleAddDemoMember}
                  className="flex flex-wrap items-center gap-2"
                >
                  <input
                    type="text"
                    value={demoMemberName}
                    onChange={(e) => setDemoMemberName(e.target.value)}
                    placeholder="New member name..."
                    className="w-40 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white outline-none focus:border-amber-500"
                  />
                  <select
                    value={demoMemberRole}
                    onChange={(e) => setDemoMemberRole(e.target.value as MemberRole)}
                    className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 outline-none"
                  >
                    <option value="member">Member</option>
                    <option value="admin">Admin</option>
                  </select>
                  <button
                    type="submit"
                    disabled={busyDemoMemberId === "new" || !demoMemberName.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                  >
                    <UserPlus className="h-3.5 w-3.5" /> Add
                  </button>
                </form>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                {(demoBundle?.members || []).map((m) => {
                  const hasLeft = Boolean(m.left_at);
                  return (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-semibold text-white">
                            {m.display_name}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                              m.role === "admin"
                                ? "bg-amber-500/15 text-amber-300"
                                : "bg-slate-800 text-slate-300"
                            }`}
                          >
                            {m.role}
                          </span>
                          {hasLeft && (
                            <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-xs font-semibold text-rose-300">
                              Left
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          Joined {formatDateTime(m.joined_at)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyDemoMemberId === m.id}
                          onClick={() => void handleToggleDemoRole(m.id, m.role)}
                          className="rounded-lg border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800"
                        >
                          {m.role === "admin" ? "Demote" : "Make Admin"}
                        </button>
                        <button
                          type="button"
                          disabled={busyDemoMemberId === m.id}
                          onClick={() => void handleToggleDemoLeft(m.id, hasLeft)}
                          className={`rounded-lg border px-2 py-1 text-xs font-medium ${
                            hasLeft
                              ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                              : "border-amber-500/35 bg-amber-500/10 text-amber-300"
                          }`}
                        >
                          {hasLeft ? "Rejoin" : "Mark Left"}
                        </button>
                        <button
                          type="button"
                          disabled={busyDemoMemberId === m.id}
                          onClick={() => void handleRemoveDemoMember(m.id, m.display_name)}
                          className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
                          title="Remove member from demo"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TRIPS TAB */}
        {activeTab === "trips" && (
          <div className="space-y-6">
            {requiresServiceRoleTrips && (
              <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-200">
                Add <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> (or{" "}
                <code className="font-mono">SUPABASE_SECRET_KEY</code>) in Vercel environment
                variables and trigger a redeploy to list, close, reopen, or delete all live trips.
              </div>
            )}

            {tripsPermissionError && (
              <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-200">
                <p className="font-bold text-rose-100">
                  Supabase Postgres Error: {tripsPermissionError}
                </p>
                <p className="mt-1 text-rose-200/90">
                  Run <code className="font-mono">supabase/migrations/003_fix_rls_and_admin.sql</code>{" "}
                  in your Supabase SQL Editor to grant <code className="font-mono">service_role</code>{" "}
                  full table access, and make sure your server key is added in Vercel (then redeploy).
                </p>
              </div>
            )}

            {!requiresServiceRoleTrips && (
              <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-white">
                      Global Trips ({filteredTrips.length})
                    </h2>
                    <p className="text-xs text-slate-400">
                      Inspect total spend, organizers, lock/reopen trips, or delete obsolete trips.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
                      <input
                        type="search"
                        value={tripSearch}
                        onChange={(e) => setTripSearch(e.target.value)}
                        placeholder="Filter trips..."
                        className="w-44 rounded-xl border border-slate-700 bg-slate-950 py-1.5 pl-8 pr-3 text-xs text-white outline-none focus:border-amber-500"
                      />
                    </div>
                    <select
                      value={tripFilter}
                      onChange={(e) =>
                        setTripFilter(e.target.value as "all" | "active" | "closed")
                      }
                      className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 outline-none"
                    >
                      <option value="all">All Trips</option>
                      <option value="active">Active</option>
                      <option value="closed">Closed</option>
                    </select>
                  </div>
                </div>

                {filteredTrips.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-800 py-8 text-center text-xs text-slate-400">
                    No matching trips found.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredTrips.map((t) => (
                      <div
                        key={t.id}
                        className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4 sm:flex-row sm:items-center"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-white">
                              {t.name}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                                t.status === "active"
                                  ? "bg-emerald-500/15 text-emerald-300"
                                  : "bg-slate-700/60 text-slate-300"
                              }`}
                            >
                              {t.status}
                            </span>
                            <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-xs font-semibold text-sky-300">
                              {formatMoney(t.totalSpend, t.currency)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400">
                            {t.origin} → {t.destination} · {t.start_date} to {t.end_date}
                          </p>
                          <p className="text-xs text-slate-500">
                            {t.memberCount} members · {t.expenseCount} expenses · Admins:{" "}
                            {t.adminNames.length > 0 ? t.adminNames.join(", ") : "None"}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={busyTripId === t.id}
                            onClick={() =>
                              void handleTripAction(
                                t,
                                t.status === "active" ? "close" : "reopen"
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                          >
                            {t.status === "active" ? (
                              <>
                                <Lock className="h-3.5 w-3.5" /> Close Trip
                              </>
                            ) : (
                              <>
                                <Unlock className="h-3.5 w-3.5" /> Reopen
                              </>
                            )}
                          </button>

                          {confirmDeleteTripId === t.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busyTripId === t.id}
                                onClick={() => void handleTripAction(t, "delete")}
                                className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteTripId(null)}
                                className="rounded-lg border border-slate-700 px-2 py-1.5 text-xs text-slate-300"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={busyTripId === t.id}
                              onClick={() => setConfirmDeleteTripId(t.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Delete
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Demo Trip Sandbox Card */}
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 sm:flex-row sm:items-center">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-white">
                    {demoBundle?.trip.name || "Rajasthan Demo Trip"}
                  </h3>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      demoHidden
                        ? "bg-rose-500/15 text-rose-300"
                        : demoBundle?.trip.status === "closed"
                          ? "bg-slate-700 text-slate-300"
                          : "bg-emerald-500/15 text-emerald-300"
                    }`}
                  >
                    {demoHidden ? "removed" : demoBundle?.trip.status || "active"}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  {demoHidden
                    ? "Demo mode is disabled and hidden from public navigation."
                    : demoBundle
                      ? `${demoBundle.members.length} members · ${demoBundle.expenses.length} expenses · ${demoBundle.stops.length} stops`
                      : "Local interactive sandbox dataset"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!demoHidden && (
                  <>
                    <button
                      type="button"
                      onClick={() => navigate("/demo")}
                      className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                    >
                      Open Demo
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleDemoTripStatus()}
                      className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"
                    >
                      {demoBundle?.trip.status === "closed" ? "Reopen Demo" : "Close Demo"}
                    </button>
                    <button
                      type="button"
                      onClick={handleResetDemo}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Reset Baseline
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => void handleToggleDemoRemoved(!demoHidden)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                    demoHidden
                      ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                      : "border-rose-500/35 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                  }`}
                >
                  {demoHidden ? (
                    <>
                      <RotateCcw className="h-3.5 w-3.5" /> Restore Demo
                    </>
                  ) : (
                    <>
                      <Trash2 className="h-3.5 w-3.5" /> Remove Demo
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* AI & LLM TAB */}
        {activeTab === "ai" && (
          <form
            onSubmit={(e) => void handleSaveAi(e, false)}
            className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-white">
                  AI Chat Expense Parser & Provider Routing
                </h2>
                <p className="text-xs text-slate-400">
                  Switch live between deterministic zero-cost parsing and free-tier or Claude
                  models without redeploying.
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={aiEnabled}
                  onChange={(e) => setAiEnabled(e.target.checked)}
                  className="h-4 w-4 accent-amber-500"
                />
                <span>AI Assistant {aiEnabled ? "Enabled" : "Disabled"}</span>
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(Object.keys(PROVIDER_META) as AiProvider[]).map((key) => {
                const meta = PROVIDER_META[key];
                const selected = aiProvider === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setAiProvider(key);
                      setAiModel(meta.defaultModel);
                    }}
                    className={`rounded-xl border p-3.5 text-left transition ${
                      selected
                        ? "border-amber-500 bg-amber-500/10"
                        : "border-slate-800 bg-slate-950/60 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">{meta.label}</span>
                      <span className="rounded-full bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-300">
                        {meta.badge}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-400">{meta.hint}</p>
                  </button>
                );
              })}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-400">
                  Target Model ID
                </label>
                <input
                  type="text"
                  value={aiModel}
                  onChange={(e) => setAiModel(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-400">
                  Runtime Provider API Key{" "}
                  {health?.aiSettings.hasApiKey ? "(Currently Set)" : "(Optional override)"}
                </label>
                <input
                  type="password"
                  value={aiApiKey}
                  onChange={(e) => setAiApiKey(e.target.value)}
                  placeholder="Paste API key to store in server runtime memory"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={savingAi}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {savingAi ? "Applying..." : "Save AI Configuration"}
              </button>
              {health?.aiSettings.hasApiKey && (
                <button
                  type="button"
                  disabled={savingAi}
                  onClick={(e) => void handleSaveAi(e, true)}
                  className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                >
                  Clear Stored Key
                </button>
              )}
            </div>
          </form>
        )}

        {/* SECURITY & AUDIT TAB */}
        {activeTab === "security" && (
          <div className="space-y-6">
            {/* Security Posture */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {[
                {
                  label: "Supabase Public",
                  ok: Boolean(health?.supabaseConfigured),
                },
                {
                  label: "Service / Secret Key",
                  ok: Boolean(health?.serviceRoleConfigured),
                },
                {
                  label: "Invite Crypto Key",
                  ok: Boolean(health?.inviteSecretConfigured),
                },
                {
                  label: "Admin Password",
                  ok: Boolean(health?.ghostopPasswordConfigured),
                },
                {
                  label: "AI Engine / Key",
                  ok: Boolean(health?.anthropicConfigured),
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-3.5 py-3 text-xs"
                >
                  <span className="font-medium text-slate-300">{item.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      item.ok
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    {item.ok ? "Configured" : "Not Set"}
                  </span>
                </div>
              ))}
            </div>

            {/* Encrypted Invites */}
            <div className="grid gap-6 lg:grid-cols-2">
              <form
                onSubmit={handleIssueInvite}
                className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
              >
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-amber-400" />
                  <h2 className="text-sm font-bold text-white">
                    Issue AES-256-GCM Invite Token
                  </h2>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    minLength={4}
                    maxLength={64}
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value)}
                    placeholder="Trip join code"
                    className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-amber-500 sm:col-span-2"
                  />
                  <input
                    type="number"
                    min={1}
                    max={720}
                    value={tokenTtlHours}
                    onChange={(e) => setTokenTtlHours(e.target.value)}
                    placeholder="TTL hrs"
                    className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-amber-500"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                >
                  Mint Encrypted Token
                </button>
                {issuedToken && (
                  <div className="rounded-xl border border-slate-700 bg-slate-950 p-3">
                    <p className="mb-1 text-xs uppercase tracking-wider text-slate-400">
                      Issued Token
                    </p>
                    <p className="break-all font-mono text-xs text-emerald-300">
                      {issuedToken}
                    </p>
                  </div>
                )}
              </form>

              <form
                onSubmit={handleRevokeInvite}
                className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
              >
                <div className="flex items-center gap-2">
                  <Ban className="h-4 w-4 text-rose-400" />
                  <h2 className="text-sm font-bold text-white">
                    Revoke Compromised Invite Token
                  </h2>
                </div>
                <p className="text-xs text-slate-400">
                  Immediately blocks a leaked encrypted invite token from redeeming access.
                </p>
                <input
                  type="text"
                  required
                  value={revokeInput}
                  onChange={(e) => setRevokeInput(e.target.value)}
                  placeholder="Paste encrypted token to revoke..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-rose-500"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
                  >
                    Revoke Token
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleClearLocks()}
                    className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                  >
                    Clear Rate-Limit Locks
                  </button>
                </div>
              </form>
            </div>

            {/* Security Telemetry Stream */}
            <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-white">
                    Live Security &amp; Audit Stream ({filteredAudit.length})
                  </h2>
                  <p className="text-xs text-slate-400">
                    Tracks logins, prompt-injection blocks, user moderation, and trip overrides.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="search"
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Filter events..."
                    className="w-44 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white outline-none focus:border-amber-500"
                  />
                  <button
                    type="button"
                    onClick={handleExportAuditCsv}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5" /> Export CSV
                  </button>
                </div>
              </div>

              {filteredAudit.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-800 py-8 text-center text-xs text-slate-400">
                  No audit events recorded yet.
                </div>
              ) : (
                <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
                  {filteredAudit.map((ev) => {
                    const isAlert =
                      ev.type === "admin_login_fail" ||
                      ev.type === "injection_blocked" ||
                      ev.type === "invite_verify_fail" ||
                      ev.type === "user_blocked" ||
                      ev.type === "user_deleted";
                    return (
                      <div
                        key={ev.id}
                        className="flex flex-col justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/75 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                              isAlert
                                ? "bg-rose-500/15 text-rose-300"
                                : "bg-sky-500/15 text-sky-300"
                            }`}
                          >
                            {AUDIT_LABELS[ev.type] || ev.type}
                          </span>
                          <span className="text-slate-200">{ev.detail}</span>
                        </div>
                        <span className="shrink-0 font-mono text-xs text-slate-500">
                          {formatDateTime(ev.ts)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
