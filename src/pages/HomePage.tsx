import { Link } from "react-router-dom";
import {
  MapPin,
  Receipt,
  Scale,
  ArrowRight,
  LayoutGrid,
  Plus,
  Lock,
  Compass,
} from "lucide-react";
import { useAuth } from "@/components/providers";
import { isDemoHidden } from "@/lib/trip-service";

export default function HomePage() {
  const { user } = useAuth();
  const demoHidden = isDemoHidden();

  const highlights = [
    {
      icon: MapPin,
      title: "Route & Stops Map",
      desc: "Plot your origin, stops, and destination with travel modes on an interactive map.",
      color: "text-accent bg-orange-50",
    },
    {
      icon: Receipt,
      title: "Fair Expense Splitting",
      desc: "Add expenses via form or chat—mid-trip joiners and early leavers stay accurate.",
      color: "text-positive bg-green-50",
    },
    {
      icon: Scale,
      title: "Minimal Settlement",
      desc: "Clear balances showing who owes whom and minimal transfers to settle up.",
      color: "text-brand bg-sky-50",
    },
  ];

  return (
    <div className="min-h-screen bg-surface">
      <header className="border-b border-border bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-3 sm:px-6">
          <Link to="/" className="flex shrink-0 items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-sm font-black text-white shadow-sm sm:h-10 sm:w-10 sm:text-base">
              TS
            </span>
            <span className="text-lg font-extrabold tracking-tight text-ink sm:text-xl">
              Trip<span className="text-brand">Split</span>
            </span>
          </Link>

          <div className="flex shrink-0 flex-nowrap items-center gap-1.5 sm:gap-2.5">
            {user ? (
              <>
                <Link
                  to="/dashboard"
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-brand px-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-sky-600 sm:h-10 sm:px-4 sm:text-sm"
                >
                  <LayoutGrid className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  <span>My Trips</span>
                </Link>
                <Link
                  to="/new-trip"
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-border bg-white px-2.5 text-xs font-semibold text-ink transition hover:bg-slate-50 sm:h-10 sm:px-4 sm:text-sm"
                >
                  <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  <span>New Trip</span>
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/join"
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-border bg-white px-3 text-xs font-semibold text-ink transition hover:bg-slate-50 sm:h-10 sm:px-4 sm:text-sm"
                >
                  Join Trip
                </Link>
                <Link
                  to="/login"
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-brand px-3.5 text-xs font-semibold text-white shadow-sm transition hover:bg-sky-600 sm:h-10 sm:px-5 sm:text-sm"
                >
                  Sign In
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
        <section className="mx-auto max-w-3xl text-center">
          <h1 className="text-4xl font-black tracking-tight text-ink sm:text-5xl">
            Plan trips together.
            <br />
            <span className="text-brand">Split every cost fairly.</span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
            Organize multi-stop itineraries, log shared expenses in seconds, and
            settle group balances in minimal transfers.
          </p>

          <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            {user ? (
              <>
                <Link
                  to="/dashboard"
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-brand px-6 py-3.5 text-base font-bold text-white shadow-md transition hover:bg-sky-600"
                >
                  <LayoutGrid className="h-5 w-5" />
                  Open My Trips
                  <ArrowRight className="h-5 w-5" />
                </Link>
                <Link
                  to="/new-trip"
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl border border-border bg-white px-6 py-3.5 text-base font-semibold text-ink shadow-sm transition hover:bg-slate-50"
                >
                  <Plus className="h-5 w-5" />
                  Create New Trip
                </Link>
                <Link
                  to="/explore"
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl border border-border bg-white px-6 py-3.5 text-base font-semibold text-ink shadow-sm transition hover:bg-slate-50"
                >
                  <Compass className="h-4 w-4 text-accent" />
                  Explore Trips
                </Link>
                <Link
                  to="/join"
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl border border-border bg-white px-6 py-3.5 text-base font-semibold text-ink shadow-sm transition hover:bg-slate-50"
                >
                  <Lock className="h-4 w-4 text-brand" />
                  Join with Invite
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-brand px-7 py-3.5 text-base font-bold text-white shadow-md transition hover:bg-sky-600"
                >
                  Get Started · Sign In
                  <ArrowRight className="h-5 w-5" />
                </Link>
                <Link
                  to="/explore"
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl border border-border bg-white px-6 py-3.5 text-base font-semibold text-ink shadow-sm transition hover:bg-slate-50"
                >
                  <Compass className="h-4 w-4 text-accent" />
                  Explore Trips
                </Link>
                <Link
                  to="/join"
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl border border-border bg-white px-6 py-3.5 text-base font-semibold text-ink shadow-sm transition hover:bg-slate-50"
                >
                  <Lock className="h-4 w-4 text-brand" />
                  Join with Invite
                </Link>
                {!demoHidden && (
                  <Link
                    to="/demo"
                    className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-accent px-6 py-3.5 text-base font-bold text-white shadow-md transition hover:bg-orange-600"
                  >
                    Try Live Demo
                  </Link>
                )}
              </>
            )}
          </div>
        </section>

        <section className="mt-14 grid gap-5 sm:grid-cols-3">
          {highlights.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-border bg-white p-6 shadow-sm"
              >
                <div
                  className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${item.color}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-4 text-base font-bold text-ink">
                  {item.title}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </section>
      </main>
    </div>
  );
}
