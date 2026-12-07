import Anthropic from "@anthropic-ai/sdk";

interface SummaryRequestBody {
  tripName: string;
  origin: string;
  destination: string;
  days: number;
  memberCount: number;
  currency: string;
  totalSpend: number;
  categoryTotals: { category: string; amount: number; pct: number }[];
  topPayer: { name: string; amount: number } | null;
  lowestConsumer: { name: string; amount: number } | null;
  transactionCount: number;
}

function buildDeterministicFallback(body: SummaryRequestBody): string {
  const topCats = [...(body.categoryTotals ?? [])]
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 2);
  const topCatText =
    topCats.length >= 2
      ? `${topCats[0].category} and ${topCats[1].category} accounted for ${Math.round(topCats[0].pct + topCats[1].pct)}% of spend`
      : topCats[0]
        ? `${topCats[0].category} led spending at ${Math.round(topCats[0].pct)}%`
        : "Expenses were evenly distributed";

  const payerPart = body.topPayer
    ? `${body.topPayer.name} was the top payer (${body.currency} ${body.topPayer.amount.toLocaleString("en-IN")})`
    : "Group payments were balanced";

  const consumerPart = body.lowestConsumer
    ? `, while ${body.lowestConsumer.name} consumed the least (${body.currency} ${body.lowestConsumer.amount.toLocaleString("en-IN")})`
    : "";

  return `${body.days}-day ${body.tripName} (${body.origin} → ${body.destination}) across ${body.memberCount} travelers totaled ${body.currency} ${body.totalSpend.toLocaleString("en-IN")}. ${topCatText}. ${payerPart}${consumerPart}, settling cleanly in ${body.transactionCount} transaction(s).`;
}

export default async function handler(
  req: { method?: string; body?: SummaryRequestBody },
  res: { status: (code: number) => { json: (data: unknown) => void } }
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const body = (req.body ?? {}) as SummaryRequestBody;
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return res.status(200).json({
        summary: buildDeterministicFallback(body),
        source: "deterministic-fallback",
      });
    }
    const client = new Anthropic({ apiKey });
    const message = await client.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 220,
      messages: [
        {
          role: "user",
          content: `Write an engaging, factual 3-sentence post-trip expense wrap-up based ONLY on this JSON data. Do not invent numbers or recalculate math.\n\n${JSON.stringify(body)}`,
        },
      ],
    });
    const textBlock = message.content.find((b) => b.type === "text");
    const summary =
      textBlock && "text" in textBlock
        ? textBlock.text.trim()
        : buildDeterministicFallback(body);
    return res.status(200).json({ summary, source: "claude-sonnet-4-6" });
  } catch {
    return res.status(200).json({
      summary:
        "Trip completed and settled deterministically across all eligible members.",
      source: "fallback",
    });
  }
}
