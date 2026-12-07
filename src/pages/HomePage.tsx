import { Link } from "react-router-dom";
import {
  MapPin,
  Receipt,
  Scale,
  Users,
  Sparkles,
  WifiOff,
  ArrowRight,
  CheckCircle2,
  LayoutGrid,
} from "lucide-react";
import { useAuth } from "@/components/providers";
import { isDemoHidden } from "@/lib/trip-service";

export default function HomePage() {
  const { user } = useAuth();
  const demoHidden = isDemoHidden();

  const highlights = [
    {
      icon: Users,
      title: "Real Multi-User Collaboration",
      desc: "Invite friends via encrypted invite token & secret passcode. Live presence indicators and activity feed.",
      color: "text-brand bg-sky-50",
    },
    {
      icon: MapPin,
      title: "Multi-Stop Route & Map",
      desc: "Plan Origin → Stops → Destination with per-leg travel modes (train, bus, bike, car, flight, walk) on Leaflet.",
      color: "text-accent bg-orange-50",
    },
    {
      icon: Receipt,
      title: "Temporal Expense Logic",
      desc: "Late joiners and early leavers are automatically filtered out of expenses outside their trip dates.",
      color: "text-positive bg-green-50",
    },
    {
      icon: Scale,
      title: "Minimum-Transaction Settle",
      desc: "Deterministic greedy algorithm collapses circular debts into the fewest possible transfers.",
      color: "text-purple-600 bg-purple-50",
    },
    {
      icon: WifiOff,
      title: "Offline Queue & Multi-Currency",
      desc: "Queue expenses in IndexedDB offline and auto-sync on reconnect, with live Frankfurter FX rates.",
      color: "text-amber-600 bg-amber-50",
    },
    {
      icon: Sparkles,
      title: "Post-Trip Analytics & AI Summary",
      desc: "Category donut, day-wise spend bar chart, CSV export, print report, and AI chat bill-splitting.",
      color: "text-pink-600 bg-pink-50",
    },
  ];

  return (
    <div className="min-h-screen bg-surface">
      <header className="border-b border-border bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand font-black text-white shadow-sm">
              TS
            </span>
            <span className="text-lg font-extrabold tracking-tight text-ink">
              Trip<span className="text-brand">Split</span>
            </span>
          </Link>
          <div className="flex items-center gap-2.5">
            {user ? (
              <>
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-sky-600 sm:text-sm"
                >
                  <LayoutGrid className="h-4 w-4" />
                  My Trips
                </Link>
                <Link
                  to="/new-trip"
                  className="rounded-lg border border-border bg-white px-3.5 py-2 text-xs font-semibold text-ink hover:bg-slate-50 sm:text-sm"
                >
                  New Trip
                </Link>
              </>
            ) : (
              <>
                {!demoHidden && (
                  <Link
                    to="/demo"
                    className="rounded-lg border border-border bg-white px-3.5 py-2 text-xs font-semibold text-ink hover:bg-slate-50 sm:text-sm"
                  >
                    Live Demo
                  </Link>
                )}
                <Link
                  to="/join"
                  className="rounded-lg border border-border bg-white px-3.5 py-2 text-xs font-semibold text-ink hover:bg-slate-50 sm:text-sm"
                >
                  Join Trip
                </Link>
                <Link
                  to="/login"
                  className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-sky-600 sm:text-sm"
                >
                  Sign In
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <section className="grid items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Free · Real-time · Deterministic Split Math
            </span>
            <h1 className="mt-4 text-4xl font-black tracking-tight text-ink sm:text-5xl">
              Plan multi-stop trips.
              <br />
              <span className="text-brand">Split every rupee fairly.</span>
            </h1>
            <p className="mt-4 max-w-xl text-base text-muted">
              TripSplit combines collaborative multi-stop itinerary planning with
              temporal group expense tracking—automatically handling late joiners,
              early leavers, multi-currency conversion, and minimum-transaction
              debt settlement.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              {user ? (
                <>
                  <Link
                    to="/dashboard"
                    className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-bold text-white shadow-md transition hover:bg-sky-600"
                  >
                    Open Your Trips Dashboard
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    to="/new-trip"
                    className="inline-flex items-center gap-2 rounded-xl border border-border bg-white px-5 py-3 text-sm font-semibold text-ink transition hover:bg-slate-50"
                  >
                    Create New Trip
                  </Link>
                </>
              ) : (
                <>
                  {!demoHidden && (
                    <Link
                      to="/demo"
                      className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-3 text-sm font-bold text-white shadow-md transition hover:bg-orange-600"
                    >
                      Open Rajasthan Demo Trip (No Login)
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  )}
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-2 rounded-xl border border-border bg-white px-5 py-3 text-sm font-semibold text-ink transition hover:bg-slate-50"
                  >
                    Sign In / Register
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-border bg-white p-6 shadow-lg">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                    {user ? "Your Account" : "Featured Scenario"}
                  </p>
                  <h2 className="text-lg font-bold text-ink">
                    {user ? "Ready to Collaborate" : "Rajasthan Royal Circuit"}
                  </h2>
                </div>
                <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-semibold text-green-700">
                  {user ? "Signed In" : "Interactive Demo"}
                </span>
              </div>
              <div className="mt-4 space-y-3 text-sm">
                <div className="flex items-center justify-between rounded-lg bg-surface px-3 py-2">
                  <span className="text-muted">Route</span>
                  <span className="font-semibold text-ink">
                    Delhi → Jaipur → Ajmer → Pushkar → Udaipur
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-surface px-3 py-2">
                  <span className="text-muted">Crew &amp; Temporal Rule</span>
                  <span className="font-semibold text-ink">
                    Aman, Riya, Karan (D1) · Neha (D4)
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-surface px-3 py-2">
                  <span className="text-muted">Total Seeded Spend</span>
                  <span className="text-lg font-black tabular-nums text-brand">
                    ₹19,600
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-emerald-50 px-3 py-2 text-xs">
                  <span className="font-medium text-emerald-800">
                    Min-Transaction Settlement
                  </span>
                  <span className="font-bold text-emerald-700">
                    7 expenses → 3 transfers
                  </span>
                </div>
              </div>
              <Link
                to={user ? "/dashboard" : "/demo"}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-2.5 text-sm font-bold text-white hover:bg-sky-600"
              >
                {user ? "Go to My Trips" : "Explore Demo Trip Now"}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

        <section className="mt-16 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {highlights.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-xl border border-border bg-white p-5 transition-all hover:-translate-y-0.5 hover:shadow-md"
              >
                <div
                  className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${item.color}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-3.5 text-base font-bold text-ink">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-sm text-muted">{item.desc}</p>
              </div>
            );
          })}
        </section>
      </main>

      <footer className="border-t border-border bg-white py-6 text-center text-xs text-muted">
        Built with React, TypeScript, Supabase &amp; Leaflet · TripSplit
      </footer>
    </div>
  );
}
