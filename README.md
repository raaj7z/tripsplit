# TripSplit

**Collaborative Group Trip Planner with Multi-Stop Routes & Smart Expense Settlement**

Built as a solo entry for **GDG IIT Patna × Hack2Skill**. TripSplit unifies multi-stop route planning, temporal group expense splitting (late joiners & early leavers), real-time presence, offline queueing, and minimum-transaction debt settlement in a single mobile-first web app.

---

## Core Features

- **Multi-User Collaboration**: Shareable `/join/[code]` invite links, `admin` and `member` roles, live Supabase Presence avatars, and Broadcast activity feed.
- **Multi-Stop Itinerary & Map**: Ordered `Origin → Stops → Destination` timeline with insert-between-stops, reordering, per-leg travel modes (`car`, `bus`, `train`, `flight`, `bike`, `walk`), Nominatim place autocomplete, and dynamic Leaflet.js route map with color-coded polylines.
- **Temporal Expense Splitting**: Automatic late-joiner (`joined_at`) and early-leaver (`left_at`) eligibility filtering with optional per-member admin override, equal rounding-safe splits (`computeEqualSplits`), exact custom splits (`validateExactSplits`), fixed upfront costs, and receipt image uploads.
- **Live Net Balances**: Instant recalculation after every expense mutation with TanStack Query + Supabase Realtime CDC.
- **End-of-Trip Analytics & Settlement**:
  - Total trip spend, per-person average, duration, and transfer count
  - Recharts Category Donut chart & Day-wise Spending Bar chart
  - Paid vs Consumed vs Net breakdown table
  - Minimum-transaction debt simplification plan (`minimizeTransactions`)

## Extra Capabilities Implemented

- **Leaflet Route Map + Nominatim Geocoding** (zero API keys)
- **Supabase Presence Avatars & Broadcast Activity Feed**
- **Offline Expense Queue (IndexedDB)** with automatic flush on reconnect & `<OfflineBanner>`
- **Page Visibility Auto-Refresh** + **Vibration API** feedback on submit/copy
- **Multi-Currency Expense Entry** via live **Frankfurter API** ECB rates (`convertToBase`)
- **AI Trip Wrap-Up** (`/api/trip-summary` using `claude-sonnet-4-6`, with deterministic fallback if no API key is configured)
- **Web Share API** + **One-Tap Clipboard Copy** for invite links and settlement transactions
- **CSV Export** (`lib/export.ts`) & **Print Stylesheet** (`@media print`)
- **Budget Progress Tracker** & **Shareable Read-Only Trip View** (`/trips/[tripId]/view`)
- **PWA Manifest & Service Worker** (`public/manifest.json`, `public/sw.js`)
- **Interactive No-Login Demo** (`/demo`) preloaded with the Rajasthan Royal Circuit scenario

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | React 18 + TypeScript + Vite 5 + React Router v6 |
| Database / Auth / Realtime / Storage | Supabase |
| Styling & UI | Tailwind CSS + Radix UI primitives |
| State & Sync | TanStack Query v5 |
| Charts & Maps | Recharts + Leaflet.js + OpenStreetMap |
| FX & Geocoding | Frankfurter API + Nominatim |
| AI Summary | Anthropic `claude-sonnet-4-6` via Vercel Function (`api/trip-summary.ts`) |
| PWA | Web App Manifest + Service Worker (`public/sw.js`) |

---

## How Temporal (Late-Joiner / Early-Leaver) Logic Works

Implemented deterministically in `lib/temporal.ts`:
- Each member records `joined_at` and optional `left_at` timestamps.
- `isMemberEligibleForExpense(member, expenseDate, overrideEligible)` compares normalized calendar dates:
  - If `expenseDate < joined_at` → ineligible (late joiner excluded from prior expenses).
  - If `left_at` is set and `expenseDate > left_at` → ineligible (early leaver excluded from subsequent expenses).
  - Admins can explicitly toggle `override_eligible = true` per member in the Expense Sheet.

## How Settlement Math Works

Implemented deterministically in `lib/splitting.ts` and `lib/settlement.ts` (zero LLM involvement):
1. **Rounding-safe Equal Splits (`computeEqualSplits`)**: Converts total to integer cents, distributes `floor(totalCents / n)` to all selected members, and assigns the remaining `1` cent to the first `remainder` members so shares always sum strictly to `total`.
2. **Net Balances (`computeNetBalances`)**: Sums `amount_in_base` paid by each member minus the sum of their `expense_splits`.
3. **Greedy Debt Minimization (`minimizeTransactions`)**: Separates net creditors and net debtors, sorts descending by magnitude, and greedily matches the largest debtor with the largest creditor in $O(n \log n)$ time—collapsing circular chains (`A → B → C → A`) automatically.

---

## Setup & Environment Variables

1. Copy `.env.example` to `.env.local` and fill in your keys:

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
ANTHROPIC_API_KEY=
```

2. Run `supabase/migrations/001_initial.sql` (and optionally `supabase/seed.sql`) in your Supabase SQL Editor.
3. Install dependencies and start the app:

```bash
npm install
npm run dev
```

4. Run deterministic core math & edge-case tests:

```bash
npm test
```

> **Evaluators:** Visit `/demo` for the prefilled **Rajasthan Royal Circuit** trip (Aman, Riya, Karan on Day 1; Neha joining Day 4) with zero login required.
