import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { TripWorkspace } from "@/components/trip/TripWorkspace";
import { DEMO_TRIP_ID } from "@/lib/demo-data";

export default function DemoPage() {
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
        <TripWorkspace tripId={DEMO_TRIP_ID} />
      </main>
    </div>
  );
}
