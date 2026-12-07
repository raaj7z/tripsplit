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
      send?: (body: string) => void;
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
  const wantImage = getQueryParam(req, "image", "", 4) === "1";

  const title = `Join ${adminName}'s trip to ${tripName}!`;
  const description = `${origin} → ${destination} · ${startDate} to ${endDate} · Plan stops together, split bills fairly, and settle in minimal transfers.`;

  const hostHeader = req.headers?.host;
  const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader || "tripsplit.app";
  const proto = host.startsWith("localhost") ? "http" : "https";
  const qs = new URLSearchParams({
    image: "1",
    t: tripName,
    a: adminName,
    o: origin,
    d: destination,
    s: startDate,
    e: endDate,
  }).toString();
  const imageUrl = `${proto}://${host}/api/share-meta?${qs}`;

  if (wantImage) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0F172A"/>
      <stop offset="55%" stop-color="#0369A1"/>
      <stop offset="100%" stop-color="#0EA5E9"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="64" y="64" width="1072" height="502" rx="32" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.22)" stroke-width="2"/>
  <rect x="108" y="108" width="64" height="64" rx="16" fill="#0EA5E9"/>
  <text x="140" y="151" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="28" font-weight="900" fill="#FFFFFF">TS</text>
  <text x="192" y="150" font-family="Inter,Arial,sans-serif" font-size="30" font-weight="800" fill="#E0F2FE">TripSplit Invite</text>
  <text x="108" y="255" font-family="Inter,Arial,sans-serif" font-size="48" font-weight="900" fill="#FFFFFF">${escapeHtml(title.slice(0, 44))}</text>
  <text x="108" y="330" font-family="Inter,Arial,sans-serif" font-size="32" font-weight="700" fill="#7DD3FC">${escapeHtml(origin)} → ${escapeHtml(destination)}</text>
  <text x="108" y="390" font-family="Inter,Arial,sans-serif" font-size="24" font-weight="500" fill="#CBD5E1">${escapeHtml(startDate)} to ${escapeHtml(endDate)} · Encrypted 2-Factor Access</text>
  <rect x="108" y="445" width="320" height="64" rx="16" fill="#F97316"/>
  <text x="268" y="486" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="24" font-weight="800" fill="#FFFFFF">Join Trip &amp; Unlock Crew</text>
</svg>`;
    res.setHeader?.("Content-Type", "image/svg+xml; charset=utf-8");
    const statusRes = res.status(200);
    if (statusRes.send) statusRes.send(svg);
    else statusRes.json({ svg });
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
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:image" content="${escapeHtml(imageUrl)}" />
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
  const statusRes = res.status(200);
  if (statusRes.send) statusRes.send(html);
  else statusRes.json({ title, description, imageUrl });
}
