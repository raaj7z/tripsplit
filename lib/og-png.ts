import zlib from "node:zlib";

// Crisp 5x7 pixel font supporting full ASCII + punctuation
const FONT_5X7: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01111", "10000", "10000", "10011", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "11110", "10001", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  ">": ["00000", "01000", "00100", "00010", "00100", "01000", "00000"],
  ":": ["00000", "00100", "00100", "00000", "00100", "00100", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "00100", "00100", "01000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tbl[n] = c >>> 0;
  }
  return tbl;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  const crcVal = crc32(Buffer.concat([typeBuf, data]));
  crcBuf.writeUInt32BE(crcVal, 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function blendPixel(
  rgba: Uint8Array,
  width: number,
  height: number,
  px: number,
  py: number,
  r: number,
  g: number,
  b: number,
  alpha: number
) {
  if (px < 0 || py < 0 || px >= width || py >= height || alpha <= 0) return;
  const idx = (py * width + px) * 4;
  const a = Math.min(1, Math.max(0, alpha));
  rgba[idx] = Math.round(rgba[idx] * (1 - a) + r * a);
  rgba[idx + 1] = Math.round(rgba[idx + 1] * (1 - a) + g * a);
  rgba[idx + 2] = Math.round(rgba[idx + 2] * (1 - a) + b * a);
  rgba[idx + 3] = 255;
}

function fillRoundedRect(
  rgba: Uint8Array,
  width: number,
  height: number,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  color: [number, number, number],
  alpha = 1
) {
  const xEnd = Math.min(width, Math.ceil(x + w));
  const yEnd = Math.min(height, Math.ceil(y + h));
  const rad = Math.min(radius, w / 2, h / 2);

  for (let py = Math.max(0, Math.floor(y)); py < yEnd; py += 1) {
    for (let px = Math.max(0, Math.floor(x)); px < xEnd; px += 1) {
      let dx = 0;
      let dy = 0;
      if (px < x + rad) dx = x + rad - px;
      else if (px > x + w - rad - 1) dx = px - (x + w - rad - 1);
      if (py < y + rad) dy = y + rad - py;
      else if (py > y + h - rad - 1) dy = py - (y + h - rad - 1);

      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist <= rad + 0.65) {
        const edgeAlpha = dist <= rad - 0.35 ? 1 : Math.max(0, rad + 0.65 - dist);
        blendPixel(rgba, width, height, px, py, color[0], color[1], color[2], alpha * edgeAlpha);
      }
    }
  }
}

function drawCircle(
  rgba: Uint8Array,
  width: number,
  height: number,
  cx: number,
  cy: number,
  r: number,
  color: [number, number, number],
  alpha = 1
) {
  const x0 = Math.max(0, Math.floor(cx - r - 1));
  const x1 = Math.min(width, Math.ceil(cx + r + 1));
  const y0 = Math.max(0, Math.floor(cy - r - 1));
  const y1 = Math.min(height, Math.ceil(cy + r + 1));
  for (let py = y0; py < y1; py += 1) {
    for (let px = x0; px < x1; px += 1) {
      const dist = Math.hypot(px - cx, py - cy);
      if (dist <= r + 0.8) {
        const edge = dist <= r - 0.5 ? 1 : Math.max(0, r + 0.8 - dist);
        blendPixel(rgba, width, height, px, py, color[0], color[1], color[2], alpha * edge);
      }
    }
  }
}

function drawSmoothText(
  rgba: Uint8Array,
  width: number,
  height: number,
  rawText: string,
  startX: number,
  startY: number,
  scale: number,
  color: [number, number, number],
  letterSpacing = 1
) {
  const upper = rawText.replace(/→/g, "->").replace(/–/g, "-").toUpperCase();
  let cx = startX;
  for (const ch of upper) {
    const glyph = FONT_5X7[ch] ?? FONT_5X7[" "];
    // Soft shadow + smooth rounded dot matrix strokes
    for (let r = 0; r < 7; r += 1) {
      const row = glyph[r];
      for (let c = 0; c < 5; c += 1) {
        if (row[c] !== "1") continue;
        const bx = cx + c * scale;
        const by = startY + r * scale;
        fillRoundedRect(
          rgba,
          width,
          height,
          bx,
          by,
          scale,
          scale,
          Math.max(0.6, scale * 0.28),
          color,
          1
        );
      }
    }
    cx += (5 + letterSpacing) * scale;
  }
}

