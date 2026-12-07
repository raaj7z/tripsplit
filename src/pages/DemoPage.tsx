import { Link } from "react-router-dom";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { TripWorkspace } from "@/components/trip/TripWorkspace";
import { DEMO_TRIP_ID } from "@/lib/demo-data";
import { isDemoHidden } from "@/lib/trip-service";

export default function DemoPage() {
  const demoRemoved = isDemoHidden();

  return (
    <div className="min-h-screen bg-surface">
      <header className="no-print sticky top-0 z-40 border-b border-border bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-ink hover:text-brand"
          >
            <ArrowLeft className="h-4 w-4" />
            TripSplit Home
          </Link>
          <div className="flex items-center gap-3 text-xs">
            <Link to="/dashboard" className="font-semibold text-muted hover:text-ink">
              Dashboard
            </Link>
            <Link
              to="/login"
              className="rounded-lg bg-brand px-3 py-1.5 font-semibold text-white hover:bg-sky-600"
            >
              Sign In
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6">
        {demoRemoved ? (
          <div className="mx-auto mt-10 max-w-md rounded-2xl border border-border bg-white p-6 text-center shadow-sm">
            <ShieldAlert className="mx-auto h-9 w-9 text-amber-500" />
            <h1 className="mt-3 text-lg font-bold text-ink">
              Demo Mode Disabled
            </h1>
            <p className="mt-1 text-xs text-muted">
              The demo sandbox has been removed by an administrator. Sign in to manage
              live trips in your account.
            </p>
            <div className="mt-5 flex justify-center gap-2">
              <Link
                to="/login"
                className="rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-sky-600"
              >
                Sign In
              </Link>
              <Link
                to="/"
                className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-ink hover:bg-slate-50"
              >
                Back Home
              </Link>
            </div>
          </div>
        ) : (
          <TripWorkspace tripId={DEMO_TRIP_ID} />
        )}
      </main>
    </div>
  );
}
