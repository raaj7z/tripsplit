import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ShieldCheck,
  Lock,
  LogOut,
  KeyRound,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Download,
  Plus,
  Bot,
  Activity,
  Ban,
  RefreshCw,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { createInitialDemoBundle } from "@/lib/demo-data";
import { resetDemoBundle, fetchTripBundle } from "@/lib/trip-service";
import { buildExpensesCsv, downloadCsv } from "@/lib/export";
import type { AiProvider, SecurityAuditEvent } from "@/lib/prompt-guard";
import { Button } from "@/components/ui/button";
import { Card, Input } from "@/components/ui/primitives";
import { useToast } from "@/components/providers";

const GHOST_SESSION_KEY = "tripsplit_ghostop_session";

interface HealthData {
  supabaseConfigured: boolean;
  serviceRoleConfigured: boolean;
  anthropicConfigured: boolean;
  inviteSecretConfigured: boolean;
  ghostopPasswordConfigured: boolean;
  environment: string;
  aiSettings?: {
    aiChatEnabled: boolean;
    provider: AiProvider;
    model: string;
    hasApiKey: boolean;
  };
}

const PROVIDER_OPTIONS: { value: AiProvider; label: string; defaultModel: string }[] = [
  {
    value: "gemini",
    label: "Google Gemini (Free Tier — AI Studio)",
    defaultModel: "gemini-2.5-flash",
  },
  {
    value: "groq",
    label: "Groq (Free Tier — Llama 3.3 70B)",
    defaultModel: "llama-3.3-70b-versatile",
  },
  {
    value: "openrouter",
    label: "OpenRouter (Free Tier Models)",
    defaultModel: "meta-llama/llama-3.3-70b-instruct:free",
  },
  {
    value: "anthropic",
    label: "Anthropic Claude",
    defaultModel: "claude-sonnet-4-6",
  },
  {
    value: "deterministic",
    label: "Built-in Deterministic NLP (Zero API Key)",
    defaultModel: "built-in-nlp",
  },
];

