import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { MapPin, Calendar, Users, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { createInitialDemoBundle } from "@/lib/demo-data";
import { formatShortDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, Input, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/providers";

interface TripPreview {
  id: string;
  name: string;
  origin: string;
  destination: string;
  start_date: string;
  end_date: string;
  currency: string;
  status: string;
  member_count: number;
}

export default function JoinPage() {
  const { code = "" } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const supabase = createClient();

  const [preview, setPreview] = useState<TripPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [displayName, setDisplayName] = useState("");
  const [isAuthed, setIsAuthed] = useState(false);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      if (code.toUpperCase() === "RAJ2026X" || !supabase) {
        const demo = createInitialDemoBundle();
        if (!active) return;
        setPreview({
          id: demo.trip.id,
          name: demo.trip.name,
          origin: demo.trip.origin,
          destination: demo.trip.destination,
          start_date: demo.trip.start_date,
          end_date: demo.trip.end_date,
          currency: demo.trip.currency,
          status: demo.trip.status,
          member_count: demo.members.length,
        });
        setLoading(false);
        return;
      }

      const [{ data: userRes }, { data: rpcData }] = await Promise.all([
        supabase.auth.getUser(),
        supabase.rpc("get_trip_preview_by_code", { p_code: code }),
      ]);

      if (!active) return;
      const user = userRes.user;
      setIsAuthed(Boolean(user));
      if (user) {
        setDisplayName(
          (user.user_metadata?.display_name as string | undefined) ||
            user.email?.split("@")[0] ||
            ""
        );
      }

      const row = Array.isArray(rpcData) ? rpcData[0] : rpcData;
      setPreview((row as TripPreview) ?? null);
      setLoading(false);
    }

    load();
    return () => {
      active = false;
    };
  }, [code, supabase]);

  async function handleJoin() {
    if (!preview) return;
    if (preview.id === "demo-rajasthan" || !supabase) {
      navigate("/demo");
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(`/join/${code}`)}`);
      return;
    }

    setJoining(true);
    try {
      const { data: existing } = await supabase
        .from("trip_members")
        .select("id")
        .eq("trip_id", preview.id)
        .eq("user_id", user.id)
        .maybeSingle();

      if (!existing) {
        const nameToUse =
          displayName.trim() || user.email?.split("@")[0] || "Traveler";
        const { error } = await supabase.from("trip_members").insert({
          trip_id: preview.id,
          user_id: user.id,
          display_name: nameToUse,
          role: "member",
          joined_at: new Date().toISOString(),
        });
        if (error) throw new Error(error.message);

        await supabase.from("activity_feed").insert({
          trip_id: preview.id,
          actor_name: nameToUse,
          event_type: "member_joined",
          payload: { note: "Joined via invite link" },
        });
      }

      toast(`Joined ${preview.name}!`, "success");
      navigate(`/trips/${preview.id}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not join trip", "error");
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-4 py-12">
      <div className="w-full max-w-md space-y-4">
        <div className="text-center">
          <Link to="/" className="inline-flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-sm font-black text-white">
              TS
            </span>
            <span className="text-xl font-black text-ink">
              Trip<span className="text-brand">Split</span>
            </span>
          </Link>
        </div>

        {loading ? (
          <Skeleton className="h-56" />
        ) : !preview ? (
          <Card className="text-center">
            <h1 className="text-lg font-bold text-ink">Invite Link Not Found</h1>
            <p className="mt-1 text-sm text-muted">
              No trip matched invite code{" "}
              <span className="font-mono font-bold">{code}</span>.
            </p>
            <div className="mt-4 flex justify-center gap-2">
              <Link to="/dashboard">
                <Button variant="outline">Dashboard</Button>
              </Link>
              <Link to="/demo">
                <Button>Open Demo Trip</Button>
              </Link>
            </div>
          </Card>
        ) : (
          <Card>
            <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-700">
              Trip Invite · {code.toUpperCase()}
            </span>
            <h1 className="mt-3 text-2xl font-black tracking-tight text-ink">
              {preview.name}
            </h1>
            <div className="mt-3 space-y-1.5 text-sm text-muted">
              <p className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-accent" />
                {preview.origin} → {preview.destination}
              </p>
              <p className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-brand" />
                {formatShortDate(preview.start_date)} –{" "}
                {formatShortDate(preview.end_date)}
              </p>
              <p className="flex items-center gap-2">
                <Users className="h-4 w-4 text-positive" />
                {preview.member_count} active member(s)
              </p>
            </div>

            {preview.id === "demo-rajasthan" || !supabase ? (
              <Button onClick={handleJoin} className="mt-5 w-full" size="lg">
                Open Demo Trip
                <ArrowRight className="h-4 w-4" />
              </Button>
            ) : isAuthed ? (
              <div className="mt-5 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink">
                    Your Display Name in this Trip
                  </label>
                  <Input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your name"
                  />
                </div>
                <Button
                  onClick={handleJoin}
                  disabled={joining}
                  className="w-full"
                  size="lg"
                >
                  {joining ? "Joining..." : "Join Trip Now"}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <div className="mt-5 space-y-2.5">
                <Link
                  to={`/register?next=${encodeURIComponent(`/join/${code}`)}`}
                  className="block"
                >
                  <Button className="w-full" size="lg">
                    Sign Up & Auto-Join
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link
                  to={`/login?next=${encodeURIComponent(`/join/${code}`)}`}
                  className="block"
                >
                  <Button variant="outline" className="w-full">
                    Already have an account? Sign In
                  </Button>
                </Link>
              </div>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
