import Anthropic from "@anthropic-ai/sdk";
import { getRuntimeAiConfig } from "./prompt-guard.ts";

export async function generateLlmText(
  systemInstruction: string,
  untrustedUserPrompt: string,
  maxTokens = 260
): Promise<{ text: string; source: string } | null> {
  const cfg = getRuntimeAiConfig();
  if (!cfg.aiChatEnabled || cfg.provider === "deterministic" || !cfg.apiKey) {
    return null;
  }

  try {
    if (cfg.provider === "anthropic") {
      const client = new Anthropic({ apiKey: cfg.apiKey });
      const msg = await client.messages.create({
        model: cfg.model || "claude-sonnet-4-6",
        max_tokens: maxTokens,
        system: systemInstruction,
        messages: [{ role: "user", content: untrustedUserPrompt }],
      });
      const block = msg.content.find((b) => b.type === "text");
      if (block && "text" in block) {
        return { text: block.text.trim(), source: `anthropic:${cfg.model}` };
      }
      return null;
    }

    if (cfg.provider === "gemini") {
      const model = cfg.model || "gemini-2.5-flash";
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: "user", parts: [{ text: untrustedUserPrompt }] }],
          generationConfig: { maxOutputTokens: maxTokens, temperature: 0.2 },
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      return text ? { text, source: `gemini:${model}` } : null;
    }

    if (cfg.provider === "groq" || cfg.provider === "openrouter") {
      const endpoint =
        cfg.provider === "groq"
          ? "https://api.groq.com/openai/v1/chat/completions"
          : "https://openrouter.ai/api/v1/chat/completions";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          model: cfg.model,
          max_tokens: maxTokens,
          temperature: 0.2,
          messages: [
            { role: "system", content: systemInstruction },
            { role: "user", content: untrustedUserPrompt },
          ],
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const text = data.choices?.[0]?.message?.content?.trim();
      return text ? { text, source: `${cfg.provider}:${cfg.model}` } : null;
    }

    return null;
  } catch {
    return null;
  }
}