export default function GhostOpPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [username, setUsername] = useState("ghostop");
  const [password, setPassword] = useState("");
  const [sessionToken, setSessionToken] = useState<string | null>(() =>
    typeof window !== "undefined" ? sessionStorage.getItem(GHOST_SESSION_KEY) : null
  );
  const [authedUser, setAuthedUser] = useState<string | null>(null);
  const [checking, setChecking] = useState(Boolean(sessionToken));
  const [loggingIn, setLoggingIn] = useState(false);
  const [health, setHealth] = useState<HealthData | null>(null);
  const [usingDevFallback, setUsingDevFallback] = useState(false);

  // AI / LLM Controls
  const [aiChatEnabled, setAiChatEnabled] = useState(true);
  const [provider, setProvider] = useState<AiProvider>("deterministic");
  const [model, setModel] = useState("built-in-nlp");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [hasServerKey, setHasServerKey] = useState(false);
  const [savingAi, setSavingAi] = useState(false);

  // Encrypted Invite & Revocation
  const [rawCode, setRawCode] = useState("RAJ2026X");
  const [issuedToken, setIssuedToken] = useState("");
  const [revokeInput, setRevokeInput] = useState("");

  // Audit Tracking
  const [auditEvents, setAuditEvents] = useState<SecurityAuditEvent[]>([]);

  async function loadAdminData(token: string) {
    const [hRes, aRes] = await Promise.all([
      fetch("/api/ghostop-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "health", sessionToken: token }),
      }),
      fetch("/api/ghostop-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "audit", sessionToken: token }),
      }),
    ]);
    if (hRes.ok) {
      const data = (await hRes.json()) as HealthData;
      setHealth(data);
      if (data.aiSettings) {
        setAiChatEnabled(data.aiSettings.aiChatEnabled);
        setProvider(data.aiSettings.provider);
        setModel(data.aiSettings.model);
        setHasServerKey(data.aiSettings.hasApiKey);
      }
    }
    if (aRes.ok) {
      const aData = (await aRes.json()) as { events: SecurityAuditEvent[] };
      setAuditEvents(aData.events ?? []);
    }
  }

  useEffect(() => {
    if (!sessionToken) {
      setChecking(false);
      return;
    }
    let active = true;
    fetch("/api/ghostop-auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify", sessionToken }),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: { valid: boolean; username?: string }) => {
        if (!active) return;
        if (d.valid) {
          setAuthedUser(d.username ?? "ghostop");
          loadAdminData(sessionToken);
        } else {
          sessionStorage.removeItem(GHOST_SESSION_KEY);
          setSessionToken(null);
        }
      })
      .catch(() => {
        if (!active) return;
        sessionStorage.removeItem(GHOST_SESSION_KEY);
        setSessionToken(null);
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [sessionToken]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoggingIn(true);
    try {
      const res = await fetch("/api/ghostop-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login", username, password }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        sessionToken?: string;
        username?: string;
        usingDevFallback?: boolean;
        error?: string;
      };
      if (!res.ok || !data.sessionToken) {
        toast(data.error || "Authentication failed", "error");
        return;
      }
      sessionStorage.setItem(GHOST_SESSION_KEY, data.sessionToken);
      setSessionToken(data.sessionToken);
      setAuthedUser(data.username ?? "ghostop");
      setUsingDevFallback(Boolean(data.usingDevFallback));
      setPassword("");
      await loadAdminData(data.sessionToken);
      toast("Admin console unlocked", "success");
    } catch {
      toast("Could not reach admin auth endpoint", "error");
    } finally {
      setLoggingIn(false);
    }
  }

  function handleLogout() {
    sessionStorage.removeItem(GHOST_SESSION_KEY);
    setSessionToken(null);
    setAuthedUser(null);
    setHealth(null);
    toast("Admin session locked", "info");
  }

  async function handleSaveAiConfig(clearKey = false) {
    if (!sessionToken) return;
    setSavingAi(true);
    try {
      const res = await fetch("/api/ghostop-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update-ai",
          sessionToken,
          aiChatEnabled,
          provider,
          model,
          apiKey: apiKeyInput.trim() || undefined,
          clearApiKey: clearKey,
        }),
      });
      if (!res.ok) {
        toast("Failed to update AI settings", "error");
        return;
      }
      const data = (await res.json()) as {
        aiSettings: NonNullable<HealthData["aiSettings"]>;
      };
      localStorage.setItem(
        "tripsplit_ai_enabled",
        String(data.aiSettings.aiChatEnabled)
      );
      setHasServerKey(data.aiSettings.hasApiKey);
      setApiKeyInput("");
      queryClient.invalidateQueries({ queryKey: ["public-ai-settings"] });
      await loadAdminData(sessionToken);
      toast(
        data.aiSettings.aiChatEnabled
          ? `AI updated (${data.aiSettings.provider})`
          : "AI Chat & Summaries completely disabled across UI",
        "success"
      );
    } finally {
      setSavingAi(false);
    }
  }

  async function handleGenerateEncryptedInvite() {
    const res = await fetch("/api/invite-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "issue",
        code: rawCode.trim(),
        expiresInHours: 168,
      }),
    });
    const data = (await res.json()) as { encryptedToken?: string; error?: string };
    if (!res.ok || !data.encryptedToken) {
      toast(data.error || "Could not generate encrypted token", "error");
      return;
    }
    setIssuedToken(data.encryptedToken);
    if (sessionToken) loadAdminData(sessionToken);
    toast("AES-256-GCM encrypted invite token generated", "success");
  }

  async function handleRevokeToken() {
    if (!sessionToken || !revokeInput.trim()) return;
    const res = await fetch("/api/ghostop-auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "revoke-token",
        sessionToken,
        tokenToRevoke: revokeInput.trim(),
      }),
    });
    if (res.ok) {
      setRevokeInput("");
      await loadAdminData(sessionToken);
      toast("Invite token revoked immediately", "success");
    }
  }

  async function handleExportDemoAudit() {
    const bundle = await fetchTripBundle("demo-rajasthan");
    const csv = buildExpensesCsv(
      bundle.expenses,
      bundle.splits,
      bundle.members,
      bundle.trip.currency
    );
    downloadCsv("tripsplit-audit.csv", csv);
    toast("Exported audit CSV", "success");
  }

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-300">
        Verifying administrative credentials...
      </div>
    );
  }

  if (!authedUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-12">
        <div className="w-full max-w-md space-y-5">
          <div className="text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/20 text-brand ring-1 ring-sky-400/30">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h1 className="mt-3 text-2xl font-black tracking-tight text-white">
              Restricted Admin Console
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              Confidential fallback authentication. Brute-force attempts are rate-limited.
            </p>
          </div>

          <Card className="border-slate-800 bg-slate-900 text-white hover:shadow-none">
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  Admin Username
                </label>
                <Input
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="border-slate-700 bg-slate-950 text-white"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  Admin Secret / Passcode
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter admin password"
                    className="border-slate-700 bg-slate-950 pl-9 text-white"
                  />
                </div>
              </div>
              <Button type="submit" disabled={loggingIn} className="w-full">
                {loggingIn ? "Verifying..." : "Unlock Console"}
              </Button>
            </form>
          </Card>

          <div className="text-center">
            <Link to="/" className="text-xs text-slate-400 hover:text-white">
              ← Return to TripSplit
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const demo = createInitialDemoBundle();

  return (
    <div className="min-h-screen bg-slate-950 px-4 py-8 text-slate-100 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tight text-white">
                TripSplit Admin &amp; Security Control
              </h1>
              <p className="text-xs text-slate-400">
                Operator <span className="font-semibold text-sky-400">{authedUser}</span>
                {usingDevFallback ? " · Local dev fallback secret active" : ""}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate("/new-trip")}
              className="border-slate-700 bg-slate-900 text-white hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              Create Trip
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              className="border-slate-700 bg-slate-900 text-red-400 hover:bg-slate-800"
            >
              <LogOut className="h-4 w-4" />
              Lock Session
            </Button>
          </div>
        </div>

        {/* AI / LLM Provider Controls */}
        <Card className="border-slate-800 bg-slate-900 text-slate-100 hover:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Bot className="h-5 w-5 text-brand" />
              <div>
                <h2 className="text-sm font-bold text-white">
                  AI Copilot &amp; LLM Provider Controls
                </h2>
                <p className="text-xs text-slate-400">
                  Choose a free-tier LLM (Gemini, Groq, OpenRouter), set an API key, or disable AI Chat to remove it completely from the UI.
                </p>
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-bold">
              <input
                type="checkbox"
                checked={aiChatEnabled}
                onChange={(e) => setAiChatEnabled(e.target.checked)}
                className="h-4 w-4 accent-brand"
              />
              <span>{aiChatEnabled ? "AI Chat Enabled" : "AI Chat Disabled (Hidden)"}</span>
            </label>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                LLM Provider
              </label>
              <select
                value={provider}
                onChange={(e) => {
                  const p = e.target.value as AiProvider;
                  setProvider(p);
                  const found = PROVIDER_OPTIONS.find((o) => o.value === p);
                  if (found) setModel(found.defaultModel);
                }}
                className="flex h-10 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white focus:border-brand focus:outline-none"
              >
                {PROVIDER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Model ID
              </label>
              <Input
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="border-slate-700 bg-slate-950 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                API Key ({hasServerKey ? "Key saved on server" : "No key set"})
              </label>
              <Input
                type="password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={
                  provider === "deterministic"
                    ? "No key needed"
                    : "Paste provider API key..."
                }
                disabled={provider === "deterministic"}
                className="border-slate-700 bg-slate-950 text-xs text-white"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" disabled={savingAi} onClick={() => handleSaveAiConfig(false)}>
              {savingAi ? "Saving..." : "Apply AI Settings"}
            </Button>
            {hasServerKey && (
              <Button
                size="sm"
                variant="outline"
                disabled={savingAi}
                onClick={() => handleSaveAiConfig(true)}
                className="border-slate-700 bg-slate-950 text-amber-300 hover:bg-slate-800"
              >
                Clear Saved Key
              </Button>
            )}
          </div>
        </Card>

        {/* Security Posture + Encrypted Invites */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Card className="border-slate-800 bg-slate-900 text-slate-100 hover:shadow-none">
            <h2 className="text-sm font-bold text-white">
              Server Security Posture
            </h2>
            <p className="text-xs text-slate-400">
              Runtime environment: {health?.environment ?? "checking..."}
            </p>
            <div className="mt-4 space-y-2 text-xs">
              {[
                ["Supabase Client Keys", health?.supabaseConfigured],
                ["Supabase Service Role", health?.serviceRoleConfigured],
                ["AES Invite Token Secret", health?.inviteSecretConfigured],
                ["Admin Password Configured", health?.ghostopPasswordConfigured],
                ["Prompt-Injection Shield", true],
              ].map(([label, ok]) => (
                <div
                  key={String(label)}
                  className="flex items-center justify-between rounded-lg bg-slate-950 px-3 py-2"
                >
                  <span>{label}</span>
                  {ok ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Active
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-400">
                      <XCircle className="h-3.5 w-3.5" /> Not Set
                    </span>
                  )}
                </div>
              ))}
            </div>
          </Card>

          <Card className="border-slate-800 bg-slate-900 text-slate-100 hover:shadow-none">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-accent" />
              <h2 className="text-sm font-bold text-white">
                AES-256-GCM Invite Issuer &amp; Revocation
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Generate tamper-proof invite tokens or revoke compromised tokens immediately.
            </p>
            <div className="mt-3 flex gap-2">
              <Input
                value={rawCode}
                onChange={(e) => setRawCode(e.target.value)}
                placeholder="Trip join code..."
                className="border-slate-700 bg-slate-950 text-xs text-white"
              />
              <Button size="sm" onClick={handleGenerateEncryptedInvite}>
                Encrypt
              </Button>
            </div>
            {issuedToken && (
              <div className="mt-2.5 rounded-lg border border-slate-700 bg-slate-950 p-2.5">
                <p className="break-all font-mono text-[11px] text-slate-300">
                  {issuedToken}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-2 border-slate-700 bg-slate-900 text-white hover:bg-slate-800"
                  onClick={async () => {
                    await navigator.clipboard.writeText(issuedToken);
                    toast("Copied encrypted invite token", "success");
                  }}
                >
                  Copy Token
                </Button>
              </div>
            )}
            <div className="mt-3 flex gap-2 border-t border-slate-800 pt-3">
              <Input
                value={revokeInput}
                onChange={(e) => setRevokeInput(e.target.value)}
                placeholder="Paste token to revoke..."
                className="border-slate-700 bg-slate-950 text-xs text-white"
              />
              <Button size="sm" variant="danger" onClick={handleRevokeToken}>
                <Ban className="h-3.5 w-3.5" />
                Revoke
              </Button>
            </div>
          </Card>
        </div>

        {/* Security Audit & Telemetry Stream */}
        <Card className="border-slate-800 bg-slate-900 text-slate-100 hover:shadow-none">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-brand" />
              <h2 className="text-sm font-bold text-white">
                Security &amp; Activity Telemetry ({auditEvents.length})
              </h2>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => sessionToken && loadAdminData(sessionToken)}
              className="border-slate-700 bg-slate-950 text-white hover:bg-slate-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
          </div>
          {auditEvents.length === 0 ? (
            <p className="text-xs text-slate-400">No security events recorded yet.</p>
          ) : (
            <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {auditEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-950 px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                        ev.type.includes("fail") || ev.type.includes("blocked") || ev.type.includes("revoked")
                          ? "bg-red-500/20 text-red-300"
                          : "bg-sky-500/20 text-sky-300"
                      }`}
                    >
                      {ev.type}
                    </span>
                    <span className="text-slate-200">{ev.detail}</span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-500">
                    {new Date(ev.ts).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Demo & Audit Operations */}
        <Card className="border-slate-800 bg-slate-900 text-slate-100 hover:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-white">
                Demo Sandbox &amp; Audit Export
              </h2>
              <p className="text-xs text-slate-400">
                {demo.trip.name} ({demo.members.length} members, {demo.expenses.length} seeded expenses)
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={handleExportDemoAudit}
                className="border-slate-700 bg-slate-950 text-white hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                Export Audit CSV
              </Button>
              <Button
                size="sm"
                variant="accent"
                onClick={() => {
                  resetDemoBundle();
                  toast("Demo sandbox reset to clean baseline", "success");
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Demo Sandbox
              </Button>
              <Link to="/demo">
                <Button size="sm">Open Demo</Button>
              </Link>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
