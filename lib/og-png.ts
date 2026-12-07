import zlib from "node:zlib";

// Compact 5x7 pixel font for crisp zero-dependency PNG Open Graph cards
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

function drawText(
  rgba: Uint8Array,
  width: number,
  height: number,
  rawText: string,
  startX: number,
  startY: number,
  scale: number,
  color: [number, number, number, number]
) {
  const upper = rawText.replace(/→/g, "->").toUpperCase();
  let cx = startX;
  for (const ch of upper) {
    const glyph = FONT_5X7[ch] ?? FONT_5X7[" "];
    for (let r = 0; r < 7; r += 1) {
      const row = glyph[r];
      for (let c = 0; c < 5; c += 1) {
        if (row[c] !== "1") continue;
        for (let sy = 0; sy < scale; sy += 1) {
          for (let sx = 0; sx < scale; sx += 1) {
            const px = cx + c * scale + sx;
            const py = startY + r * scale + sy;
            if (px < 0 || py < 0 || px >= width || py >= height) continue;
            const idx = (py * width + px) * 4;
            rgba[idx] = color[0];
            rgba[idx + 1] = color[1];
            rgba[idx + 2] = color[2];
            rgba[idx + 3] = color[3];
          }
        }
      }
    }
    cx += 6 * scale;
  }
}

function fillRect(
  rgba: Uint8Array,
  width: number,
  height: number,
  x: number,
  y: number,
  w: number,
  h: number,
  color: [number, number, number]
) {
  const xEnd = Math.min(width, x + w);
  const yEnd = Math.min(height, y + h);
  for (let py = Math.max(0, y); py < yEnd; py += 1) {
    for (let px = Math.max(0, x); px < xEnd; px += 1) {
      const idx = (py * width + px) * 4;
      rgba[idx] = color[0];
      rgba[idx + 1] = color[1];
      rgba[idx + 2] = color[2];
      rgba[idx + 3] = 255;
    }
  }
}

/**
 * Generates a crisp 600x315 PNG Open Graph preview image for WhatsApp, Slack, and Discord.
 */
export function renderShareOgPng(params: {
  tripName: string;
  adminName: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
}): Buffer {
  const width = 600;
  const height = 315;
  const rgba = new Uint8Array(width * height * 4);

  // Diagonal slate-to-sky gradient background
  for (let y = 0; y < height; y += 1) {
    const ty = y / height;
    for (let x = 0; x < width; x += 1) {
      const tx = x / width;
      const t = (tx + ty) * 0.5;
      const r = Math.round(15 + (14 - 15) * t);
      const g = Math.round(23 + (165 - 23) * t);
      const b = Math.round(42 + (233 - 42) * t);
      const idx = (y * width + x) * 4;
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = 255;
    }
  }

  // Subtle card panel border & fill
  fillRect(rgba, width, height, 28, 26, 544, 263, [15, 36, 62]);
  fillRect(rgba, width, height, 32, 30, 536, 255, [19, 46, 79]);

  // Brand square TS + label
  fillRect(rgba, width, height, 52, 48, 34, 34, [14, 165, 233]);
  drawText(rgba, width, height, "TS", 57, 58, 2, [255, 255, 255, 255]);
  drawText(rgba, width, height, "TRIPSPLIT INVITE", 98, 58, 2, [186, 230, 253, 255]);

  // Headline & trip details
  const titleLine = `JOIN ${params.adminName.slice(0, 14)}'S TRIP`;
  const tripLine = params.tripName.slice(0, 24);
  const routeLine = `${params.origin.slice(0, 14)} -> ${params.destination.slice(0, 14)}`;
  const dateLine = `${params.startDate} TO ${params.endDate}`;

  drawText(rgba, width, height, titleLine, 52, 102, 2, [125, 211, 252, 255]);
  drawText(rgba, width, height, tripLine, 52, 128, 3, [255, 255, 255, 255]);
  drawText(rgba, width, height, routeLine, 52, 168, 2, [224, 242, 254, 255]);
  drawText(rgba, width, height, dateLine, 52, 194, 2, [148, 163, 184, 255]);

  // Accent CTA pill
  fillRect(rgba, width, height, 52, 228, 236, 36, [249, 115, 22]);
  drawText(rgba, width, height, "PREVIEW & JOIN TRIP", 66, 239, 2, [255, 255, 255, 255]);

  // Encode raw RGBA scanlines with filter byte 0 per row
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
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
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
