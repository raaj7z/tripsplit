import type { ExpenseCategory } from "../types";

export interface ParsedChatItem {
  title: string;
  amount: number;
  currency: string;
  category: ExpenseCategory;
  paidByName: string;
  splitAmongNames: string[] | null;
  expenseDate: string;
  genericTitle?: boolean;
}

export interface ParsedChatExpense {
  isExpense: boolean;
  title: string;
  amount: number;
  currency: string;
  category: ExpenseCategory;
  paidByName: string;
  splitAmongNames: string[] | null;
  expenseDate: string;
  reply: string;
  items?: ParsedChatItem[];
  needsClarification?: boolean;
  isQuestion?: boolean;
}

export interface TripChatContextSnapshot {
  tripName?: string;
  origin?: string;
  destination?: string;
  currency?: string;
  budget?: number | null;
  totalSpend?: number;
  stops?: string[];
  memberTotals?: Record<string, number>;
  netBalances?: { name: string; net: number }[];
  transfers?: { fromName: string; toName: string; amount: number }[];
}

const VALID_CATEGORIES = new Set<ExpenseCategory>([
  "stay",
  "food",
  "transport",
  "activities",
  "shopping",
  "other",
]);

const CURRENCY_PATTERNS: [RegExp, string][] = [
  [/\$\s*([\d,]+(?:\.\d{1,2})?)/i, "USD"],
  [/([\d,]+(?:\.\d{1,2})?)\s*(?:usd|dollars?)\b/i, "USD"],
  [/€\s*([\d,]+(?:\.\d{1,2})?)/i, "EUR"],
  [/([\d,]+(?:\.\d{1,2})?)\s*(?:eur|euros?)\b/i, "EUR"],
  [/£\s*([\d,]+(?:\.\d{1,2})?)/i, "GBP"],
  [/([\d,]+(?:\.\d{1,2})?)\s*(?:gbp|pounds?)\b/i, "GBP"],
  [/₹\s*([\d,]+(?:\.\d{1,2})?)/i, "INR"],
  [/([\d,]+(?:\.\d{1,2})?)\s*(?:inr|rs\.?|rupees?)\b/i, "INR"],
  [/([\d,]+(?:\.\d{1,2})?)\s*(?:aed|sgd|thb|jpy|aud)\b/i, "MATCH"],
];

export function inferCategory(text: string): ExpenseCategory {
  const lower = text.toLowerCase();
  if (/(ticket|train|flight|bus|cab|taxi|uber|ola|auto|scooter|bike|fuel|petrol|metro|toll|transport)/.test(lower)) {
    return "transport";
  }
  if (/(hotel|hostel|haveli|resort|room|stay|airbnb|villa|lodge|night)/.test(lower)) {
    return "stay";
  }
  if (/(dinner|lunch|breakfast|brunch|food|meal|thali|coffee|tea|chai|snack|drink|restaurant|cafe|pizza)/.test(lower)) {
    return "food";
  }
  if (/(boat|safari|fort|palace|museum|tour|entry|ride|activity|activities|show)/.test(lower)) {
    return "activities";
  }
  if (/(shop|shopping|market|souvenir|clothes|gift|bag)/.test(lower)) {
    return "shopping";
  }
  return "other";
}

export function looksLikeExpenseMessage(text: string): boolean {
  const lower = text.toLowerCase();
  if (looksLikeTripQuestion(text) && !/\b(log|add\s+expense|record)\b/i.test(lower)) {
    return false;
  }
  const hasMoneyVerb =
    /(paid|pay|spent|spend|bought|booked|cost|billed|split|log|add\s+expense)/.test(lower);
  const hasNumber = /\d/.test(text);
  return hasMoneyVerb && hasNumber;
}

export function looksLikeIncompleteExpense(text: string): boolean {
  const lower = text.toLowerCase().trim();
  if (looksLikeTripQuestion(lower)) return false;
  const mentionsPayment =
    /\b(?:i|me|we|[a-zA-Z]{2,20})\s+(?:paid|spent|bought|booked)\b/i.test(lower);
  const hasNumber = /\d/.test(lower);
  return mentionsPayment && !hasNumber;
}

export function looksLikeTripQuestion(text: string): boolean {
  const lower = text.toLowerCase().trim();
  if (!lower) return false;
  if (/@(?:ai|bot|copilot)\b/i.test(lower)) return true;
  if (
    /(who owes|how much|what'?s my balance|my balance|who paid|total spend|budget|settle|settlement|what stops|itinerary|summarize|trip summary)/i.test(
      lower
    )
  ) {
    return true;
  }
  return lower.endsWith("?") && /(owe|owes|spend|spent|paid|balance|budget|cost|stop|split)/.test(lower);
}

