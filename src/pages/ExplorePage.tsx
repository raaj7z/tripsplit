import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Compass,
  Clock,
  Eye,
  MapPin,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  EXPLORE_STUDENT_TRIPS,
  getExploreTripBySlug,
  type ExploreCategory,
  type ExploreTripTemplate,
} from "@/lib/explore-trips";
import { formatMoney } from "@/lib/currency";
import { TRAVEL_MODES } from "@/lib/utils";
import { useAuth } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Card, Input } from "@/components/ui/primitives";
import { ShareButton } from "@/components/shared/ShareButton";

const CATEGORY_PILLS: { key: ExploreCategory; label: string }[] = [
  { key: "all", label: "All Student Trips" },
  { key: "mountains", label: "Mountains" },
  { key: "coast", label: "Beaches & Ruins" },
  { key: "desert", label: "Royal Desert" },
  { key: "tropics", label: "Tropics & Backwaters" },
];

function DestinationPhoto({
  src,
  alt,
  className = "",
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-sky-600 via-sky-500 to-orange-400 p-4 text-center text-white ${className}`}
      >
        <MapPin className="h-6 w-6 opacity-90" />
        <span className="mt-1 text-xs font-bold leading-tight">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}

export default function ExplorePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();

  const [category, setCategory] = useState<ExploreCategory>("all");
  const [query, setQuery] = useState("");
  const [selectedTrip, setSelectedTrip] = useState<ExploreTripTemplate | null>(() => {
    const slug = searchParams.get("trip") || "";
    return slug ? getExploreTripBySlug(slug) ?? null : null;
  });

  useEffect(() => {
    const slug = searchParams.get("trip") || "";
    if (slug) {
      const matched = getExploreTripBySlug(slug);
      if (matched) setSelectedTrip(matched);
    }
  }, [searchParams]);

  const filteredTrips = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EXPLORE_STUDENT_TRIPS.filter((t) => {
      if (category !== "all" && t.category !== category) return false;
      if (!q) return true;
      const hay = `${t.name} ${t.tagline} ${t.origin} ${t.destination} ${t.stops
        .map((s) => s.name)
        .join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }, [category, query]);

  function openTripModal(trip: ExploreTripTemplate) {
    setSelectedTrip(trip);
    setSearchParams({ trip: trip.slug }, { replace: true });
  }

  function closeTripModal() {
    setSelectedTrip(null);
    if (searchParams.has("trip")) {
      const next = new URLSearchParams(searchParams);
      next.delete("trip");
      setSearchParams(next, { replace: true });
    }
  }

  function handleUseRoute(slug: string) {
    const target = `/new-trip?explore=${encodeURIComponent(slug)}`;
    if (!user) {
      navigate("/login", { state: { from: target } });
      return;
    }
    navigate(target);
  }

  function buildShareUrl(trip: ExploreTripTemplate): string {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "https://tripsplit.app";
    return `${origin}/explore?trip=${encodeURIComponent(trip.slug)}`;
  }

  function buildShareMessage(trip: ExploreTripTemplate): string {
    return `Hey! I'm checking out "${trip.name}" (${trip.origin} → ${trip.destination}, ${trip.days} days) on TripSplit. If you like it, we can plan to go there together:`;
  }

  return (
    <div className="min-h-screen bg-surface pb-16">
      {/* Top sticky header */}
      <header className="sticky top-0 z-30 border-b border-border bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              to={user ? "/dashboard" : "/"}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-border bg-surface px-2.5 text-xs font-semibold text-ink transition hover:bg-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{user ? "My Trips" : "Home"}</span>
            </Link>
            <Link to="/" className="flex min-w-0 items-center gap-1.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand text-[11px] font-black text-white">
                TS
              </span>
              <span className="truncate text-sm font-extrabold tracking-tight text-ink sm:text-base">
                Trip<span className="text-brand">Split</span>
              </span>
            </Link>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {user ? (
              <Link
                to="/new-trip"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand px-3 text-xs font-semibold text-white shadow-sm hover:bg-sky-600 sm:text-sm"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Custom Trip</span>
              </Link>
            ) : (
              <Link
                to="/login"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand px-3.5 text-xs font-semibold text-white shadow-sm hover:bg-sky-600 sm:text-sm"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-3 py-6 sm:px-6 sm:py-8">
        {/* Hero Banner */}
        <section className="rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50 via-white to-orange-50/70 p-5 shadow-sm sm:p-8">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold uppercase tracking-wider text-brand shadow-sm">
            <Compass className="h-3.5 w-3.5" />
            Student Bucket-List Routes
          </div>
          <h1 className="mt-3 text-2xl font-black tracking-tight text-ink sm:text-4xl">
            Explore Iconic Trips Before You Graduate
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
            Browse curated routes with stop-by-stop photos, travel modes, and budget estimates.
            Spot one you love? Share it with your friends or turn the exact route into your own TripSplit crew plan in one tap.
          </p>

          {/* Search & Category Filters */}
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search Ladakh, Spiti, Hampi, Kerala..."
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_PILLS.map((pill) => {
                const active = category === pill.key;
                return (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setCategory(pill.key)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "bg-brand text-white shadow-sm"
                        : "border border-border bg-white text-muted hover:text-ink"
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Trips Grid */}
        {filteredTrips.length === 0 ? (
          <Card className="py-12 text-center">
            <p className="text-base font-bold text-ink">No matching routes found</p>
            <p className="mt-1 text-sm text-muted">
              Try clearing your search or selecting &ldquo;All Student Trips&rdquo;.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => {
                setCategory("all");
                setQuery("");
              }}
            >
              Show All 6 Bucket-List Trips
            </Button>
          </Card>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTrips.map((trip) => (
              <Card
                key={trip.slug}
                className="flex flex-col overflow-hidden p-0 shadow-sm transition hover:shadow-md"
              >
                {/* Hero Destination Photo */}
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100">
                  <DestinationPhoto
                    src={trip.heroImage}
                    alt={trip.name}
                    className="h-full w-full transition duration-300 hover:scale-105"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-900/15 to-transparent" />
                  <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-bold text-ink shadow-sm">
                      {trip.days} Days
                    </span>
                    <span className="rounded-full bg-slate-900/80 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      {trip.bestSeason}
                    </span>
                  </div>
                  <div className="absolute bottom-3 left-3 right-3 text-white">
                    <p className="flex items-center gap-1 text-xs font-semibold text-sky-200">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-accent" />
                      <span className="truncate">
                        {trip.origin} → {trip.destination}
                      </span>
                    </p>
                    <h2 className="mt-0.5 text-lg font-black leading-snug">
                      {trip.name}
                    </h2>
                  </div>
                </div>

                {/* Card Body */}
                <div className="flex flex-1 flex-col justify-between space-y-4 p-4">
                  <div className="space-y-3">
                    <p className="text-xs leading-relaxed text-muted">
                      {trip.tagline}
                    </p>

                    {/* Stop Photo Strip */}
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-muted">
                        <span>{trip.stops.length} Iconic Stops</span>
                        <span className="font-mono text-ink">
                          Est. {formatMoney(trip.estimatedBudget, trip.currency)}
                        </span>
                      </div>
                      <div className="flex gap-2 overflow-x-auto pb-1">
                        {trip.stops.map((stop) => (
                          <button
                            key={stop.name}
                            type="button"
                            onClick={() => openTripModal(trip)}
                            className="group flex w-20 shrink-0 flex-col overflow-hidden rounded-lg border border-border bg-surface text-left transition hover:border-brand"
                            title={`${stop.name}: ${stop.highlight}`}
                          >
                            <div className="h-12 w-full overflow-hidden bg-slate-100">
                              <DestinationPhoto
                                src={stop.imageUrl}
                                alt={stop.name}
                                className="h-full w-full transition group-hover:scale-105"
                              />
                            </div>
                            <span className="truncate px-1.5 py-1 text-[10px] font-semibold text-ink">
                              {stop.name}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="space-y-2 border-t border-border pt-3">
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handleUseRoute(trip.slug)}
                        className="flex-1"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Create This Trip
                      </Button>
                      <ShareButton
                        title={`Check out ${trip.name} on TripSplit!`}
                        text={buildShareMessage(trip)}
                        url={buildShareUrl(trip)}
                        label="Share"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => openTripModal(trip)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-surface py-1.5 text-xs font-semibold text-ink transition hover:bg-slate-100"
                    >
                      <Eye className="h-3.5 w-3.5 text-brand" />
                      View All {trip.stops.length} Stop Photos &amp; Route
                    </button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </main>

      {/* Stop Photos & Full Route Gallery Modal */}
      {selectedTrip && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
          onClick={closeTripModal}
        >
          <div
            className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-border bg-white shadow-2xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-6">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-brand">
                  <Calendar className="h-3 w-3" />
                  {selectedTrip.days} Days · {selectedTrip.bestSeason} · Est.{" "}
                  {formatMoney(selectedTrip.estimatedBudget, selectedTrip.currency)}
                </span>
                <h2 className="mt-1 text-lg font-black text-ink sm:text-xl">
                  {selectedTrip.name}
                </h2>
                <p className="text-xs text-muted">
                  {selectedTrip.origin} → {selectedTrip.destination} · {selectedTrip.stops.length} curated stops
                </p>
              </div>
              <button
                type="button"
                onClick={closeTripModal}
                aria-label="Close trip gallery"
                className="rounded-lg p-1.5 text-muted hover:bg-slate-100 hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Scroll Content */}
            <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
              <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3.5">
                <p className="text-xs font-bold uppercase tracking-wider text-brand">
                  Why Every Student Crew Should Go
                </p>
                <ul className="mt-2 space-y-1 text-xs text-ink sm:text-sm">
                  {selectedTrip.studentHighlights.map((hl) => (
                    <li key={hl} className="flex items-start gap-2">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                      <span>{hl}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {selectedTrip.stops.map((stop, idx) => {
                  const modeInfo = stop.travel_mode_from_prev
                    ? TRAVEL_MODES[stop.travel_mode_from_prev]
                    : null;
                  return (
                    <div
                      key={stop.name}
                      className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm"
                    >
                      <div className="relative h-40 w-full bg-slate-100">
                        <DestinationPhoto
                          src={stop.imageUrl}
                          alt={stop.name}
                          className="h-full w-full"
                        />
                        <span className="absolute left-2.5 top-2.5 rounded-full bg-slate-900/80 px-2.5 py-0.5 text-[11px] font-bold text-white">
                          Stop {idx + 1}
                        </span>
                        {modeInfo && (
                          <span
                            className={`absolute right-2.5 top-2.5 rounded-full px-2 py-0.5 text-[11px] font-semibold shadow-sm ${modeInfo.pillClass}`}
                          >
                            {modeInfo.emoji} {modeInfo.label}
                          </span>
                        )}
                      </div>
                      <div className="p-3">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-ink">{stop.name}</h3>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted">
                            <Clock className="h-3 w-3" />
                            {stop.duration_hours}h
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-muted">
                          {stop.highlight}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Modal Sticky Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-border bg-surface px-4 py-3 sm:px-6">
              <ShareButton
                title={`Check out ${selectedTrip.name} on TripSplit!`}
                text={buildShareMessage(selectedTrip)}
                url={buildShareUrl(selectedTrip)}
                label="Share with Friends"
              />
              <Button
                type="button"
                onClick={() => handleUseRoute(selectedTrip.slug)}
              >
                Create Trip on This Route
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
