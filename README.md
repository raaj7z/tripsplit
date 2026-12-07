# TripSplit — Collaborative Multi-Stop Trip Planner & Fair Expense Settlement

> **Plan trips together. Map every stop. Split every bill fairly with temporal accuracy and settle up in the fewest transfers possible.**

TripSplit eliminates spreadsheets and awkward end-of-trip math for group travelers. Unlike standalone bill-splitters or static itinerary planners, TripSplit unifies **interactive multi-stop mapping**, **date-aware group splitting**, **AI group-chat expense parsing**, and **minimum-transaction debt simplification** inside one fast web workspace.

---

## Core Product Highlights

- **Interactive Multi-Stop Route & Map**: Visualize Origin → Intermediate Stops → Destination on Leaflet & OpenStreetMap tiles with per-leg travel modes (`car`, `bus`, `train`, `flight`, `bike`, `walk`), arrival/departure windows, stay hours, and automatic geocoding via Photon + Nominatim fallback.
- **Temporal Join/Leave Expense Eligibility & Late-Joiner Transparency**:
  - Automatically excludes travelers from bills dated before they joined (`joined_at`) or after they left (`left_at`).
  - Displays `Joined <date>` badges in Crew Status, greyed-out excluded member pills (`Excluded: Joined after this expense`) in expense cards, and an explicit **Include late joiner** toggle switch for organizers inside the expense editor.
- **Minimum-Transaction Settlement Engine + Animated Paid Stamps**:
  - Deterministic greedy algorithm computes exact net balances (`Paid - Consumed`) and collapses circular debts into minimum transfers.
  - Mark completed transfers with interactive spring-animated **PAID** stamps (`framer-motion`), review category/day-wise analytics (`Recharts`), export formula-safe CSV, or print final trip summaries.
- **AI Group Chat Bill Splitter**:
  - Mention payments naturally in group chat (*"Riya paid ₹1200 for dinner split between Aman and Riya"*) with instant optimistic split previews, dual-layer prompt-injection guard, and pluggable deterministic NLP or LLM backends.
- **Ghost Read-Only Preview & Rich Open Graph Invites**:
  - Share public read-only previews or two-factor encrypted invite links (`AES-256-GCM token + organizer passcode`).
  - Non-members see routes, maps, and expense lists clearly while Live Balances and Settlements remain blurred behind a `"Join the trip to unlock"` gate; shared links generate rich WhatsApp/Slack Open Graph previews.
- **Personal Profile, Spending Summary & Recurring Trip Templates**:
  - Track total personal spending vs. amounts paid across all hosted and joined trips.
  - Link Google OAuth with an email password (Add/Change Password), clone past itineraries as recurring trip templates, and protect creator trip deletions with creator-password verification.
- **Offline Queue & Multi-Currency FX**:
  - Queue expenses offline in IndexedDB with automatic sync on reconnect, and convert multi-currency receipts using live Frankfurter exchange rates.

---

## System Architecture & Data Flow

```mermaid
flowchart LR
  User["Traveler Browser (React 18 + Vite + Tailwind)"]
  Auth["Supabase Auth (Google OAuth, Password, 6-Digit Email OTP)"]
  DB["Supabase Postgres + Row-Level Security"]
  Realtime["Supabase Realtime & Presence"]
  API["Vercel Serverless Functions (/api/*)"]
  Ext["OpenStreetMap · Photon · Frankfurter FX · LLM"]

  User -->|"Sign in / Verify OTP"| Auth
  Auth -->|"Rate-limited OTP Proxy"| API
  User <-->|"Trips, Stops, Expenses, Splits"| DB
  User <-->|"Live Presence & Notifications"| Realtime
  User -->|"Encrypted Invites, Chat Split, Summary, OG Meta"| API
  API --> Ext
  User -->|"Route Tiles & Place Autocomplete"| Ext
```

### Settlement & Temporal Eligibility Pipeline

```mermaid
flowchart TD
  Exp["Expense Entry / Edit / Chat"] --> Guard["Prompt-Injection & Schema Check"]
  Guard --> DateCheck{"Check member joined_at <= expense_date <= left_at"}
  DateCheck -->|"Outside window"| Excluded["Marked Excluded (unless Organizer Override ON)"]
  DateCheck -->|"Eligible"| Split["Rounding-Safe Equal or Exact Allocation"]
  Excluded --> Split
  Split --> Balances["Net Balances = Total Paid - Total Consumed"]
  Balances --> Greedy["Greedy Min-Transfer Solver (Creditors vs Debtors)"]
  Greedy --> Stamp["Interactive Settle View + PAID Stamp & CSV Export"]
```

---

## Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite 5, Tailwind CSS | Fast SPA UI, responsive mobile & desktop workspace |
| **Animations & Juice** | Framer Motion, Canvas Confetti, custom `useCountUp` | Spring-animated PAID stamps, join confetti, rolling balance counters |
| **State & Offline Sync** | TanStack React Query, IndexedDB (`idb`) Queue, Service Worker | Caching, optimistic mutations, offline expense queueing |
| **Maps & Visualization** | Leaflet, OpenStreetMap, Photon Geocoding, Recharts | Multi-stop polylines, interactive markers, category & daily spend charts |
| **Database & Auth** | Supabase Postgres (RLS), Realtime, Google OAuth, Email OTP | Multi-user isolation, live updates, 2FA invite verification |
| **Serverless API** | Vercel Node Functions (`/api/*`) + Node `crypto` (AES-256-GCM / HMAC) | Encrypted invites, OTP brute-force lockout, AI summary/chat, dynamic OG previews |

---

## Security & Deterministic Guarantees

- **Zero Floating-Point Drift**: Deterministic math in [splitting.ts](file:///lib/splitting.ts), [temporal.ts](file:///lib/temporal.ts), and [settlement.ts](file:///lib/settlement.ts) preserves exact cent/paise totals (`net sum === 0`) and is regression-tested via Node's native test runner (`npm test`).
- **Two-Factor Trip Invites**: Invite URLs carry `AES-256-GCM` encrypted join codes (never plaintext database IDs), paired with an organizer-set secret passcode verified server-side in PostgreSQL with brute-force lockout (`join_attempts`).
- **Email OTP Brute-Force Guard**: Server-side per-email and per-IP rate limiting (`/api/verify-email-otp`) locks verification for 15 minutes after 5 failed code attempts and throttles code resends.
- **CSV & AI Hardening**: CSV exports neutralize spreadsheet formulas (`=`, `+`, `-`, `@`), and AI endpoints validate numeric inputs while stripping XML delimiters and injection patterns.

---

## Local Development & Environment Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment variables** (copy `.env.example` to `.env.local`):
   ```env
   NEXT_PUBLIC_SUPABASE_URL=<your-supabase-project-url>
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<your-supabase-publishable-key>
   INVITE_TOKEN_SECRET=<random-secret-min-16-chars>
   AI_PROVIDER=deterministic
   ```
3. **Run Supabase SQL migrations**: Execute `supabase/migrations/001_initial.sql`, `002_fix_grants.sql`, and `003_fix_rls_and_admin.sql` in your Supabase SQL Editor.
4. **Run tests & dev server**:
   ```bash
   npm test
   npm run dev
   ```
5. **Production build**:
   ```bash
   npm run build
   ```
