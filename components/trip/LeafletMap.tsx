"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Loader2, Map as MapIcon } from "lucide-react";
import type { Stop } from "@/types";
import { TRAVEL_MODES } from "@/lib/utils";

function createSafePopupElement(stop: Stop, index: number): HTMLElement {
  const root = document.createElement("div");
  root.style.fontFamily = "Inter, sans-serif";
  root.style.minWidth = "140px";

  const title = document.createElement("div");
  title.style.fontWeight = "700";
  title.style.fontSize = "13px";
  title.style.color = "#0F172A";
  title.textContent = `${index + 1}. ${stop.name}`;
  root.appendChild(title);

  if (stop.duration_hours !== null && stop.duration_hours !== undefined) {
    const dur = document.createElement("div");
    dur.style.fontSize = "11px";
    dur.style.color = "#64748B";
    dur.style.marginTop = "2px";
    dur.textContent = `Stay: ${stop.duration_hours}h`;
    root.appendChild(dur);
  }

  if (stop.notes) {
    const notes = document.createElement("div");
    notes.style.fontSize = "11px";
    notes.style.color = "#334155";
    notes.style.marginTop = "4px";
    notes.textContent = stop.notes;
    root.appendChild(notes);
  }

  return root;
}

export default function LeafletMap({ stops }: { stops: Stop[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [tilesLoaded, setTilesLoaded] = useState(false);

  const geoStops = useMemo(
    () =>
      [...stops]
        .sort((a, b) => a.position - b.position)
        .filter((s) => s.lat !== null && s.lng !== null),
    [stops]
  );

  useEffect(() => {
    if (!containerRef.current) return;

    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

    if (!mapRef.current) {
      mapRef.current = L.map(containerRef.current, {
        center: [26.9124, 75.7873],
        zoom: 6,
        scrollWheelZoom: false,
      });

      const tileLayer = L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          attribution: "&copy; OpenStreetMap contributors",
          maxZoom: 18,
        }
      );
      tileLayer.once("load", () => setTilesLoaded(true));
      tileLayer.addTo(mapRef.current);
      fallbackTimer = setTimeout(() => setTilesLoaded(true), 4500);
    }

    const map = mapRef.current;

    map.eachLayer((layer) => {
      if (!(layer instanceof L.TileLayer)) {
        map.removeLayer(layer);
      }
    });

    if (geoStops.length === 0) return;

    const latLngs: L.LatLngExpression[] = [];

    for (let i = 1; i < geoStops.length; i++) {
      const prev = geoStops[i - 1];
      const curr = geoStops[i];
      const mode = curr.travel_mode_from_prev ?? "car";
      const color = TRAVEL_MODES[mode]?.color ?? "#F97316";
      L.polyline(
        [
          [Number(prev.lat), Number(prev.lng)],
          [Number(curr.lat), Number(curr.lng)],
        ],
        {
          color,
          weight: 4,
          opacity: 0.88,
          dashArray: mode === "flight" ? "8, 8" : undefined,
        }
      ).addTo(map);
    }

    geoStops.forEach((stop, index) => {
      const lat = Number(stop.lat);
      const lng = Number(stop.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      latLngs.push([lat, lng]);

      const mode = stop.travel_mode_from_prev;
      const badgeBg = mode ? TRAVEL_MODES[mode]?.color ?? "#0EA5E9" : "#0EA5E9";

      const icon = L.divIcon({
        className: "tripsplit-marker",
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:${badgeBg};color:#fff;font-weight:800;font-size:12px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);">${index + 1}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      L.marker([lat, lng], { icon })
        .bindPopup(createSafePopupElement(stop, index))
        .addTo(map);
    });

    if (latLngs.length === 1) {
      map.setView(latLngs[0], 10);
    } else if (latLngs.length > 1) {
      map.fitBounds(L.latLngBounds(latLngs), { padding: [36, 36] });
    }

    return () => {
      if (fallbackTimer) clearTimeout(fallbackTimer);
    };
  }, [geoStops]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  if (geoStops.length === 0) {
    return (
      <div className="flex h-72 items-center justify-center rounded-xl border border-dashed border-border bg-white p-6 text-center text-sm text-muted">
        Add stops with location autocomplete to visualize the multi-stop route on the map.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-white shadow-sm">
      <div className="relative h-80 w-full bg-surface">
        <div ref={containerRef} className="z-0 h-full w-full" />
        {!tilesLoaded && (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-surface/90 backdrop-blur-[1px]">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-100 text-sky-600 shadow-sm">
              <MapIcon className="h-5 w-5" />
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold text-ink">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" />
              Loading route map &amp; stops...
            </div>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-border bg-surface px-4 py-2 text-[11px] text-muted">
        {Object.entries(TRAVEL_MODES).map(([key, info]) => (
          <span key={key} className="inline-flex items-center gap-1.5 font-medium">
            <span
              className="h-2 w-4 rounded-full"
              style={{ backgroundColor: info.color }}
            />
            {info.emoji} {info.label}
          </span>
        ))}
      </div>
    </div>
  );
}
