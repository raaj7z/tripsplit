"use client";

import { useEffect, useState } from "react";
import {
  MapPin,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Clock,
  Pencil,
} from "lucide-react";
import type { Stop, TravelMode } from "@/types";
import { TRAVEL_MODES } from "@/lib/utils";
import { TravelModeBadge } from "./TravelModeBadge";
import { Button } from "@/components/ui/button";
import { Card, Input, Textarea } from "@/components/ui/primitives";
import { Sheet, SheetContent } from "@/components/ui/sheet";

interface PlaceSuggestion {
  place_id: string;
  short_name: string;
  display_name: string;
  lat: number;
  lon: number;
}

export function RouteTimeline({
  stops,
  tripOrigin,
  tripDestination,
  readOnly = false,
  onRestrictedAction,
  onAddOrInsert,
  onUpdateStop,
  onDeleteStop,
  onReorderStop,
  onRestoreDefaultRoute,
}: {
  stops: Stop[];
  tripOrigin?: string;
  tripDestination?: string;
  readOnly?: boolean;
  onRestrictedAction?: () => void;
  onAddOrInsert: (
    data: {
      name: string;
      lat: number | null;
      lng: number | null;
      arrival_at: string | null;
      departure_at: string | null;
      duration_hours: number | null;
      notes: string | null;
      travel_mode_from_prev: TravelMode | null;
    },
    insertAfterPosition?: number
  ) => Promise<void>;
  onUpdateStop: (stopId: string, patch: Partial<Stop>) => Promise<void>;
  onDeleteStop: (stopId: string) => Promise<void>;
  onReorderStop: (stopId: string, direction: "up" | "down") => Promise<void>;
  onRestoreDefaultRoute?: () => Promise<void>;
}) {
  const sorted = [...stops].sort((a, b) => a.position - b.position);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingStop, setEditingStop] = useState<Stop | null>(null);
  const [insertAfterPos, setInsertAfterPos] = useState<number | undefined>(
    undefined
  );

  const [name, setName] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [durationHours, setDurationHours] = useState("");
  const [arrivalAt, setArrivalAt] = useState("");
  const [departureAt, setDepartureAt] = useState("");
  const [travelMode, setTravelMode] = useState<TravelMode>("car");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [restoringRoute, setRestoringRoute] = useState(false);

  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const query = name.trim();
    if (!sheetOpen || query.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        try {
          const res = await fetch(
            `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=6`
          );
          if (res.ok) {
            const json = (await res.json()) as {
              features?: {
                properties?: {
                  osm_id?: number;
                  name?: string;
                  city?: string;
                  state?: string;
                  country?: string;
                };
                geometry?: { coordinates?: [number, number] };
              }[];
            };
            const mapped: PlaceSuggestion[] = [];
            for (const [idx, feat] of (json.features ?? []).entries()) {
              const p = feat.properties ?? {};
              const coords = feat.geometry?.coordinates;
              if (!coords || !p.name) continue;
              const labelParts = [p.name, p.city, p.state, p.country].filter(
                (v, i, arr) => Boolean(v) && arr.indexOf(v) === i
              );
              mapped.push({
                place_id: `ph-${p.osm_id ?? idx}-${coords[0]}`,
                short_name: p.name,
                display_name: labelParts.join(", "),
                lat: coords[1],
                lon: coords[0],
              });
            }
            if (mapped.length > 0) {
              setSuggestions(mapped);
              return;
            }
          }
        } catch {
          // fallback to Nominatim below
        }

        const nomRes = await fetch(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=5`
        );
        if (nomRes.ok) {
          const data = (await nomRes.json()) as {
            place_id: number;
            display_name: string;
            lat: string;
            lon: string;
          }[];
          setSuggestions(
            data.map((d) => ({
              place_id: `nom-${d.place_id}`,
              short_name: d.display_name.split(",")[0].trim(),
              display_name: d.display_name,
              lat: Number(d.lat),
              lon: Number(d.lon),
            }))
          );
          return;
        }
        setSuggestions([]);
      } catch {
        setSuggestions([]);
      } finally {
        setSearching(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [name, sheetOpen]);

  function openAdd(afterPos?: number) {
    setEditingStop(null);
    setInsertAfterPos(afterPos);
    setSaveError(null);
    setName("");
    setLat(null);
    setLng(null);
    setDurationHours("");
    setArrivalAt("");
    setDepartureAt("");
    setTravelMode("car");
    setNotes("");
    setSuggestions([]);
    setSheetOpen(true);
  }

  function openEdit(stop: Stop) {
    setEditingStop(stop);
    setInsertAfterPos(undefined);
    setSaveError(null);
    setName(stop.name);
    setLat(stop.lat);
    setLng(stop.lng);
    setDurationHours(stop.duration_hours ? String(stop.duration_hours) : "");
    setArrivalAt(stop.arrival_at ? stop.arrival_at.slice(0, 16) : "");
    setDepartureAt(stop.departure_at ? stop.departure_at.slice(0, 16) : "");
    setTravelMode(stop.travel_mode_from_prev ?? "car");
    setNotes(stop.notes ?? "");
    setSuggestions([]);
    setSheetOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setSaveError(null);
    try {
      if (editingStop) {
        await onUpdateStop(editingStop.id, {
          name: name.trim(),
          lat,
          lng,
          duration_hours: durationHours ? Number(durationHours) : null,
          arrival_at: arrivalAt ? new Date(arrivalAt).toISOString() : null,
          departure_at: departureAt ? new Date(departureAt).toISOString() : null,
          travel_mode_from_prev:
            editingStop.position === 0 ? null : travelMode,
          notes: notes.trim() || null,
        });
      } else {
        await onAddOrInsert(
          {
            name: name.trim(),
            lat,
            lng,
            duration_hours: durationHours ? Number(durationHours) : null,
            arrival_at: arrivalAt ? new Date(arrivalAt).toISOString() : null,
            departure_at: departureAt ? new Date(departureAt).toISOString() : null,
            travel_mode_from_prev: travelMode,
            notes: notes.trim() || null,
          },
          insertAfterPos
        );
      }
      setSheetOpen(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save stop");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-ink">
            Multi-Stop Itinerary ({sorted.length} stops)
          </h3>
          <p className="text-xs text-muted">
            {tripOrigin && tripDestination
              ? `${tripOrigin} → ${tripDestination} · Ordered route with per-leg travel modes`
              : "Ordered route with per-leg travel modes"}
          </p>
        </div>
        {!readOnly ? (
          <Button size="sm" onClick={() => openAdd(undefined)}>
            <Plus className="h-4 w-4" />
            Add Stop
          </Button>
        ) : (
          onRestrictedAction && (
            <Button
              size="sm"
              variant="outline"
              onClick={onRestrictedAction}
              className="opacity-70"
            >
              <Plus className="h-4 w-4" />
              Add Stop
            </Button>
          )
        )}
      </div>

      {sorted.length === 0 ? (
        <Card className="border-dashed text-center">
          <MapPin className="mx-auto h-8 w-8 text-brand" />
          <p className="mt-2 text-sm font-semibold text-ink">
            {tripOrigin && tripDestination
              ? `Planned Route: ${tripOrigin} → ${tripDestination}`
              : "No stops added yet"}
          </p>
          <p className="mt-1 text-xs text-muted">
            {tripOrigin && tripDestination
              ? "Load your starting point & destination onto the route timeline or add custom stops."
              : "Add your starting point, intermediate stops, and destination."}
          </p>
          {!readOnly && (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {tripOrigin && tripDestination && onRestoreDefaultRoute && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={restoringRoute}
                  onClick={async () => {
                    setRestoringRoute(true);
                    try {
                      await onRestoreDefaultRoute();
                    } finally {
                      setRestoringRoute(false);
                    }
                  }}
                >
                  <MapPin className="h-4 w-4 text-brand" />
                  {restoringRoute
                    ? "Loading route..."
                    : `Load ${tripOrigin} → ${tripDestination}`}
                </Button>
              )}
              <Button size="sm" onClick={() => openAdd(undefined)}>
                <Plus className="h-4 w-4" />
                Add Stop
              </Button>
            </div>
          )}
        </Card>
      ) : (
        <div className="space-y-2">
          {sorted.map((stop, idx) => (
            <div key={stop.id}>
              {/* Travel mode leg connector from previous stop */}
              {idx > 0 && (
                <div className="ml-4 flex flex-wrap items-center gap-2.5 border-l-2 border-dashed border-sky-300 py-2.5 pl-4">
                  <span className="text-xs font-medium text-muted">
                    Leg {idx}:
                  </span>
                  {readOnly ? (
                    <TravelModeBadge mode={stop.travel_mode_from_prev} />
                  ) : (
                    <select
                      aria-label={`Travel mode to ${stop.name}`}
                      value={stop.travel_mode_from_prev ?? "car"}
                      onChange={(e) =>
                        onUpdateStop(stop.id, {
                          travel_mode_from_prev: e.target.value as TravelMode,
                        })
                      }
                      className="rounded-full border border-border bg-white px-3 py-1.5 text-xs font-semibold text-ink focus:border-brand focus:outline-none"
                    >
                      {Object.entries(TRAVEL_MODES).map(([modeKey, info]) => (
                        <option key={modeKey} value={modeKey}>
                          {info.emoji} {info.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {/* Stop Card */}
              <div className="rounded-xl border border-border bg-white p-4 shadow-sm transition hover:shadow-md">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <div
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-black text-white shadow-sm"
                      style={{
                        backgroundColor:
                          idx === 0
                            ? "#0EA5E9"
                            : idx === sorted.length - 1
                              ? "#22C55E"
                              : "#F97316",
                      }}
                    >
                      {idx + 1}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="break-words text-base font-bold text-ink">
                          {stop.name}
                        </h4>
                        {idx === 0 && (
                          <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-bold uppercase text-sky-700">
                            Origin
                          </span>
                        )}
                        {idx === sorted.length - 1 && sorted.length > 1 && (
                          <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-bold uppercase text-green-700">
                            Destination
                          </span>
                        )}
                        {stop.duration_hours && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-muted">
                            <Clock className="h-3.5 w-3.5" />
                            {stop.duration_hours}h stay
                          </span>
                        )}
                      </div>
                      {stop.notes && (
                        <p className="mt-1.5 break-words text-sm leading-relaxed text-muted">
                          {stop.notes}
                        </p>
                      )}
                      {stop.lat && stop.lng && (
                        <p className="mt-1 font-mono text-xs text-slate-400">
                          {Number(stop.lat).toFixed(3)}, {Number(stop.lng).toFixed(3)}
                        </p>
                      )}
                    </div>
                  </div>

                  {!readOnly ? (
                    <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2.5 sm:shrink-0 sm:border-t-0 sm:pt-0">
                      <button
                        type="button"
                        onClick={() => openAdd(stop.position)}
                        title="Insert stop after this"
                        className="inline-flex min-h-[34px] items-center rounded-lg border border-border px-3 py-1 text-xs font-semibold text-brand hover:bg-sky-50"
                      >
                        + Insert after
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onReorderStop(stop.id, "up")}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-slate-100 disabled:opacity-30"
                        title="Move up"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === sorted.length - 1}
                        onClick={() => onReorderStop(stop.id, "down")}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-slate-100 disabled:opacity-30"
                        title="Move down"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(stop)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-slate-100 hover:text-ink"
                        title="Edit stop"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteStop(stop.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-red-50 hover:text-negative"
                        title="Remove stop"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    onRestrictedAction && (
                      <div className="flex items-center gap-1.5 border-t border-border/60 pt-2.5 sm:shrink-0 sm:border-t-0 sm:pt-0">
                        <button
                          type="button"
                          onClick={onRestrictedAction}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-semibold text-muted opacity-75 hover:bg-slate-50"
                          title="Read-only preview"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                      </div>
                    )
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          title={
            editingStop
              ? `Edit Stop: ${editingStop.name}`
              : insertAfterPos !== undefined
                ? "Insert Intermediate Stop"
                : "Add Route Stop"
          }
          description="Search places to auto-pin coordinates or enter any destination name."
        >
          <form onSubmit={handleSave} className="space-y-4">
            {saveError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {saveError}
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">
                Stop Name
              </label>
              <Input
                required
                autoFocus
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setLat(null);
                  setLng(null);
                }}
                placeholder="e.g. Jodhpur, Udaipur, Agra"
              />
              {searching && (
                <p className="mt-1 text-xs text-muted">Searching places...</p>
              )}
              {suggestions.length > 0 && (
                <div className="mt-1.5 max-h-40 overflow-y-auto rounded-lg border border-border bg-white shadow-sm">
                  {suggestions.map((s) => (
                    <button
                      type="button"
                      key={s.place_id}
                      onClick={() => {
                        setName(s.short_name);
                        setLat(s.lat);
                        setLng(s.lon);
                        setSuggestions([]);
                      }}
                      className="block w-full border-b border-border px-3 py-2 text-left text-xs text-ink last:border-b-0 hover:bg-sky-50"
                    >
                      {s.display_name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {(!editingStop || editingStop.position > 0) && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink">
                  Travel Mode from Previous Stop
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {Object.entries(TRAVEL_MODES).map(([key, info]) => (
                    <button
                      type="button"
                      key={key}
                      onClick={() => setTravelMode(key as TravelMode)}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-semibold transition ${
                        travelMode === key
                          ? "border-brand bg-sky-50 text-brand"
                          : "border-border bg-white text-ink hover:bg-slate-50"
                      }`}
                    >
                      <span>{info.emoji}</span>
                      <span>{info.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink">
                  Arrival (Optional)
                </label>
                <Input
                  type="datetime-local"
                  value={arrivalAt}
                  onChange={(e) => setArrivalAt(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink">
                  Departure (Optional)
                </label>
                <Input
                  type="datetime-local"
                  value={departureAt}
                  onChange={(e) => setDepartureAt(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">
                Duration of Stay (Hours)
              </label>
              <Input
                type="number"
                min="0"
                step="0.5"
                value={durationHours}
                onChange={(e) => setDurationHours(e.target.value)}
                placeholder="e.g. 24"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">
                Notes
              </label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Hotel check-in, train number, sightseeing..."
              />
            </div>

            <Button type="submit" disabled={saving} className="w-full">
              {saving ? "Saving Stop..." : editingStop ? "Update Stop" : "Save Stop"}
            </Button>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
