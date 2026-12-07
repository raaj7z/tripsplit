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

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

export function RouteTimeline({
  stops,
  readOnly = false,
  onAddOrInsert,
  onUpdateStop,
  onDeleteStop,
  onReorderStop,
}: {
  stops: Stop[];
  readOnly?: boolean;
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

  const [suggestions, setSuggestions] = useState<NominatimResult[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!sheetOpen || name.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(name)}&format=json&limit=5`
        );
        if (res.ok) {
          const data = (await res.json()) as NominatimResult[];
          setSuggestions(data);
        }
      } catch {
        setSuggestions([]);
      } finally {
        setSearching(false);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [name, sheetOpen]);

  function openAdd(afterPos?: number) {
    setEditingStop(null);
    setInsertAfterPos(afterPos);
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
            Ordered route with per-leg travel modes
          </p>
        </div>
        {!readOnly && (
          <Button size="sm" onClick={() => openAdd(undefined)}>
            <Plus className="h-4 w-4" />
            Add Stop
          </Button>
        )}
      </div>

      {sorted.length === 0 ? (
        <Card className="border-dashed text-center">
          <MapPin className="mx-auto h-8 w-8 text-brand" />
          <p className="mt-2 text-sm font-semibold text-ink">No stops added yet</p>
          <p className="mt-1 text-xs text-muted">
            Add your starting point, intermediate stops, and destination.
          </p>
          {!readOnly && (
            <Button size="sm" className="mt-4" onClick={() => openAdd(undefined)}>
              <Plus className="h-4 w-4" />
              Add First Stop
            </Button>
          )}
        </Card>
      ) : (
        <div className="space-y-2">
          {sorted.map((stop, idx) => (
            <div key={stop.id}>
              {/* Travel mode leg connector from previous stop */}
              {idx > 0 && (
                <div className="ml-5 flex items-center gap-3 border-l-2 border-dashed border-sky-300 py-2 pl-5">
                  <span className="text-[11px] font-medium text-muted">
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
                      className="rounded-full border border-border bg-white px-2.5 py-1 text-xs font-semibold text-ink focus:border-brand focus:outline-none"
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
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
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
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-bold text-ink">
                          {stop.name}
                        </h4>
                        {idx === 0 && (
                          <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold uppercase text-sky-700">
                            Origin
                          </span>
                        )}
                        {idx === sorted.length - 1 && sorted.length > 1 && (
                          <span className="rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-bold uppercase text-green-700">
                            Destination
                          </span>
                        )}
                        {stop.duration_hours && (
                          <span className="inline-flex items-center gap-1 text-xs text-muted">
                            <Clock className="h-3 w-3" />
                            {stop.duration_hours}h stay
                          </span>
                        )}
                      </div>
                      {stop.notes && (
                        <p className="mt-1 text-xs text-muted">{stop.notes}</p>
                      )}
                      {stop.lat && stop.lng && (
                        <p className="mt-1 text-[10px] font-mono text-slate-400">
                          {Number(stop.lat).toFixed(3)}, {Number(stop.lng).toFixed(3)}
                        </p>
                      )}
                    </div>
                  </div>

                  {!readOnly && (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openAdd(stop.position)}
                        title="Insert stop after this"
                        className="rounded-lg border border-border px-2 py-1 text-[11px] font-semibold text-brand hover:bg-sky-50"
                      >
                        + Insert after
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onReorderStop(stop.id, "up")}
                        className="rounded-lg p-1.5 text-muted hover:bg-slate-100 disabled:opacity-30"
                        title="Move up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === sorted.length - 1}
                        onClick={() => onReorderStop(stop.id, "down")}
                        className="rounded-lg p-1.5 text-muted hover:bg-slate-100 disabled:opacity-30"
                        title="Move down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(stop)}
                        className="rounded-lg p-1.5 text-muted hover:bg-slate-100 hover:text-ink"
                        title="Edit stop"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteStop(stop.id)}
                        className="rounded-lg p-1.5 text-muted hover:bg-red-50 hover:text-negative"
                        title="Remove stop"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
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
          description="Search places with OpenStreetMap Nominatim or enter any stop name."
        >
          <form onSubmit={handleSave} className="space-y-4">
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
                <p className="mt-1 text-[11px] text-muted">Searching places...</p>
              )}
              {suggestions.length > 0 && (
                <div className="mt-1.5 max-h-40 overflow-y-auto rounded-lg border border-border bg-white shadow-sm">
                  {suggestions.map((s) => (
                    <button
                      type="button"
                      key={s.place_id}
                      onClick={() => {
                        setName(s.display_name.split(",")[0].trim());
                        setLat(Number(s.lat));
                        setLng(Number(s.lon));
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
