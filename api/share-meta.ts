import { renderShareOgPng } from "../lib/og-png";

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getQueryParam(
  req: { url?: string; query?: Record<string, string | string[] | undefined> },
  key: string,
  fallback: string,
  maxLen = 80
): string {
  const direct = req.query?.[key];
  let val = Array.isArray(direct) ? direct[0] : direct;
  if (!val && req.url) {
    try {
      const parsed = new URL(req.url, "https://tripsplit.app");
      val = parsed.searchParams.get(key) ?? undefined;
    } catch {
      // ignore malformed URL
    }
  }
  const clean = String(val ?? "").replace(/[\r\n\t]+/g, " ").trim().slice(0, maxLen);
  return clean || fallback;
}

export default async function handler(
  req: {
    url?: string;
    headers?: Record<string, string | string[] | undefined>;
    query?: Record<string, string | string[] | undefined>;
  },
  res: {
    status: (code: number) => {
      send?: (body: string | Buffer) => void;
      json: (data: unknown) => void;
    };
    setHeader?: (name: string, value: string) => void;
  }
) {
  const tripName = getQueryParam(req, "t", "Group Trip", 80);
  const adminName = getQueryParam(req, "a", "a Trip Organizer", 50);
  const origin = getQueryParam(req, "o", "Origin", 40);
  const destination = getQueryParam(req, "d", "Destination", 40);
  const startDate = getQueryParam(req, "s", "Upcoming", 20);
  const endDate = getQueryParam(req, "e", "Flexible", 20);
  const inviteCode = getQueryParam(req, "c", "", 10)
    .replace(/[^a-zA-Z0-9-]/g, "")
    .toUpperCase();
  const wantImage = getQueryParam(req, "image", "", 4) === "1";

  const codeTag = inviteCode ? ` · Trip Code: ${inviteCode}` : "";
  const title = `Join ${adminName}'s trip: ${tripName}!`;
  const description = `${origin} -> ${destination} | ${startDate} to ${endDate}${codeTag} | Plan routes, split bills fairly & settle up on TripSplit.`;

  const hostHeader = req.headers?.host;
  const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader || "tripsplit.app";
  const proto = host.startsWith("localhost") ? "http" : "https";
  const pagePath = req.url?.startsWith("/") ? req.url : "/";
  const pageUrl = `${proto}://${host}${pagePath}`;
  const qs = new URLSearchParams({
    image: "1",
    t: tripName,
    a: adminName,
    o: origin,
    d: destination,
    s: startDate,
    e: endDate,
    ...(inviteCode ? { c: inviteCode } : {}),
  }).toString();
  const imageUrl = `${proto}://${host}/api/share-meta?${qs}`;

  if (wantImage) {
    const pngBuffer = renderShareOgPng({
      tripName,
      adminName,
      origin,
      destination,
      startDate,
      endDate,
      inviteCode,
    });
    res.setHeader?.("Content-Type", "image/png");
    res.setHeader?.("Cache-Control", "public, max-age=300");
    const statusRes = res.status(200);
    if (statusRes.send) statusRes.send(pngBuffer);
    else statusRes.json({ ok: true, bytes: pngBuffer.length });
    return;
  }

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="TripSplit" />
    <meta property="og:url" content="${escapeHtml(pageUrl)}" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:image" content="${escapeHtml(imageUrl)}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="800" />
    <meta property="og:image:height" content="420" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${escapeHtml(imageUrl)}" />
  </head>
  <body>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(description)}</p>
  </body>
</html>`;

  res.setHeader?.("Content-Type", "text/html; charset=utf-8");
  res.setHeader?.("Cache-Control", "public, max-age=120");
  const statusRes = res.status(200);
  if (statusRes.send) statusRes.send(html);
  else statusRes.json({ title, description, imageUrl });
}
