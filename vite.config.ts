import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tripSummaryHandler from "./api/trip-summary";
import chatExpenseHandler from "./api/chat-expense";
import inviteTokenHandler from "./api/invite-token";
import ghostOpHandler from "./api/ghostop-auth";
import verifyEmailOtpHandler from "./api/verify-email-otp";
import shareMetaHandler from "./api/share-meta";

const MAX_BODY_BYTES = 32 * 1024;

function adaptHandler(
  handler: (
    req: {
      method?: string;
      body?: never;
      headers?: Record<string, string | string[] | undefined>;
      socket?: { remoteAddress?: string };
    },
    res: { status: (code: number) => { json: (data: unknown) => void } }
  ) => Promise<unknown>
) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of req) {
      const buf = Buffer.from(chunk);
      total += buf.length;
      if (total > MAX_BODY_BYTES) {
        res.statusCode = 413;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ error: "Payload too large" }));
        return;
      }
      chunks.push(buf);
    }
    res.setHeader("Content-Type", "application/json");
    let body: Record<string, unknown> = {};
    try {
      const raw = Buffer.concat(chunks).toString("utf-8");
      body = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    } catch {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: "Invalid JSON" }));
      return;
    }
    await handler(
      {
        method: req.method,
        body: body as never,
        headers: req.headers,
        socket: { remoteAddress: req.socket?.remoteAddress },
      },
      {
        status: (code: number) => ({
          json: (data: unknown) => {
            res.statusCode = code;
            res.end(JSON.stringify(data));
          },
        }),
      }
    );
  };
}

function localApiMiddleware(): Plugin {
  const register = (server: {
    middlewares: {
      use: (
        route: string,
        fn: (req: IncomingMessage, res: ServerResponse) => Promise<unknown>
      ) => void;
    };
  }) => {
    server.middlewares.use("/api/trip-summary", adaptHandler(tripSummaryHandler));
    server.middlewares.use("/api/chat-expense", adaptHandler(chatExpenseHandler));
    server.middlewares.use("/api/invite-token", adaptHandler(inviteTokenHandler));
    server.middlewares.use("/api/ghostop-auth", adaptHandler(ghostOpHandler));
    server.middlewares.use("/api/verify-email-otp", adaptHandler(verifyEmailOtpHandler));
    server.middlewares.use("/api/share-meta", async (req, res) => {
      const headersOut: Record<string, string> = {};
      await shareMetaHandler(
        { url: req.url, headers: req.headers },
        {
          setHeader: (name: string, value: string) => {
            headersOut[name] = value;
            res.setHeader(name, value);
          },
          status: (code: number) => ({
            send: (body: string | Buffer) => {
              res.statusCode = code;
              if (!headersOut["Content-Type"]) {
                res.setHeader("Content-Type", "text/html; charset=utf-8");
              }
              res.end(body);
            },
            json: (data: unknown) => {
              res.statusCode = code;
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify(data));
            },
          }),
        }
      );
    });
  };
  return {
    name: "tripsplit-local-api",
    configureServer: register,
    configurePreviewServer: register,
  };
}

export default defineConfig(({ mode }) => {
  const loaded = loadEnv(mode, process.cwd(), "");
  for (const [k, v] of Object.entries(loaded)) {
    if (!(k in process.env)) process.env[k] = v;
  }
  return {
    plugins: [react(), localApiMiddleware()],
    envPrefix: ["VITE_", "NEXT_PUBLIC_"],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "."),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            "react-vendor": ["react", "react-dom", "react-router-dom"],
            "charts-vendor": ["recharts"],
            "supabase-vendor": ["@supabase/supabase-js", "@tanstack/react-query"],
          },
        },
      },
    },
    server: {
      host: "0.0.0.0",
      port: 3000,
    },
  };
});
