import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Compass, Lock, RefreshCw, Repeat } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";
import { getExploreTripBySlug } from "@/lib/explore-trips";
import { generateRandomAlphaCode } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, Input } from "@/components/ui/primitives";
import { useAuth, useToast } from "@/components/providers";

async function geocodeQuick(place: string): Promise<{ lat: number; lng: number } | null> {
  const q = place.trim();
  if (q.length < 2) return null;
  try {
    const res = await fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=1`
    );
    if (res.ok) {
      const data = (await res.json()) as {
        features?: { geometry?: { coordinates?: [number, number] } }[];
      };
      const coords = data.features?.[0]?.geometry?.coordinates;
      if (coords && Number.isFinite(coords[1]) && Number.isFinite(coords[0])) {
        return { lat: coords[1], lng: coords[0] };
      }
    }
  } catch {
    // fallback to nominatim
  }
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=1`
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { lat: string; lon: string }[];
    if (!data[0]) return null;
    return { lat: Number(data[0].lat), lng: Number(data[0].lon) };
  } catch {
    return null;
  }
}

export default function NewTripPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const templateTripId = searchParams.get("template") || "";
  const exploreSlug = searchParams.get("explore") || "";
  const { toast } = useToast();
  const { user, ghostOpAuthed, loading: authLoading } = useAuth();
  const supabase = createClient();

  const [name, setName] = useState("");
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [startDate, setStartDate] = useState("2026-12-10");
  const [endDate, setEndDate] = useState("2026-12-14");
  const [currency, setCurrency] = useState("INR");
  const [budget, setBudget] = useState("");
  const [tripInviteCode, setTripInviteCode] = useState(() =>
    generateRandomAlphaCode(5)
  );
  const [saving, setSaving] = useState(false);
  const [templateInfo, setTemplateInfo] = useState<{
    sourceName: string;
    stops: {
      name: string;
      lat: number | null;
      lng: number | null;
      position: number;
      duration_hours: number | null;
      notes: string | null;
      travel_mode_from_prev: string | null;
    }[];
    companionNames: string[];
  } | null>(null);
  const [exploreSource, setExploreSource] = useState<{
    name: string;
    stopsCount: number;
    days: number;
  } | null>(null);

  useEffect(() => {
    if (!exploreSlug || templateTripId) return;
    const exploreTrip = getExploreTripBySlug(exploreSlug);
    if (!exploreTrip) return;

    setName(exploreTrip.name);
    setOrigin(exploreTrip.origin);
    setDestination(exploreTrip.destination);
    setCurrency(exploreTrip.currency || "INR");
    setBudget(String(exploreTrip.estimatedBudget));
    const base = new Date("2026-12-10T00:00:00Z");
    base.setUTCDate(base.getUTCDate() + Math.max(1, exploreTrip.days - 1));
    setStartDate("2026-12-10");
    setEndDate(base.toISOString().slice(0, 10));
    setTemplateInfo({
      sourceName: exploreTrip.name,
      stops: exploreTrip.stops.map((s, idx) => ({
        name: s.name,
        lat: s.lat,
        lng: s.lng,
        position: idx + 1,
        duration_hours: s.duration_hours,
        notes: s.highlight,
        travel_mode_from_prev: s.travel_mode_from_prev,
      })),
      companionNames: [],
    });
    setExploreSource({
      name: exploreTrip.name,
      stopsCount: exploreTrip.stops.length,
      days: exploreTrip.days,
    });
  }, [exploreSlug, templateTripId]);

  useEffect(() => {
    let active = true;
    async function loadTemplate() {
      if (!templateTripId || !supabase || !user) return;
      const [tRes, sRes, mRes] = await Promise.all([
        supabase.from("trips").select("*").eq("id", templateTripId).single(),
        supabase
          .from("stops")
          .select("*")
          .eq("trip_id", templateTripId)
          .order("position", { ascending: true }),
        supabase.from("trip_members").select("*").eq("trip_id", templateTripId),
      ]);
      if (!active || !tRes.data) return;
      const src = tRes.data as {
        name: string;
        origin: string;
        destination: string;
        currency: string;
        budget: number | null;
      };
      setName(`${src.name} (Recurring)`);
      setOrigin(src.origin);
      setDestination(src.destination);
      setCurrency(src.currency || "INR");
      if (src.budget) setBudget(String(src.budget));

      const companions = ((mRes.data ?? []) as { user_id: string | null; display_name: string }[])
        .filter((m) => m.user_id !== user.id)
        .map((m) => m.display_name);

      setTemplateInfo({
        sourceName: src.name,
        stops: ((sRes.data ?? []) as {
          name: string;
          lat: number | null;
          lng: number | null;
          position: number;
          duration_hours: number | null;
          notes: string | null;
          travel_mode_from_prev: string | null;
        }[]),
        companionNames: companions,
      });
    }
    void loadTemplate();
    return () => {
      active = false;
    };
  }, [templateTripId, supabase, user]);

  const authorized = Boolean(user) || ghostOpAuthed;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!authorized) {
      toast("You must sign in before creating a trip.", "error");
      return;
    }
    if (endDate < startDate) {
      toast("End date must be on or after start date", "error");
      return;
    }
    const cleanInviteCode = tripInviteCode.replace(/[^a-zA-Z]/g, "").toUpperCase();
    if (cleanInviteCode.length < 4 || cleanInviteCode.length > 5) {
      toast("Trip invite code must be 4 or 5 letters (A–Z)", "error");
      return;
    }
    if (!supabase || !user) {
      toast("Sign in with a Supabase user account to persist new trips.", "info");
      return;
    }

    setSaving(true);
    try {
      const { data: trip, error } = await supabase
        .from("trips")
        .insert({
          name: name.trim(),
          origin: origin.trim(),
          destination: destination.trim(),
          start_date: startDate,
          end_date: endDate,
          currency,
          budget: budget ? Number(budget) : null,
          created_by: user.id,
        })
        .select("*")
        .single();

      if (error || !trip) throw new Error(error?.message ?? "Failed to create trip");

      const displayName =
        (user.user_metadata?.display_name as string | undefined) ||
        user.email?.split("@")[0] ||
        "Trip Admin";

      const { error: memberErr } = await supabase.from("trip_members").insert({
        trip_id: trip.id,
        user_id: user.id,
        display_name: displayName,
        role: "admin",
        joined_at: new Date(`${startDate}T08:00:00Z`).toISOString(),
      });
      if (memberErr) throw new Error(memberErr.message);

      await supabase.rpc("set_trip_invite_secret", {
        p_trip_id: trip.id,
        p_secret: cleanInviteCode,
      });
      try {
        localStorage.setItem(`tripsplit_trip_code_${trip.id}`, cleanInviteCode);
      } catch {
        // ignore storage quota
      }

      if (templateInfo && templateInfo.stops.length > 0) {
        const { error: stopsErr } = await supabase.from("stops").insert(
          templateInfo.stops.map((s, idx) => ({
            trip_id: trip.id,
            name: s.name,
            lat: s.lat,
            lng: s.lng,
            position: idx,
            duration_hours: s.duration_hours,
            notes: s.notes,
            travel_mode_from_prev: idx === 0 ? null : s.travel_mode_from_prev ?? "car",
          }))
        );
        if (stopsErr) throw new Error(stopsErr.message);

        if (templateInfo.companionNames.length > 0) {
          await supabase.from("trip_members").insert(
            templateInfo.companionNames.map((cname) => ({
              trip_id: trip.id,
              display_name: cname,
              role: "member",
              joined_at: new Date(`${startDate}T09:00:00Z`).toISOString(),
            }))
          );
        }
      } else {
        const [origCoord, destCoord] = await Promise.all([
          geocodeQuick(origin),
          geocodeQuick(destination),
        ]);

        const { error: stopsErr } = await supabase.from("stops").insert([
          {
            trip_id: trip.id,
            name: origin.trim(),
            lat: origCoord?.lat ?? null,
            lng: origCoord?.lng ?? null,
            position: 0,
            travel_mode_from_prev: null,
          },
          {
            trip_id: trip.id,
            name: destination.trim(),
            lat: destCoord?.lat ?? null,
            lng: destCoord?.lng ?? null,
            position: 1,
            travel_mode_from_prev: "car",
          },
        ]);
        if (stopsErr) throw new Error(stopsErr.message);
      }

      sessionStorage.setItem("tripsplit_active_trip_id", trip.id);
      toast(`Trip ready! Share code: ${cleanInviteCode}`, "success");
      navigate("/trip", { state: { tripId: trip.id } });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not create trip", "error");
    } finally {
      setSaving(false);
    }
  }

  if (authLoading) {
    return (
      <div className="mx-auto max-w-xl py-12 text-center text-sm text-muted">
        Checking authentication...
      </div>
    );
  }

  if (!authorized) {
    return (
      <div className="mx-auto max-w-md py-10">
        <Card className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-negative">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="mt-3 text-xl font-black text-ink">
            Sign In Required to Create a Trip
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            Anonymous trip creation is disabled. Sign in to create your own trip,
            or join a friend&apos;s trip with an invite link and 4–5 letter code.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <Link
              to="/login"
              state={{
                from: exploreSlug
                  ? `/new-trip?explore=${encodeURIComponent(exploreSlug)}`
                  : "/new-trip",
              }}
            >
              <Button>Sign In</Button>
            </Link>
            <Link to="/join">
              <Button variant="outline">Join a Trip</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex items-center justify-between">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to My Trips
        </Link>
      </div>

      <Card>
        <h1 className="text-xl font-black tracking-tight text-ink">
          Plan a New Group Trip
        </h1>
        <p className="mt-1 text-sm text-muted">
          Set your route, dates, currency, and a quick 5-letter crew code to share with friends.
        </p>

        {exploreSource && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
            <Compass className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>
              Student Bucket-List Route loaded from{" "}
              <strong>{exploreSource.name}</strong> ({exploreSource.days} days &middot;{" "}
              {exploreSource.stopsCount} stops will be added automatically).
            </span>
          </div>
        )}
        {!exploreSource && templateInfo && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs font-medium text-sky-900">
            <Repeat className="h-4 w-4 shrink-0 text-brand" />
            <span>
              Recurring template from <strong>{templateInfo.sourceName}</strong>:{" "}
              {templateInfo.stops.length} stops &amp;{" "}
              {templateInfo.companionNames.length} crew member(s) will be copied.
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink">
              Trip Name
            </label>
            <Input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Goa Winter Roadtrip"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink">
                Origin City
              </label>
              <Input
                required
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                placeholder="Mumbai"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink">
                Destination City
              </label>
              <Input
                required
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="Goa"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink">
                Start Date
              </label>
              <Input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink">
                End Date
              </label>
              <Input
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink">
                Base Currency
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="flex h-10 w-full rounded-lg border border-border bg-white px-3 text-sm text-ink focus:border-brand focus:outline-none"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol}) — {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink">
                Target Budget (Optional)
              </label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder="25000"
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-ink">
                Crew Join Code (4–5 Letters)
              </label>
              <button
                type="button"
                onClick={() => setTripInviteCode(generateRandomAlphaCode(5))}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
              >
                <RefreshCw className="h-3 w-3" />
                Shuffle Code
              </button>
            </div>
            <Input
              required
              minLength={4}
              maxLength={5}
              value={tripInviteCode}
              onChange={(e) =>
                setTripInviteCode(
                  e.target.value.replace(/[^a-zA-Z]/g, "").toUpperCase().slice(0, 5)
                )
              }
              placeholder="e.g. KMPWX"
              className="text-center font-mono text-lg font-black uppercase tracking-[0.4em]"
            />
            <p className="mt-1 text-[11px] text-muted">
              Auto-generated alphabetical code — share it alongside your invite link so friends can hop right in.
            </p>
          </div>

          <Button type="submit" disabled={saving} className="w-full" size="lg">
            {saving ? "Creating Trip..." : "Create Trip & Get Invite Link"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
