import Anthropic from "@anthropic-ai/sdk";
import {
  looksLikeExpenseMessage,
  parseExpenseDeterministically,
  sanitizeParsedExpense,
} from "../lib/chat-expense-parser";

interface ChatExpenseReq {
  message?: string;
  senderName?: string;
  members?: string[];
  baseCurrency?: string;
  defaultDate?: string;
}

export default async function handler(
  req: { method?: string; body?: ChatExpenseReq },
  res: { status: (code: number) => { json: (data: unknown) => void } }
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const body = req.body ?? {};
  const message = String(body.message ?? "").slice(0, 1000).trim();
  const senderName = String(body.senderName ?? "Traveler").slice(0, 60).trim() || "Traveler";
  const members = Array.isArray(body.members)
    ? body.members.map((m) => String(m).slice(0, 60)).slice(0, 50)
    : [senderName];
  const baseCurrency = String(body.baseCurrency ?? "INR").slice(0, 5).toUpperCase();
  const defaultDate =
    typeof body.defaultDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.defaultDate)
      ? body.defaultDate
      : new Date().toISOString().slice(0, 10);

  if (!message) {
    return res.status(400).json({ error: "Message is required" });
  }

  const deterministic = parseExpenseDeterministically(
    message,
    senderName,
    members,
    baseCurrency,
    defaultDate
  );

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey || !looksLikeExpenseMessage(message)) {
    return res.status(200).json({
      ...deterministic,
      source: "deterministic-nlp",
    });
  }

  try {
    const client = new Anthropic({ apiKey });
    const response = await client.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 260,
      messages: [
        {
          role: "user",
          content: `Extract expense intent from the chat message inside <msg>. Return ONLY valid JSON with keys: isExpense (boolean), title (string), amount (number), currency (3-letter ISO code, default ${baseCurrency}), category (stay|food|transport|activities|shopping|other), paidByName (string, "${senderName}" if first-person "I"), splitAmongNames (array of strings or null if split among all eligible), expenseDate (YYYY-MM-DD, default ${defaultDate}), reply (1 short sentence).

Trip members: ${JSON.stringify(members)}
Sender: ${senderName}
<msg>${message}</msg>`,
        },
      ],
    });

    const textBlock = response.content.find((b) => b.type === "text");
    const rawText = textBlock && "text" in textBlock ? textBlock.text : "";
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return res.status(200).json({ ...deterministic, source: "deterministic-fallback" });
    }
    const parsed = sanitizeParsedExpense(
      JSON.parse(jsonMatch[0]),
      senderName,
      baseCurrency,
      defaultDate
    );
    return res.status(200).json({ ...parsed, source: "claude-sonnet-4-6" });
  } catch {
    return res.status(200).json({ ...deterministic, source: "deterministic-fallback" });
  }
}