export function answerTripQuestion(
  question: string,
  senderName: string,
  memberNames: string[],
  ctx?: TripChatContextSnapshot
): string {
  const lower = question.toLowerCase();
  const currency = ctx?.currency || "INR";
  const fmt = (n: number) => `${currency} ${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

  if (/(who owes|settle|settlement|transfer)/i.test(lower)) {
    const transfers = ctx?.transfers ?? [];
    if (transfers.length === 0) {
      return "Everyone is completely settled up right now — zero transfers needed!";
    }
    const list = transfers
      .map((t) => `${t.fromName} → ${t.toName}: ${fmt(t.amount)}`)
      .join("; ");
    return `To settle up right now (${transfers.length} transfer${transfers.length > 1 ? "s" : ""}): ${list}.`;
  }

  if (/(balance|owed|my balance|i owe|gets back)/i.test(lower)) {
    const targetMember =
      memberNames.find((n) =>
        new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(lower)
      ) ?? senderName;
    const entry = ctx?.netBalances?.find(
      (b) => b.name.toLowerCase() === targetMember.toLowerCase()
    );
    if (entry) {
      if (Math.abs(entry.net) < 0.01) {
        return `${entry.name}'s balance is currently settled (₹0).`;
      }
      return entry.net > 0
        ? `${entry.name} gets back ${fmt(entry.net)} overall.`
        : `${entry.name} currently owes ${fmt(Math.abs(entry.net))}.`;
    }
  }

  if (/(how much|spent|paid|total|budget|remaining|left)/i.test(lower)) {
    const targetMember = memberNames.find((n) =>
      new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(lower)
    );
    if (targetMember && !/\btotal\b/i.test(lower) && ctx?.memberTotals) {
      const paid = ctx.memberTotals[targetMember] ?? 0;
      return `${targetMember} has paid ${fmt(paid)} so far on this trip.`;
    }
    const total = ctx?.totalSpend ?? 0;
    if (ctx?.budget && ctx.budget > 0) {
      const diff = ctx.budget - total;
      return diff >= 0
        ? `Total trip spend is ${fmt(total)} out of a ${fmt(ctx.budget)} budget (${fmt(diff)} remaining).`
        : `Total trip spend is ${fmt(total)}, which is ${fmt(Math.abs(diff))} over the ${fmt(ctx.budget)} budget.`;
    }
    return `Total trip spend so far is ${fmt(total)}.`;
  }

  if (/(stop|route|where|itinerary)/i.test(lower) && ctx?.stops && ctx.stops.length > 0) {
    return `Planned route (${ctx.stops.length} stops): ${ctx.stops.join(" → ")}.`;
  }

  return `Hey ${senderName}! Ask me "who owes whom?", "how much did [name] spend?", "what's left in budget?", or log bills like "I spent 500 for lunch while Riya spent 900 on cab".`;
}

function splitExpenseClauses(trimmed: string): string[] {
  // Break compound messages like "I spent 500 while Riya spent 900" or "Aman paid 300 and Riya paid 600"
  const rawParts = trimmed.split(
    /\s*(?:;|\bwhile\b|\bwhereas\b|,(?=\s*(?:i|me|[a-zA-Z]{2,20})\s+(?:paid|spent|bought|booked|pay|spend))|\band\b(?=\s+(?:i|me|[a-zA-Z]{2,20})\s+(?:paid|spent|bought|booked|pay|spend)\b))/i
  );
  return rawParts.map((p) => p.trim()).filter(Boolean);
}

