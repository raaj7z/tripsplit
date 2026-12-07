import { useEffect, useMemo, useRef, useState } from "react";
import { Send, Sparkles, Undo2, Bot, Receipt, Loader2, CheckCircle2 } from "lucide-react";
import type { Expense, Stop, Trip, TripMember, TripMessage } from "@/types";
import {
  looksLikeExpenseMessage,
  parseExpenseDeterministically,
  type ParsedChatExpense,
  type TripChatContextSnapshot,
} from "@/lib/chat-expense-parser";
import { convertToBase, formatMoney } from "@/lib/currency";
import { eligibleMemberIds } from "@/lib/temporal";
import { computeEqualSplits } from "@/lib/splitting";
import { createExpense, deleteExpense, sendTripMessage } from "@/lib/trip-service";
import {
  getInitials,
  getMemberColor,
  formatRelativeTime,
  dismissMobileKeyboard,
} from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, Input } from "@/components/ui/primitives";
import { CategoryBadge } from "@/components/expense/CategoryBadge";
import { useToast } from "@/components/providers";

const QUICK_PROMPTS = [
  "I spent 500 for lunch while Riya spent 900 on cab",
  "Who owes whom right now?",
  "How much did Riya spend?",
];

export function TripChatPanel({
  trip,
  members,
  messages,
  defaultSenderName,
  readOnly = false,
  expenses = [],
  stops = [],
  netBalances = {},
  transactions = [],
  totalSpend = 0,
  onExpenseMutated,
}: {
  trip: Trip;
  members: TripMember[];
  messages: TripMessage[];
  defaultSenderName: string;
  readOnly?: boolean;
  expenses?: Expense[];
  stops?: Stop[];
  netBalances?: Record<string, number>;
  transactions?: { fromName: string; toName: string; amount: number }[];
  totalSpend?: number;
  onExpenseMutated: (
    actorName: string,
    eventType: "expense_added" | "expense_deleted",
    payload: Record<string, unknown>
  ) => Promise<void>;
}) {
  const { toast } = useToast();
  const activeMembers = members.filter((m) => !m.left_at);
  const [senderName, setSenderName] = useState(
    activeMembers.find((m) => m.display_name === defaultSenderName)?.display_name ??
      activeMembers[0]?.display_name ??
      defaultSenderName
  );
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [pendingUserMsgs, setPendingUserMsgs] = useState<TripMessage[]>([]);
  const [aiStatusCard, setAiStatusCard] = useState<{
    id: string;
    phase: "adding" | "done";
    title: string;
    detail: string;
    amountText?: string;
    splitSummary?: { name: string; amount: number }[];
  } | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const tripContext = useMemo<TripChatContextSnapshot>(() => {
    const memberTotals: Record<string, number> = {};
    for (const m of members) memberTotals[m.display_name] = 0;
    for (const exp of expenses) {
      const payer = members.find((m) => m.id === exp.paid_by);
      if (payer) {
        memberTotals[payer.display_name] =
          (memberTotals[payer.display_name] ?? 0) + Number(exp.amount_in_base);
      }
    }
    return {
      tripName: trip.name,
      origin: trip.origin,
      destination: trip.destination,
      currency: trip.currency,
      budget: trip.budget,
      totalSpend,
      stops: stops.map((s) => s.name),
      memberTotals,
      netBalances: members
        .filter((m) => !m.left_at)
        .map((m) => ({
          name: m.display_name,
          net: Number((netBalances[m.id] ?? 0).toFixed(2)),
        })),
      transfers: transactions.map((t) => ({
        fromName: t.fromName,
        toName: t.toName,
        amount: t.amount,
      })),
    };
  }, [expenses, members, netBalances, stops, totalSpend, transactions, trip]);

  const displayMessages = useMemo(() => {
    const remainingPending = pendingUserMsgs.filter(
      (pending) =>
        !messages.some(
          (m) =>
            m.sender_type === pending.sender_type &&
            m.sender_name === pending.sender_name &&
            m.content === pending.content
        )
    );
    return [...messages, ...remainingPending];
  }, [messages, pendingUserMsgs]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [displayMessages.length, aiStatusCard?.phase]);

  async function handleSend(rawInput?: string) {
    const content = (rawInput ?? text).trim();
    if (!content || sending || readOnly) return;

    dismissMobileKeyboard();
    setSending(true);
    if (!rawInput) setText("");

    // Show user message immediately in the chat stream (0ms perceived latency)
    const nowIso = new Date().toISOString();
    const optMsg: TripMessage = {
      id: `opt-user-${Date.now()}`,
      trip_id: trip.id,
      sender_name: senderName,
      sender_type: "user",
      content,
      expense_id: null,
      metadata: null,
      created_at: nowIso,
    };
    setPendingUserMsgs((prev) => [...prev, optMsg]);

    // Show immediate optimistic "Adding & splitting..." status when expense-like
    const localPreview = parseExpenseDeterministically(
      content,
      senderName,
      activeMembers.map((m) => m.display_name),
      trip.currency,
      trip.end_date,
      tripContext
    );
    const likelyExpense = localPreview.isExpense || looksLikeExpenseMessage(content);
    const statusId = `opt-ai-${Date.now()}`;

    if (likelyExpense) {
      const previewNames =
        localPreview.splitAmongNames && localPreview.splitAmongNames.length > 0
          ? localPreview.splitAmongNames
          : activeMembers.map((m) => m.display_name);
      const previewSplitIds = eligibleMemberIds(
        members,
        new Date(`${localPreview.expenseDate}T12:00:00Z`)
      );
      const effectiveNames =
        previewNames.length > 0
          ? previewNames
          : members
              .filter((m) => previewSplitIds.includes(m.id))
              .map((m) => m.display_name);
      const equalPreview =
        localPreview.isExpense && localPreview.amount > 0 && effectiveNames.length > 0
          ? computeEqualSplits(localPreview.amount, effectiveNames)
          : null;

      setAiStatusCard({
        id: statusId,
        phase: "adding",
        title: localPreview.isExpense ? localPreview.title : "Expense bill",
        detail: localPreview.isExpense
          ? `Adding & splitting "${localPreview.title}" across ${effectiveNames.length} member(s)...`
          : "Adding & splitting bill...",
        amountText:
          localPreview.isExpense && localPreview.amount > 0
            ? formatMoney(localPreview.amount, localPreview.currency)
            : undefined,
        splitSummary: equalPreview
          ? effectiveNames.map((n) => ({ name: n, amount: equalPreview[n] ?? 0 }))
          : undefined,
      });
    }

    try {
      // Run chat persistence and AI bill parsing in parallel to minimize latency
      const [, res] = await Promise.all([
        sendTripMessage(trip.id, {
          senderName,
          senderType: "user",
          content,
        }),
        fetch("/api/chat-expense", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: content,
            senderName,
            members: activeMembers.map((m) => m.display_name),
            baseCurrency: trip.currency,
            defaultDate: trip.end_date,
            tripContext,
          }),
        }),
      ]);

      let handledExpense = false;
      if (res.ok) {
        const parsed = (await res.json()) as ParsedChatExpense;
        const itemsToLog =
          parsed.items && parsed.items.length > 0
            ? parsed.items
            : parsed.isExpense && parsed.amount > 0
              ? [parsed]
              : [];

        if (itemsToLog.length > 0) {
          handledExpense = true;
          const loggedTitles: string[] = [];

          for (const item of itemsToLog) {
            const payer =
              members.find(
                (m) => m.display_name.toLowerCase() === item.paidByName.toLowerCase()
              ) ??
              members.find(
                (m) => m.display_name.toLowerCase() === senderName.toLowerCase()
              ) ??
              members[0];

            if (!payer) continue;

            const expDateObj = new Date(`${item.expenseDate}T12:00:00Z`);
            const temporalEligible = eligibleMemberIds(members, expDateObj);

            let splitIds = temporalEligible;
            if (item.splitAmongNames && item.splitAmongNames.length > 0) {
              const requested = members
                .filter((m) =>
                  item.splitAmongNames!.some(
                    (n) => n.toLowerCase() === m.display_name.toLowerCase()
                  )
                )
                .map((m) => m.id);
              const filtered = requested.filter((id) => temporalEligible.includes(id));
              splitIds = filtered.length > 0 ? filtered : requested;
            }
            if (splitIds.length === 0) splitIds = [payer.id];

            const fx = await convertToBase(
              item.amount,
              item.currency,
              trip.currency
            );
            const equalMap = computeEqualSplits(fx.amountInBase, splitIds);
            const splitRows = splitIds.map((id) => ({
              member_id: id,
              amount: equalMap[id] ?? 0,
              override_eligible: false,
            }));

            const memberNameMap = Object.fromEntries(
              members.map((m) => [m.id, m.display_name])
            );
            const splitSummary = splitRows.map((s) => ({
              name: memberNameMap[s.member_id] ?? "Member",
              amount: s.amount,
            }));

            setAiStatusCard({
              id: statusId,
              phase: "adding",
              title: item.title,
              detail: `Saving "${item.title}" paid by ${payer.display_name} across ${splitRows.length} member(s)...`,
              amountText: formatMoney(fx.amountInBase, trip.currency),
              splitSummary,
            });

            const created = await createExpense(trip.id, {
              title: item.title,
              amount: item.amount,
              currency: item.currency,
              amount_in_base: fx.amountInBase,
              category: item.category,
              expense_date: item.expenseDate,
              paid_by: payer.id,
              split_type: "equal",
              is_fixed_cost: false,
              notes: `Logged via Crew Chat by ${senderName}`,
              splits: splitRows,
            });

            await sendTripMessage(trip.id, {
              senderName: "TripSplit AI",
              senderType: "ai",
              content: `Logged "${item.title}" (${formatMoney(
                fx.amountInBase,
                trip.currency
              )}) paid by ${payer.display_name} and split across ${splitRows.length} eligible member(s).`,
              expenseId: created.expenseId,
              metadata: {
                title: item.title,
                amount: item.amount,
                currency: item.currency,
                amount_in_base: fx.amountInBase,
                category: item.category,
                paid_by_name: payer.display_name,
                split_summary: splitSummary,
              },
            });

            loggedTitles.push(item.title);
            await onExpenseMutated(payer.display_name, "expense_added", {
              title: item.title,
              amount: item.amount,
              currency: item.currency,
            });
          }

          if (parsed.needsClarification && parsed.reply) {
            await sendTripMessage(trip.id, {
              senderName: "TripSplit AI",
              senderType: "ai",
              content: parsed.reply,
            });
          }

          setAiStatusCard((prev) => (prev?.id === statusId ? null : prev));

          if (typeof navigator !== "undefined" && navigator.vibrate) {
            navigator.vibrate([10, 40, 10]);
          }
          if (loggedTitles.length > 0) {
            toast(
              loggedTitles.length > 1
                ? `AI logged ${loggedTitles.length} expenses cleanly!`
                : `AI logged & split "${loggedTitles[0]}"!`,
              "success"
            );
          }
        } else if (parsed.reply) {
          // Conversational AI answer (balance/spend/stops question) or clarifying follow-up prompt
          await sendTripMessage(trip.id, {
            senderName: "TripSplit AI",
            senderType: "ai",
            content: parsed.reply,
          });
        }
      }
      if (!handledExpense) {
        setAiStatusCard((prev) => (prev?.id === statusId ? null : prev));
      }
    } catch (err) {
      setAiStatusCard((prev) => (prev?.id === statusId ? null : prev));
      toast(err instanceof Error ? err.message : "Could not send message", "error");
    } finally {
      setSending(false);
    }
  }

  async function handleUndoExpense(expenseId: string, title?: string) {
    await deleteExpense(trip.id, expenseId);
    await onExpenseMutated(senderName, "expense_deleted", {
      title: title ?? "chat expense",
    });
    toast(`Reverted "${title ?? "expense"}"`, "info");
  }

  return (
    <Card className="flex flex-col overflow-hidden p-0">
      {/* Chat Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand to-accent text-white shadow-sm">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-ink">
              Crew Chat Room &amp; AI Copilot
            </h2>
            <p className="text-xs text-muted">
              Chat casually with the crew, ask balance questions, or log multi-person expenses
            </p>
          </div>
        </div>

        {!readOnly && activeMembers.length > 0 && (
          <div className="flex items-center gap-2 text-xs">
            <span className="font-medium text-muted">Chatting as:</span>
            <select
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              className="rounded-lg border border-border bg-white px-2.5 py-1.5 font-semibold text-ink focus:border-brand focus:outline-none"
            >
              {activeMembers.map((m) => (
                <option key={m.id} value={m.display_name}>
                  {m.display_name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Messages Stream */}
      <div className="max-h-[420px] min-h-[280px] space-y-3 overflow-y-auto bg-white p-5">
        {displayMessages.map((msg) => {
          const isAi = msg.sender_type === "ai";
          return (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${isAi ? "" : ""}`}
            >
              <div
                style={{
                  backgroundColor: isAi ? "#0EA5E9" : getMemberColor(msg.sender_name),
                }}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
              >
                {isAi ? <Bot className="h-4 w-4" /> : getInitials(msg.sender_name)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-ink">
                    {msg.sender_name}
                  </span>
                  {isAi && (
                    <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-bold text-sky-700">
                      AI Copilot
                    </span>
                  )}
                  <span className="text-xs text-muted">
                    {formatRelativeTime(msg.created_at)}
                  </span>
                </div>
                <p className="mt-1 text-sm text-ink">{msg.content}</p>

                {msg.metadata?.title && (
                  <div className="mt-2 rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Receipt className="h-3.5 w-3.5 text-brand" />
                        <span className="font-bold text-ink">
                          {msg.metadata.title}
                        </span>
                        {msg.metadata.category && (
                          <CategoryBadge category={msg.metadata.category} />
                        )}
                      </div>
                      <span className="font-mono text-sm font-black text-brand">
                        {formatMoney(
                          msg.metadata.amount_in_base ?? msg.metadata.amount ?? 0,
                          trip.currency
                        )}
                      </span>
                    </div>
                    {msg.metadata.split_summary && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {msg.metadata.split_summary.map((s) => (
                          <span
                            key={s.name}
                            className="rounded-md bg-white px-2 py-0.5 text-xs font-medium text-ink shadow-sm"
                          >
                            {s.name}: {formatMoney(s.amount, trip.currency)}
                          </span>
                        ))}
                      </div>
                    )}
                    {!readOnly && msg.expense_id && (
                      <button
                        type="button"
                        onClick={() =>
                          handleUndoExpense(msg.expense_id!, msg.metadata?.title)
                        }
                        className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-negative hover:underline"
                      >
                        <Undo2 className="h-3 w-3" />
                        Undo auto-logged expense
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {aiStatusCard && (
          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-500 text-xs font-bold text-white">
              <Bot className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-ink">TripSplit AI</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-bold text-sky-700">
                  {aiStatusCard.phase === "adding" ? (
                    <>
                      <Loader2 className="h-3 w-3 animate-spin" /> Adding &amp; splitting
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Added &amp; split
                    </>
                  )}
                </span>
              </div>
              <p className="mt-1 text-sm text-ink">{aiStatusCard.detail}</p>
              {(aiStatusCard.amountText || aiStatusCard.splitSummary) && (
                <div className="mt-2 rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Receipt className="h-3.5 w-3.5 text-brand" />
                      <span className="font-bold text-ink">{aiStatusCard.title}</span>
                    </div>
                    {aiStatusCard.amountText && (
                      <span className="font-mono text-sm font-black text-brand">
                        {aiStatusCard.amountText}
                      </span>
                    )}
                  </div>
                  {aiStatusCard.splitSummary && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {aiStatusCard.splitSummary.map((s) => (
                        <span
                          key={s.name}
                          className="rounded-md bg-white px-2 py-0.5 text-xs font-medium text-ink shadow-sm"
                        >
                          {s.name}: {formatMoney(s.amount, trip.currency)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick Prompts & Input */}
      {!readOnly && (
        <div className="border-t border-border bg-surface p-4 space-y-2.5">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={sending}
                onClick={() => handleSend(q)}
                className="rounded-full border border-border bg-white px-2.5 py-1 text-xs font-medium text-ink transition hover:border-brand hover:text-brand"
              >
                {q}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex gap-2"
          >
            <Input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder='Message crew or log bill e.g. "I paid 1200 for train tickets"'
              enterKeyHint="send"
              disabled={sending}
            />
            <Button type="submit" disabled={sending || !text.trim()}>
              <Send className="h-4 w-4" />
              {sending ? "Splitting..." : "Send"}
            </Button>
          </form>
        </div>
      )}
    </Card>
  );
}
