import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Plus, PlaneTakeoff, Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers";
import { TripCard } from "@/components/trip/TripCard";
import { Skeleton } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import type { Trip } from "@/types";

export default function DashboardPage() {
  const supabase = createClient();
  const { user, ghostOpAuthed } = useAuth();

  const { data: trips, isLoading } = useQuery({
    queryKey: ["dashboard-trips", user?.id ?? "none"],
    enabled: Boolean(user),
    queryFn: async () => {
      if (!supabase || !user) return [] as { trip: Trip; memberCount: number }[];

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
            Collaborative itineraries, live balances &amp; smart settlements
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link to="/join">
            <Button variant="outline">
              <Lock className="h-4 w-4 text-brand" />
              Join with Invite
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

      {ghostOpAuthed && !user && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900">
          Signed in via Admin Console. Sign in with a Supabase user account to view or create persistent database trips.
        </div>
      )}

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
            No trips in your account yet
          </h2>
          <p className="mt-1 max-w-sm text-sm text-muted">
            Create your first group trip or hop into an existing crew with a
            shared invite link and 5-letter trip code.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <Link to="/new-trip">
              <Button>
                <Plus className="h-4 w-4" />
                Create First Trip
              </Button>
            </Link>
            <Link to="/join">
              <Button variant="outline">Join Existing Trip</Button>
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
  );
}