/**
 * Generates a decorated 800x420 PNG travel invite boarding-pass card
 * with anti-aliased geometry and optional 4-5 letter invite code badge.
 */
export function renderShareOgPng(params: {
  tripName: string;
  adminName: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  inviteCode?: string;
}): Buffer {
  const width = 800;
  const height = 420;
  const rgba = new Uint8Array(width * height * 4);

  // Rich ocean-indigo gradient background
  for (let y = 0; y < height; y += 1) {
    const ty = y / height;
    for (let x = 0; x < width; x += 1) {
      const tx = x / width;
      const t = tx * 0.65 + ty * 0.35;
      const r = Math.round(11 + (14 - 11) * t);
      const g = Math.round(25 + (145 - 25) * t);
      const b = Math.round(54 + (216 - 54) * t);
      const idx = (y * width + x) * 4;
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = 255;
    }
  }

  // Warm sunset aura circle in top-right
  drawCircle(rgba, width, height, 720, 70, 145, [249, 115, 22], 0.22);
  drawCircle(rgba, width, height, 110, 380, 120, [56, 189, 248], 0.16);

  // Outer boarding-pass frame + subtle border glow
  fillRoundedRect(rgba, width, height, 34, 30, 732, 360, 26, [255, 255, 255], 0.16);
  fillRoundedRect(rgba, width, height, 36, 32, 728, 356, 24, [15, 29, 52], 0.94);

  // Top brand badge & tag
  fillRoundedRect(rgba, width, height, 62, 56, 46, 46, 12, [14, 165, 233], 1);
  drawSmoothText(rgba, width, height, "TS", 69, 68, 3, [255, 255, 255], 1);
  drawSmoothText(rgba, width, height, "TRIPSPLIT CREW INVITE", 124, 62, 2.2, [125, 211, 252], 1.2);
  drawSmoothText(
    rgba,
    width,
    height,
    `HOSTED BY ${params.adminName.slice(0, 18)}`,
    124,
    84,
    2,
    [203, 213, 225],
    1
  );

  // Hero trip title
  drawSmoothText(
    rgba,
    width,
    height,
    params.tripName.slice(0, 26),
    62,
    132,
    4,
    [255, 255, 255],
    1.1
  );

  // Decorated route panel with orange & sky waypoints + dashed connector
  fillRoundedRect(rgba, width, height, 62, 188, 676, 86, 16, [30, 58, 95], 0.85);
  drawCircle(rgba, width, height, 86, 222, 7, [249, 115, 22], 1);
  for (let dx = 104; dx <= 670; dx += 18) {
    fillRoundedRect(rgba, width, height, dx, 221, 9, 2, 1, [125, 211, 252], 0.45);
  }
  drawCircle(rgba, width, height, 712, 222, 7, [34, 197, 94], 1);

  drawSmoothText(
    rgba,
    width,
    height,
    `${params.origin.slice(0, 14)} -> ${params.destination.slice(0, 14)}`,
    108,
    208,
    2.6,
    [240, 249, 255],
    1
  );
  drawSmoothText(
    rgba,
    width,
    height,
    `${params.startDate} TO ${params.endDate}`,
    108,
    244,
    2,
    [148, 163, 184],
    1
  );

  // Bottom bar: CTA pill + optional 5-letter crew code pill
  fillRoundedRect(rgba, width, height, 62, 304, 290, 52, 14, [249, 115, 22], 1);
  drawSmoothText(rgba, width, height, "PREVIEW & JOIN TRIP", 84, 321, 2.3, [255, 255, 255], 1);

  const cleanCode = (params.inviteCode || "").replace(/[^a-zA-Z0-9-]/g, "").toUpperCase().slice(0, 8);
  if (cleanCode.length >= 4) {
    fillRoundedRect(rgba, width, height, 376, 304, 362, 52, 14, [14, 165, 233], 0.25);
    fillRoundedRect(rgba, width, height, 378, 306, 358, 48, 12, [12, 74, 110], 0.9);
    drawSmoothText(
      rgba,
      width,
      height,
      `TRIP CODE: ${cleanCode}`,
      404,
      321,
      2.3,
      [253, 224, 71],
      1.3
    );
  } else {
    drawSmoothText(
      rgba,
      width,
      height,
      "PLAN STOPS · SPLIT FAIRLY",
      382,
      321,
      2.2,
      [186, 230, 253],
      1
    );
  }

  // Encode RGBA scanlines
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), rowStart + 1);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([
    sig,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", idat),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}
