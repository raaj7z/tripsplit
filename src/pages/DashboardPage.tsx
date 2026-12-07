import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Plus, Compass, PlaneTakeoff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { createInitialDemoBundle } from "@/lib/demo-data";
import { TripCard } from "@/components/trip/TripCard";
import { Skeleton } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import type { Trip } from "@/types";

export default function DashboardPage() {
  const supabase = createClient();
  const demoBundle = createInitialDemoBundle();

  const { data: trips, isLoading } = useQuery({
    queryKey: ["dashboard-trips"],
    queryFn: async () => {
      if (!supabase) return [] as { trip: Trip; memberCount: number }[];
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return [];

      const { data: memberRows } = await supabase
        .from("trip_members")
        .select("trip_id")
        .eq("user_id", user.id)
        .is("left_at", null);

      const tripIds = (memberRows ?? []).map((r) => r.trip_id as string);
      if (tripIds.length === 0) return [];

      const { data: tripRows } = await supabase
        .from("trips")
        .select("*")
        .in("id", tripIds)
        .order("created_at", { ascending: false });

      const list = (tripRows ?? []) as Trip[];
      const results = await Promise.all(
        list.map(async (trip) => {
          const { count } = await supabase
            .from("trip_members")
            .select("id", { count: "exact", head: true })
            .eq("trip_id", trip.id)
            .is("left_at", null);
          return { trip, memberCount: count ?? 1 };
        })
      );
      return results;
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-ink">
            Your Trips
          </h1>
          <p className="text-sm text-muted">
            Collaborative itineraries, live balances & one-tap settlements
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link to="/demo">
            <Button variant="outline">
              <Compass className="h-4 w-4 text-accent" />
              Rajasthan Demo
            </Button>
          </Link>
          <Link to="/new-trip">
            <Button>
              <Plus className="h-4 w-4" />
              New Trip
            </Button>
          </Link>
        </div>
      </div>

      <div>
        <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-muted">
          Featured Interactive Demo
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <TripCard
            trip={demoBundle.trip}
            memberCount={demoBundle.members.length}
            href="/demo"
          />
        </div>
      </div>

      <div>
        <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-muted">
          Your Collaborative Trips
        </p>
        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-44" />
            <Skeleton className="h-44" />
            <Skeleton className="h-44" />
          </div>
        ) : !trips || trips.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-white p-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-brand">
              <PlaneTakeoff className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-base font-bold text-ink">
              No personal trips yet
            </h2>
            <p className="mt-1 max-w-sm text-sm text-muted">
              Create your first group trip or invite friends with a shareable join
              code, or explore the Rajasthan Demo above.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <Link to="/new-trip">
                <Button>
                  <Plus className="h-4 w-4" />
                  Create First Trip
                </Button>
              </Link>
              <Link to="/demo">
                <Button variant="outline">Try Live Demo</Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {trips.map(({ trip, memberCount }) => (
              <TripCard key={trip.id} trip={trip} memberCount={memberCount} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
