# TripSplit

**Collaborative Group Trip Planner with Multi-Stop Routes & Smart Expense Settlement**

Built for **GDG IIT Patna × Hack2Skill**. TripSplit unifies multi-stop route planning, temporal group expense splitting (late joiners & early leavers), real-time presence, offline queueing, and minimum-transaction debt settlement in a mobile-first web app.

---

## Architecture Overview

```mermaid
flowchart LR
  UI["React 18 + Vite + Tailwind SPA"] -->|"Auth / Postgres / Realtime / Storage"| Supa["Supabase"]
  UI -->|"Interactive No-Login Sandbox"| Demo["LocalStorage Demo Engine"]
  UI -->|"Offline Expense Writes"| IDB["IndexedDB Queue"]
  UI -->|"FX Rates"| FX["Frankfurter API"]
  UI -->|"Geocoding & Map Tiles"| OSM["Nominatim + Leaflet OSM"]
  UI -->|"POST /api/trip-summary"| Fn["Vercel Serverless Function"]
  Fn -->|"3-Sentence Narrative"| Claude["Anthropic claude-sonnet-4-6"]
```

---

## Core Features & Edge-Case Coverage

| Requirement | Implementation |
| --- | --- |
| **Multi-User Collaboration** | Shareable `/join/[code]` invite links, `admin` & `member` roles, live Supabase Presence avatars, Broadcast activity feed |
| **Multi-Stop Route & Map** | Ordered `Origin → Stops → Destination` timeline, insert-after-stop re-indexing, reorder, per-leg travel modes (`car`, `bus`, `train`, `flight`, `bike`, `walk`), Nominatim autocomplete, Leaflet OSM map |
| **Temporal Expense Logic** | Automatic late-joiner (`joined_at`) & early-leaver (`left_at`) filtering via `eligibleMemberIds()`, plus admin per-member override |
| **Rounding-Safe & Exact Splits** | `computeEqualSplits()` distributes remainder cents to first $N$ members; `validateExactSplits()` enforces exact sum |
| **Minimum-Transaction Settle** | `computeNetBalances()` + greedy $O(n \log n)$ `minimizeTransactions()` collapses circular debts (`A → B → C → A`) automatically |
| **Live Balances & Search** | Reactive TanStack Query invalidation, category/text search on expenses, expandable per-member splits, edit/delete expense, receipt image preview |
| **Post-Trip Analytics** | Recharts Category Donut & Day-wise Bar charts, Paid vs Consumed table, budget progress bar, CSV export, `@media print`, Web Share API, AI summary |

### Extra Capabilities

- **AI Group Chat Bill Splitter** (`#chat`, [`api/chat-expense.ts`](api/chat-expense.ts)): Shared crew chat where typing `"I paid 900 for train tickets"` or `"Riya paid 1200 for dinner split between Aman and Riya"` automatically extracts the expense via Claude / deterministic NLP, applies temporal eligibility + FX conversion, splits the bill deterministically, and updates the database with one-click Undo.
- **Interactive No-Login Demo** (`/demo`): Prefilled **Rajasthan Royal Circuit** trip (`New Delhi → Jaipur → Ajmer → Pushkar → Udaipur`, Aman + Riya + Karan on Day 1, Neha joining Day 4).
- **Offline Queue + Auto-Flush**: Queues expenses in IndexedDB when offline and syncs on reconnect (`<OfflineBanner>`).
- **Multi-Currency Expenses**: Live ECB conversion via Frankfurter API with 1-hour cache and offline fallback.
- **Shareable Read-Only View** (`/trips/[tripId]/view`): Public trip & itinerary view with zero edit controls.
- **PWA Support**: Web App Manifest (`public/manifest.json`) & Service Worker (`public/sw.js`).
- **Security Hardening**: Non-recursive `SECURITY DEFINER` RLS policies, `join_trip_by_code` RPC preventing role escalation, DOM-safe Leaflet marker popups (XSS-safe), CSV formula-injection neutralization, AI payload sanitization, and Vercel security headers.

---

## Deterministic Math Explained

### 1. Late-Joiner / Early-Leaver Eligibility (`lib/temporal.ts`)
- Every `trip_members` row stores `joined_at` and optional `left_at`.
- `isMemberEligibleForExpense(member, expenseDate, overrideEligible)` compares normalized calendar dates:
  - `expenseDate < joined_at` → excluded automatically.
  - `left_at` set and `expenseDate > left_at` → excluded automatically.
  - Admins can toggle `override_eligible = true` per member in `ExpenseSheet`.

### 2. Debt Minimization (`lib/splitting.ts`, `lib/settlement.ts`)
- Financial math is **100% deterministic TypeScript** (the LLM never calculates money).
- `computeEqualSplits(total, memberIds)` converts totals to integer cents, distributes `floor(totalCents / n)`, and allocates the remainder cents so shares always sum strictly to `total`.
- `minimizeTransactions(balances, members)` sorts net creditors and net debtors descending and greedily settles the largest pairs, eliminating circular chains and minimizing total transfers.

---

## Database Setup (Supabase)

To enable persistent multi-user auth, Postgres storage, Realtime sync, Presence, and receipt photo uploads:

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run [`supabase/migrations/001_initial.sql`](supabase/migrations/001_initial.sql) — this creates:
   - Tables: `trips`, `trip_members`, `stops`, `expenses`, `expense_splits`, `activity_feed`, `trip_messages`
   - Helper functions & RPCs: `is_trip_member`, `is_active_trip_member`, `is_trip_admin`, `get_trip_preview_by_code`, `join_trip_by_code`
   - Hardened RLS policies + Realtime publication + `receipts` public storage bucket (5 MB image limit).
3. *(Optional)* Run [`supabase/seed.sql`](supabase/seed.sql) in the SQL Editor to seed the **Rajasthan Royal Circuit** demo trip in Postgres.
4. Enable **Email/Password** (and optionally Magic Link) under **Authentication → Providers**.
5. Copy your keys from **Project Settings → API** into `.env.local` (for local) or Vercel Environment Variables:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
ANTHROPIC_API_KEY=sk-ant-...   # optional (deterministic summary fallback works without it)
```

> **Note:** Even with zero Supabase/Anthropic environment variables configured, `/demo` works fully out-of-the-box for evaluation and testing.

---

## Deploying to Vercel

This repository is Vercel-ready via [`vercel.json`](vercel.json) and [`api/trip-summary.ts`](api/trip-summary.ts):

1. Push the repository to GitHub.
2. Go to [vercel.com/new](https://vercel.com/new) and import the repository.
3. Framework preset is automatically configured as **Vite** (`npm run build` → `dist/`).
4. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and optionally `ANTHROPIC_API_KEY` under **Project Settings → Environment Variables**.
5. Click **Deploy**.

---

## Local Development & Testing

```bash
npm install
npm run dev      # Starts Vite + local /api/trip-summary & /api/chat-expense middleware at http://localhost:3000
npm test         # Runs 11 deterministic edge-case, NLP, & security tests
npm run build    # Runs tsc --noEmit + vite build
```
