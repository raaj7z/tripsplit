import { useNavigate } from "react-router-dom";
import { Calendar, MapPin, Users, ArrowRight } from "lucide-react";
import type { Trip } from "@/types";
import { formatShortDate } from "@/lib/utils";

export function TripCard({
  trip,
  memberCount = 4,
  href,
}: {
  trip: Trip;
  memberCount?: number;
  href?: string;
}) {
  const navigate = useNavigate();
  const isClosed = trip.status === "closed";

  function handleOpen() {
    if (href) {
      navigate(href);
      return;
    }
    sessionStorage.setItem("tripsplit_active_trip_id", trip.id);
    navigate("/trip", { state: { tripId: trip.id } });
  }

  return (
    <button
      type="button"
      onClick={handleOpen}
      className="group flex w-full flex-col justify-between overflow-hidden rounded-xl border border-border bg-white text-left transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className={`h-1.5 w-full ${trip.is_demo ? "bg-accent" : "bg-brand"}`} />
      <div className="flex w-full flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-lg font-bold tracking-tight text-ink group-hover:text-brand">
              {trip.name}
            </h3>
            <span
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                isClosed
                  ? "bg-slate-100 text-slate-600"
                  : "bg-green-100 text-green-700"
              }`}
            >
              {isClosed ? "Closed" : "Active"}
            </span>
          </div>

          <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-muted">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-accent" />
            <span className="truncate">
              {trip.origin} → {trip.destination}
            </span>
          </p>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-border pt-3 text-xs text-muted">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Users className="h-3.5 w-3.5" />
              {memberCount}
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
              {formatShortDate(trip.start_date)} – {formatShortDate(trip.end_date)}
            </span>
          </div>
          <ArrowRight className="h-4 w-4 text-brand transition-transform group-hover:translate-x-0.5" />
        </div>
      </div>
    </button>
  );
}