function parseSingleExpenseClause(
  clause: string,
  senderName: string,
  memberNames: string[],
  defaultCurrency: string,
  defaultDate: string
): ParsedChatItem | null {
  let amount = 0;
  let currency = defaultCurrency;

  for (const [regex, code] of CURRENCY_PATTERNS) {
    const m = clause.match(regex);
    if (m) {
      amount = Number(m[1].replace(/,/g, ""));
      if (code === "MATCH") {
        const unit = m[0].match(/(aed|sgd|thb|jpy|aud)/i)?.[1]?.toUpperCase();
        if (unit) currency = unit;
      } else {
        currency = code;
      }
      break;
    }
  }

  if (!amount) {
    const numMatch = clause.match(/\b([\d,]+(?:\.\d{1,2})?)\b/);
    if (numMatch) {
      amount = Number(numMatch[1].replace(/,/g, ""));
    }
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    return null;
  }

  // Detect payer ("Riya paid..." or "I spent...")
  let paidByName = senderName;
  const payerMatch = clause.match(
    /^([a-zA-Z][a-zA-Z\s]{0,25}?)\s+(?:paid|spent|bought|booked|pay|spend)\b/i
  );
  if (payerMatch) {
    const candidate = payerMatch[1].trim();
    if (candidate.toLowerCase() !== "i" && candidate.toLowerCase() !== "me") {
      const matched = memberNames.find(
        (n) => n.toLowerCase() === candidate.toLowerCase()
      );
      if (matched) paidByName = matched;
      else if (candidate.length >= 2) paidByName = candidate;
    }
  }

  // Detect subset split ("split between Aman and Riya" / "split among ...")
  let splitAmongNames: string[] | null = null;
  const splitClause = clause.match(/split\s+(?:between|among|with)\s+(.+)$/i);
  if (splitClause) {
    const clauseLower = splitClause[1].toLowerCase();
    const matched = memberNames.filter((name) =>
      new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(
        clauseLower
      )
    );
    if (matched.length > 0) splitAmongNames = matched;
  }

  // Extract descriptive title cleanly without leaking next-clause words
  let rawTitle = "";
  const forMatch = clause.match(
    /(?:for|on|towards)\s+([a-zA-Z0-9\s,'&-]+?)(?:\s+split\s+(?:between|among|with)|\s+yesterday|\s+today|$)/i
  );
  if (forMatch) {
    rawTitle = forMatch[1].trim();
  }
  if (!rawTitle) {
    rawTitle = clause
      .replace(/@(?:ai|bot|copilot)\b/gi, "")
      .replace(/^(?:i|me|[a-zA-Z]+)\s+(?:paid|spent|bought|booked|pay|spend)\s*/i, "")
      .replace(/(?:₹|\$|€|£)?\s*[\d,]+(?:\.\d{1,2})?\s*(?:inr|rs\.?|rupees?|usd|dollars?|eur|euros?|gbp|pounds?|aed|sgd|thb|jpy|aud)?/gi, "")
      .replace(/split\s+(?:between|among|with)\s+.+$/i, "")
      .replace(/\b(?:yesterday|today|for|on|towards)\b/gi, "")
      .trim();
  }

  const genericTitle = !rawTitle || rawTitle.length < 2;
  let title = genericTitle ? `${paidByName}'s Expense` : rawTitle.slice(0, 120);
  title = title.charAt(0).toUpperCase() + title.slice(1);

  const category = inferCategory(`${title} ${clause}`);

  let expenseDate = defaultDate;
  if (/\byesterday\b/i.test(clause)) {
    const d = new Date(`${defaultDate}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    expenseDate = d.toISOString().slice(0, 10);
  }

  return {
    title,
    amount: Math.round(amount * 100) / 100,
    currency,
    category,
    paidByName,
    splitAmongNames,
    expenseDate,
    genericTitle,
  };
}

export function parseExpenseDeterministically(
  message: string,
  senderName: string,
  memberNames: string[],
  defaultCurrency: string,
  defaultDate: string,
  ctx?: TripChatContextSnapshot
): ParsedChatExpense {
  const trimmed = message.trim();

  if (looksLikeTripQuestion(trimmed) && !looksLikeExpenseMessage(trimmed)) {
    return {
      isExpense: false,
      isQuestion: true,
      title: "",
      amount: 0,
      currency: defaultCurrency,
      category: "other",
      paidByName: senderName,
      splitAmongNames: null,
      expenseDate: defaultDate,
      reply: answerTripQuestion(trimmed, senderName, memberNames, ctx),
    };
  }

  if (looksLikeIncompleteExpense(trimmed)) {
    const mentionedPayer =
      memberNames.find((n) =>
        new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(trimmed)
      ) ?? senderName;
    const hintTitle =
      trimmed.match(/(?:for|on)\s+([a-zA-Z0-9\s,'&-]+)$/i)?.[1]?.trim() || "that";
    return {
      isExpense: false,
      needsClarification: true,
      title: "",
      amount: 0,
      currency: defaultCurrency,
      category: "other",
      paidByName: mentionedPayer,
      splitAmongNames: null,
      expenseDate: defaultDate,
      reply: `Got it! How much did ${mentionedPayer} spend on ${hintTitle}, and should I split it equally with everyone?`,
    };
  }

  if (!looksLikeExpenseMessage(trimmed)) {
    return {
      isExpense: false,
      title: "",
      amount: 0,
      currency: defaultCurrency,
      category: "other",
      paidByName: senderName,
      splitAmongNames: null,
      expenseDate: defaultDate,
      reply: "",
    };
  }

  const clauses = splitExpenseClauses(trimmed);
  const items: ParsedChatItem[] = [];
  for (const c of clauses) {
    const parsed = parseSingleExpenseClause(
      c,
      senderName,
      memberNames,
      defaultCurrency,
      defaultDate
    );
    if (parsed) items.push(parsed);
  }

  if (items.length === 0) {
    return {
      isExpense: false,
      title: "",
      amount: 0,
      currency: defaultCurrency,
      category: "other",
      paidByName: senderName,
      splitAmongNames: null,
      expenseDate: defaultDate,
      reply: "",
    };
  }

  const first = items[0];
  const anyGeneric = items.some((it) => it.genericTitle);

  let reply = "";
  if (items.length === 1) {
    reply = anyGeneric
      ? `Logged ${first.currency} ${first.amount.toLocaleString("en-IN")} paid by ${first.paidByName}! What was this expense for (e.g. food, cab, stay)?`
      : `Logged ${first.currency} ${first.amount.toLocaleString("en-IN")} for "${first.title}" paid by ${first.paidByName}.`;
  } else {
    const summaryParts = items.map(
      (it) =>
        `${it.paidByName}: ${it.currency} ${it.amount.toLocaleString("en-IN")} (${it.title})`
    );
    reply = anyGeneric
      ? `Tracked ${items.length} expenses (${summaryParts.join(" · ")})! Let me know what they were for if you'd like categories updated.`
      : `Logged ${items.length} expenses: ${summaryParts.join(" · ")}.`;
  }

  return {
    isExpense: true,
    title: first.title,
    amount: first.amount,
    currency: first.currency,
    category: first.category,
    paidByName: first.paidByName,
    splitAmongNames: first.splitAmongNames,
    expenseDate: first.expenseDate,
    items,
    needsClarification: anyGeneric,
    reply,
  };
}

function sanitizeSingleItem(
  rawObj: Record<string, unknown>,
  senderName: string,
  defaultCurrency: string,
  defaultDate: string
): ParsedChatItem | null {
  const amount = Number(rawObj.amount);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const cat = String(rawObj.category ?? "other").toLowerCase() as ExpenseCategory;
  const currency =
    typeof rawObj.currency === "string" && /^[A-Z]{3}$/.test(rawObj.currency.toUpperCase())
      ? rawObj.currency.toUpperCase()
      : defaultCurrency;
  const dateStr =
    typeof rawObj.expenseDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(rawObj.expenseDate)
      ? rawObj.expenseDate
      : defaultDate;
  const title =
    typeof rawObj.title === "string" && rawObj.title.trim()
      ? rawObj.title.trim().slice(0, 120)
      : "Shared Expense";
  const paidByName =
    typeof rawObj.paidByName === "string" && rawObj.paidByName.trim()
      ? rawObj.paidByName.trim().slice(0, 60)
      : senderName;
  const splitAmongNames = Array.isArray(rawObj.splitAmongNames)
    ? rawObj.splitAmongNames
        .map((n) => String(n).trim())
        .filter(Boolean)
        .slice(0, 50)
    : null;

  return {
    title,
    amount: Math.round(amount * 100) / 100,
    currency,
    category: VALID_CATEGORIES.has(cat) ? cat : "other",
    paidByName,
    splitAmongNames: splitAmongNames && splitAmongNames.length > 0 ? splitAmongNames : null,
    expenseDate: dateStr,
  };
}

export function sanitizeParsedExpense(
  raw: unknown,
  senderName: string,
  defaultCurrency: string,
  defaultDate: string
): ParsedChatExpense {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;

  const rawItems = Array.isArray(obj.items) ? obj.items : null;
  const sanitizedItems: ParsedChatItem[] = [];
  if (rawItems) {
    for (const entry of rawItems.slice(0, 8)) {
      if (entry && typeof entry === "object") {
        const clean = sanitizeSingleItem(
          entry as Record<string, unknown>,
          senderName,
          defaultCurrency,
          defaultDate
        );
        if (clean) sanitizedItems.push(clean);
      }
    }
  }

  const singleClean = sanitizeSingleItem(obj, senderName, defaultCurrency, defaultDate);
  if (sanitizedItems.length === 0 && singleClean && Boolean(obj.isExpense)) {
    sanitizedItems.push(singleClean);
  }

  const isExpense = sanitizedItems.length > 0 && Boolean(obj.isExpense ?? true);
  const first = sanitizedItems[0];

  return {
    isExpense,
    isQuestion: Boolean(obj.isQuestion),
    needsClarification: Boolean(obj.needsClarification),
    title: first?.title ?? "Shared Expense",
    amount: first?.amount ?? 0,
    currency: first?.currency ?? defaultCurrency,
    category: first?.category ?? "other",
    paidByName: first?.paidByName ?? senderName,
    splitAmongNames: first?.splitAmongNames ?? null,
    expenseDate: first?.expenseDate ?? defaultDate,
    items: isExpense ? sanitizedItems : undefined,
    reply:
      typeof obj.reply === "string" && obj.reply.trim()
        ? obj.reply.trim().slice(0, 320)
        : first
          ? `Logged ${first.currency} ${first.amount} for "${first.title}".`
          : "",
  };
}
