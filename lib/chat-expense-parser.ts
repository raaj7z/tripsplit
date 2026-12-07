import type { ExpenseCategory } from "../types/index.ts";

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
  if (/(dinner|lunch|breakfast|brunch|food|meal|thali|coffee|tea|snack|drink|restaurant|cafe|pizza)/.test(lower)) {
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
  const hasMoneyVerb =
    /(paid|pay|spent|spend|bought|booked|cost|billed|split|log|add\s+expense|@ai)/.test(lower);
  const hasNumber = /\d/.test(text);
  return hasMoneyVerb && hasNumber;
}

export function parseExpenseDeterministically(
  message: string,
  senderName: string,
  memberNames: string[],
  defaultCurrency: string,
  defaultDate: string
): ParsedChatExpense {
  const trimmed = message.trim();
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

  let amount = 0;
  let currency = defaultCurrency;

  for (const [regex, code] of CURRENCY_PATTERNS) {
    const m = trimmed.match(regex);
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
    const numMatch = trimmed.match(/\b([\d,]+(?:\.\d{1,2})?)\b/);
    if (numMatch) {
      amount = Number(numMatch[1].replace(/,/g, ""));
    }
  }

  if (!Number.isFinite(amount) || amount <= 0) {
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

  // Detect payer ("Riya paid..." or "I paid...")
  let paidByName = senderName;
  const payerMatch = trimmed.match(/^([a-zA-Z][a-zA-Z\s]{1,25}?)\s+(?:paid|spent|bought|booked)\b/i);
  if (payerMatch) {
    const candidate = payerMatch[1].trim();
    if (candidate.toLowerCase() !== "i" && candidate.toLowerCase() !== "me") {
      const matched = memberNames.find(
        (n) => n.toLowerCase() === candidate.toLowerCase()
      );
      if (matched) paidByName = matched;
    }
  }

  // Detect subset split ("split between Aman and Riya" / "split among ...")
  let splitAmongNames: string[] | null = null;
  const splitClause = trimmed.match(/split\s+(?:between|among|with)\s+(.+)$/i);
  if (splitClause) {
    const clauseLower = splitClause[1].toLowerCase();
    const matched = memberNames.filter((name) =>
      new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(
        clauseLower
      )
    );
    if (matched.length > 0) splitAmongNames = matched;
  }

  // Extract descriptive title
  let title = "";
  const forMatch = trimmed.match(
    /(?:for|on|towards)\s+([a-zA-Z0-9\s,'&-]+?)(?:\s+split\s+(?:between|among|with)|\s+yesterday|\s+today|$)/i
  );
  if (forMatch) {
    title = forMatch[1].trim();
  }
  if (!title) {
    title = trimmed
      .replace(/@ai/gi, "")
      .replace(/^(?:i|[a-zA-Z]+)\s+(?:paid|spent|bought|booked)\s*/i, "")
      .replace(/(?:₹|\$|€|£)?\s*[\d,]+(?:\.\d{1,2})?\s*(?:inr|rs\.?|usd|eur|gbp|aed|sgd|thb|jpy|aud)?/gi, "")
      .replace(/split\s+(?:between|among|with)\s+.+$/i, "")
      .trim();
  }
  title = (title || "Group Expense").slice(0, 120);
  title = title.charAt(0).toUpperCase() + title.slice(1);

  const category = inferCategory(`${title} ${trimmed}`);

  // Date hint ("yesterday")
  let expenseDate = defaultDate;
  if (/\byesterday\b/i.test(trimmed)) {
    const d = new Date(`${defaultDate}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    expenseDate = d.toISOString().slice(0, 10);
  }

  return {
    isExpense: true,
    title,
    amount: Math.round(amount * 100) / 100,
    currency,
    category,
    paidByName,
    splitAmongNames,
    expenseDate,
    reply: `Logged ${currency} ${amount.toLocaleString("en-IN")} for "${title}" paid by ${paidByName}.`,
  };
}

export function sanitizeParsedExpense(
  raw: unknown,
  senderName: string,
  defaultCurrency: string,
  defaultDate: string
): ParsedChatExpense {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const amount = Number(obj.amount);
  const isExpense = Boolean(obj.isExpense) && Number.isFinite(amount) && amount > 0;
  const cat = String(obj.category ?? "other").toLowerCase() as ExpenseCategory;
  const currency =
    typeof obj.currency === "string" && /^[A-Z]{3}$/.test(obj.currency.toUpperCase())
      ? obj.currency.toUpperCase()
      : defaultCurrency;
  const dateStr =
    typeof obj.expenseDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(obj.expenseDate)
      ? obj.expenseDate
      : defaultDate;

  const title =
    typeof obj.title === "string" && obj.title.trim()
      ? obj.title.trim().slice(0, 120)
      : "Group Expense";

  const paidByName =
    typeof obj.paidByName === "string" && obj.paidByName.trim()
      ? obj.paidByName.trim().slice(0, 60)
      : senderName;

  const splitAmongNames = Array.isArray(obj.splitAmongNames)
    ? obj.splitAmongNames
        .map((n) => String(n).trim())
        .filter(Boolean)
        .slice(0, 50)
    : null;

  return {
    isExpense,
    title,
    amount: isExpense ? Math.round(amount * 100) / 100 : 0,
    currency,
    category: VALID_CATEGORIES.has(cat) ? cat : "other",
    paidByName,
    splitAmongNames: splitAmongNames && splitAmongNames.length > 0 ? splitAmongNames : null,
    expenseDate: dateStr,
    reply:
      typeof obj.reply === "string" && obj.reply.trim()
        ? obj.reply.trim().slice(0, 280)
        : `Logged ${currency} ${amount} for "${title}".`,
  };
}
