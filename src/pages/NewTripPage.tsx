import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";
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
  const [secretPasscode, setSecretPasscode] = useState("");
  const [saving, setSaving] = useState(false);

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
    if (secretPasscode.trim().length < 4) {
      toast("Set a secret join passcode of at least 4 characters", "error");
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
        p_secret: secretPasscode.trim(),
      });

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

      sessionStorage.setItem("tripsplit_active_trip_id", trip.id);
      toast("Trip created with encrypted invite protection!", "success");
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
            or join an existing trip using an encrypted invite token and secret
            passcode.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <Link to="/login" state={{ from: "/new-trip" }}>
              <Button>Sign In</Button>
            </Link>
            <Link to="/join">
              <Button variant="outline">Join with Encrypted Invite</Button>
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
          Set your origin, destination, dates, currency, and a secret join
          passcode so only authorized friends can join.
        </p>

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
            <label className="mb-1.5 block text-xs font-semibold text-ink">
              Secret Join Passcode (Required for Invite Security)
            </label>
            <Input
              type="password"
              required
              minLength={4}
              value={secretPasscode}
              onChange={(e) => setSecretPasscode(e.target.value)}
              placeholder="Min 4 characters — share separately with your group"
            />
          </div>

          <Button type="submit" disabled={saving} className="w-full" size="lg">
            {saving ? "Creating Trip..." : "Create Trip & Generate Encrypted Invite"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
