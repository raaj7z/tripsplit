import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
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

function localApiMiddleware(): Plugin {
  return {
    name: "tripsplit-local-api",
    configureServer(server) {
      server.middlewares.use(
        "/api/trip-summary",
        async (req: IncomingMessage, res: ServerResponse) => {
          if (req.method !== "POST") {
            res.statusCode = 405;
            res.end(JSON.stringify({ error: "Method not allowed" }));
            return;
          }
          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(Buffer.from(chunk));
          res.setHeader("Content-Type", "application/json");
          try {
            const body = JSON.parse(
              Buffer.concat(chunks).toString("utf-8")
            ) as SummaryRequestBody;
            const apiKey = process.env.ANTHROPIC_API_KEY;
            if (!apiKey) {
              res.end(
                JSON.stringify({
                  summary: buildDeterministicFallback(body),
                  source: "deterministic-fallback",
                })
              );
              return;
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
            res.end(JSON.stringify({ summary, source: "claude-sonnet-4-6" }));
          } catch {
            res.end(
              JSON.stringify({
                summary:
                  "Trip completed and settled deterministically across all eligible members.",
                source: "fallback",
              })
            );
          }
        }
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), localApiMiddleware()],
  envPrefix: ["VITE_", "NEXT_PUBLIC_"],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
  },
});
