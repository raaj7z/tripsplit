import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { TripWorkspace } from "@/components/trip/TripWorkspace";

export default function ReadOnlyViewPage() {
  const { tripId = "" } = useParams<{ tripId: string }>();

  return (
    <div className="min-h-screen bg-surface">
      <header className="no-print border-b border-border bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-ink hover:text-brand"
          >
            <ArrowLeft className="h-4 w-4" />
            TripSplit
          </Link>
          <Link
            to="/demo"
            className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-600"
          >
            Try Interactive Demo
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6">
        <TripWorkspace tripId={tripId} readOnly />
      </main>
    </div>
  );
}
