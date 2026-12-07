const CACHE: Record<string, { rate: number; ts: number }> = {};
const TTL = 60 * 60 * 1000; // 1 hour

export const SUPPORTED_CURRENCIES = [
  { code: "INR", symbol: "₹", name: "Indian Rupee" },
  { code: "USD", symbol: "$", name: "US Dollar" },
  { code: "EUR", symbol: "€", name: "Euro" },
  { code: "GBP", symbol: "£", name: "British Pound" },
  { code: "JPY", symbol: "¥", name: "Japanese Yen" },
  { code: "AED", symbol: "AED", name: "UAE Dirham" },
  { code: "SGD", symbol: "S$", name: "Singapore Dollar" },
  { code: "THB", symbol: "฿", name: "Thai Baht" },
  { code: "AUD", symbol: "A$", name: "Australian Dollar" },
] as const;

export async function getRate(from: string, to: string): Promise<number> {
  if (from === to) return 1;
  const key = `${from}_${to}`;
  if (CACHE[key] && Date.now() - CACHE[key].ts < TTL) return CACHE[key].rate;
  const res = await fetch(`https://api.frankfurter.app/latest?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
  if (!res.ok) throw new Error("Rate fetch failed");
  const data = (await res.json()) as { rates: Record<string, number> };
  const rate = data.rates?.[to];
  if (!rate) throw new Error(`Missing rate for ${to}`);
  CACHE[key] = { rate, ts: Date.now() };
  return rate;
}

export async function convertToBase(
  amount: number,
  fromCurrency: string,
  baseCurrency: string
): Promise<{ amountInBase: number; rate: number; fallback: boolean }> {
  if (fromCurrency === baseCurrency) {
    return { amountInBase: Math.round(amount * 100) / 100, rate: 1, fallback: false };
  }
  try {
    const rate = await getRate(fromCurrency, baseCurrency);
    return {
      amountInBase: Math.round(amount * rate * 100) / 100,
      rate,
      fallback: false,
    };
  } catch {
    return { amountInBase: Math.round(amount * 100) / 100, rate: 1, fallback: true };
  }
}

export function formatMoney(amount: number, currency = "INR"): string {
  const num = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(num);
  } catch {
    return `${currency} ${num.toFixed(2)}`;
  }
}
