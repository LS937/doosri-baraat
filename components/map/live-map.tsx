"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MapLibreMap, Marker, StyleSpecification } from "maplibre-gl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

// MapLibre + Amazon Location, dark style (UI-HANDOFF.md section 5.8).
// Without a key the map still draws pins and routes on a plain dark ground,
// so pages work locally. Positions are straight lines between known places:
// we do not track volunteers live.

export type PinKind = "venue" | "shelter" | "vehicle";

export type MapPin = {
  id: string;
  kind: PinKind;
  lng: number;
  lat: number;
  /** Shelter: dashed outer ring when the location is approximate. */
  approx?: boolean;
  /** Shelter: ring turns green when food was received. */
  received?: boolean;
  /** Shelter: the one whose popup is open. */
  selected?: boolean;
  /** Vehicle icon. */
  vehicle?: "car" | "scooter" | "van";
  label?: string;
  /** Small text shown to the right of the pin ("Sector 19"). */
  caption?: string;
  onClick?: () => void;
};

/** full: desktop, compact: phone artboards, mini: the small plan map on /donate. */
export type PinSize = "full" | "compact" | "mini";

const SIZES: Record<PinSize, { dot: number; shelter: number; icon: number; house: number; offset: number }> = {
  full: { dot: 28, shelter: 36, icon: 14, house: 15, offset: 4 },
  compact: { dot: 24, shelter: 30, icon: 12, house: 13, offset: 3 },
  mini: { dot: 20, shelter: 24, icon: 11, house: 12, offset: 3 },
};

export type RouteState = "planned" | "moving" | "delivered" | "blocked";

export type MapRoute = {
  id: string;
  from: { lng: number; lat: number };
  to: { lng: number; lat: number };
  state: RouteState;
};

export type MapTag = { lng: number; lat: number; time: string; text: string };

/** A card that sits on the map next to a place and moves with it (the shelter popup). */
export type MapOverlay = { key: string; lng: number; lat: number; content: ReactNode };

const ROUTE_PAINT: Record<RouteState, { color: string; width: number; dash: number[] }> = {
  planned: { color: "#8F8F8F", width: 3, dash: [0.01, 2.7] },
  moving: { color: "#E5A54B", width: 4, dash: [1, 0] },
  delivered: { color: "#62C073", width: 4, dash: [1, 0] },
  blocked: { color: "#FF6166", width: 3, dash: [2, 2] },
};

const PLAIN_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: "ground", type: "background", paint: { "background-color": "#0A0A0A" } }],
};

const ICONS = {
  box: '<path d="M20.5 8 12 3.5 3.5 8v8L12 20.5l8.5-4.5z"/><path d="M3.5 8 12 12.5 20.5 8M12 12.5v8"/>',
  house: '<path d="M3.5 10.5 12 4l8.5 6.5V20h-17z"/>',
  car: '<path d="M4 16v-3.5L6 7h12l2 5.5V16z"/><path d="M4 12.5h16"/><circle cx="7.5" cy="16.5" r="1.6"/><circle cx="16.5" cy="16.5" r="1.6"/>',
  scooter: '<circle cx="6" cy="17" r="2.5"/><circle cx="18" cy="17" r="2.5"/><path d="M8.5 17h7l2-6h-4l-2-4H9"/><path d="M14 7h3"/>',
};

const iconSvg = (paths: string, size: number, color: string) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

/** Builds the pin's element. Sizes from the handoff; `compact` uses the phone artboards. */
function pinElement(pin: MapPin, size: PinSize) {
  const z = SIZES[size];
  const el = document.createElement(pin.onClick ? "button" : "div");
  // No inline `position`: MapLibre's own class makes the marker absolute,
  // which also anchors the caption below.
  const s = el.style;
  s.borderRadius = "50%";
  s.display = "grid";
  s.placeItems = "center";
  s.padding = "0";
  s.border = "0";
  if (pin.label) el.setAttribute("aria-label", pin.label);
  if (pin.onClick) {
    el.setAttribute("type", "button");
    s.cursor = "pointer";
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      pin.onClick?.();
    });
  } else {
    el.setAttribute("aria-hidden", "true");
  }
  if (pin.kind === "venue") {
    s.width = s.height = `${z.dot}px`;
    s.background = "#E5A54B";
    el.innerHTML = iconSvg(ICONS.box, z.icon, "#0A0A0A");
  } else if (pin.kind === "vehicle") {
    s.width = s.height = `${z.dot}px`;
    s.background = "#EDEDED";
    el.innerHTML = iconSvg(pin.vehicle === "scooter" ? ICONS.scooter : ICONS.car, z.icon + 1, "#0A0A0A");
  } else {
    const ring = pin.received ? "#62C073" : "#EDEDED";
    s.width = s.height = `${z.shelter}px`;
    s.background = pin.selected ? "#1F1F1F" : "#000";
    s.boxShadow = `0 0 0 ${pin.selected ? 2 : 1.5}px ${ring}`;
    s.transition = "box-shadow 300ms";
    if (pin.approx) {
      s.outline = "1px dashed #8F8F8F";
      s.outlineOffset = `${z.offset}px`;
    }
    el.innerHTML = iconSvg(ICONS.house, z.house, ring);
  }
  if (pin.caption) {
    const cap = document.createElement("span");
    cap.textContent = pin.caption;
    cap.style.cssText =
      "position:absolute;left:calc(100% + 8px);top:50%;transform:translateY(-50%);font-size:12px;line-height:16px;color:#A1A1A1;white-space:nowrap;text-shadow:0 1px 2px #000;pointer-events:none";
    el.append(cap);
  }
  return el;
}

function tagElement(tag: MapTag, compact: boolean) {
  const el = document.createElement("div");
  el.setAttribute("aria-hidden", "true");
  el.style.cssText = `display:flex;gap:6px;align-items:center;white-space:nowrap;height:${compact ? 24 : 28}px;padding:0 ${compact ? 8 : 10}px;border-radius:4px;background:#0A0A0A;box-shadow:var(--shadow-float);font-family:var(--font-mono);font-size:${compact ? 12 : 13}px;color:#EDEDED`;
  const time = document.createElement("span");
  time.textContent = tag.time;
  const text = document.createElement("span");
  text.textContent = tag.text;
  text.style.cssText = "font-family:var(--font-sans);color:#8F8F8F";
  el.append(time, text);
  return el;
}

const pinKey = (pins: MapPin[]) =>
  pins.map((p) => `${p.id}:${p.kind}:${p.lng}:${p.lat}:${p.approx}:${p.received}:${p.selected}:${p.vehicle}:${p.caption}`).join("|");

export function LiveMap({
  pins,
  routes,
  tag,
  styleUrl,
  padding = { top: 40, right: 40, bottom: 40, left: 40 },
  compact = false,
  mini = false,
  legend = false,
  attribution = "long",
  attributionBottom,
  overlay,
  onMapClick,
  className,
}: {
  pins: MapPin[];
  routes: MapRoute[];
  tag?: MapTag | null;
  overlay?: MapOverlay | null;
  /** A click on the map itself, not on a pin. */
  onMapClick?: () => void;
  styleUrl?: string | null;
  padding?: { top: number; right: number; bottom: number; left: number };
  compact?: boolean;
  /** Small pins for the plan map on /donate. */
  mini?: boolean;
  legend?: boolean;
  attribution?: "short" | "long";
  attributionBottom?: number;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const tagMarker = useRef<Marker | null>(null);
  const routeIds = useRef<Set<string>>(new Set());
  const [ready, setReady] = useState(false);
  const lib = useRef<typeof import("maplibre-gl") | null>(null);
  const fittedFor = useRef("");
  const size: PinSize = mini ? "mini" : compact ? "compact" : "full";

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const ml = await import("maplibre-gl");
      if (cancelled || !box.current) return;
      // MapLibre finds its worker next to its own file, which the bundler
      // moves. This reference makes the bundler copy the worker and give its URL.
      ml.setWorkerUrl(
        new URL("../../node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href,
      );
      lib.current = ml;
      const instance = new ml.Map({
        container: box.current,
        style: styleUrl ?? PLAIN_STYLE,
        center: [76.78, 30.735], // Chandigarh
        zoom: 12,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
      });
      instance.touchZoomRotate.disableRotation();
      instance.on("load", () => !cancelled && setReady(true));
      // A broken or refused style still leaves a usable dark map.
      instance.on("error", () => {
        if (!instance.isStyleLoaded()) instance.setStyle(PLAIN_STYLE);
      });
      map.current = instance;
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
  }, [styleUrl]);

  // Pins and the ETA tag.
  const pinsKey = pinKey(pins);
  useEffect(() => {
    const ml = lib.current;
    const m = map.current;
    if (!ready || !ml || !m) return;
    markers.current.forEach((marker) => marker.remove());
    markers.current = pins.map((pin) =>
      new ml.Marker({ element: pinElement(pin, size) }).setLngLat([pin.lng, pin.lat]).addTo(m),
    );
    // Fit once per set of places, so polling does not fight the user's panning.
    const places = `${pins.map((p) => `${p.id}:${p.lng}:${p.lat}`).join("|")}#${JSON.stringify(padding)}`;
    if (pins.length > 0 && fittedFor.current !== places) {
      fittedFor.current = places;
      const bounds = new ml.LngLatBounds();
      pins.forEach((p) => bounds.extend([p.lng, p.lat]));
      m.fitBounds(bounds, { padding, maxZoom: 14, duration: 0 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pinsKey stands for pins
  }, [ready, pinsKey, size, JSON.stringify(padding)]);

  const tagKey = tag ? `${tag.lng}:${tag.lat}:${tag.time}:${tag.text}` : "";
  useEffect(() => {
    const ml = lib.current;
    const m = map.current;
    tagMarker.current?.remove();
    tagMarker.current = null;
    if (!ready || !ml || !m || !tag) return;
    tagMarker.current = new ml.Marker({
      element: tagElement(tag, compact),
      anchor: "bottom",
      offset: [0, compact ? -22 : -28],
    })
      .setLngLat([tag.lng, tag.lat])
      .addTo(m);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tagKey stands for tag
  }, [ready, tagKey, compact]);

  // The overlay card: a marker whose element React fills through a portal.
  const [overlayEl, setOverlayEl] = useState<HTMLDivElement | null>(null);
  const overlayKey = overlay ? `${overlay.key}:${overlay.lng}:${overlay.lat}` : "";
  useEffect(() => {
    const ml = lib.current;
    const m = map.current;
    if (!ready || !ml || !m || !overlay) return;
    const el = document.createElement("div");
    el.style.zIndex = "5";
    const marker = new ml.Marker({ element: el, anchor: "top-left", offset: [24, 24] })
      .setLngLat([overlay.lng, overlay.lat])
      .addTo(m);
    setOverlayEl(el);
    return () => {
      marker.remove();
      setOverlayEl(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- overlayKey stands for overlay
  }, [ready, overlayKey]);

  const clickRef = useRef(onMapClick);
  useEffect(() => {
    clickRef.current = onMapClick;
  });
  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    const onClick = () => clickRef.current?.();
    m.on("click", onClick);
    return () => {
      m.off("click", onClick);
    };
  }, [ready]);

  // Routes: one layer each, so a colour change can transition over 300 ms.
  const routesKey = routes.map((r) => `${r.id}:${r.state}:${r.from.lng}:${r.from.lat}:${r.to.lng}:${r.to.lat}`).join("|");
  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    const wanted = new Set(routes.map((r) => r.id));
    for (const id of routeIds.current) {
      if (!wanted.has(id)) {
        if (m.getLayer(`route-${id}`)) m.removeLayer(`route-${id}`);
        if (m.getSource(`route-${id}`)) m.removeSource(`route-${id}`);
        routeIds.current.delete(id);
      }
    }
    for (const route of routes) {
      const data = {
        type: "Feature" as const,
        properties: {},
        geometry: {
          type: "LineString" as const,
          coordinates: [
            [route.from.lng, route.from.lat],
            [route.to.lng, route.to.lat],
          ],
        },
      };
      const paint = ROUTE_PAINT[route.state];
      const sourceId = `route-${route.id}`;
      const source = m.getSource(sourceId);
      if (source && "setData" in source) {
        (source as unknown as { setData: (d: unknown) => void }).setData(data);
        m.setPaintProperty(sourceId, "line-color", paint.color);
        m.setPaintProperty(sourceId, "line-width", paint.width);
        m.setPaintProperty(sourceId, "line-dasharray", paint.dash);
      } else {
        m.addSource(sourceId, { type: "geojson", data });
        m.addLayer({
          id: sourceId,
          type: "line",
          source: sourceId,
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": paint.color,
            "line-color-transition": { duration: 300, delay: 0 },
            "line-width": paint.width,
            "line-dasharray": paint.dash,
          },
        });
        routeIds.current.add(route.id);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- routesKey stands for routes
  }, [ready, routesKey]);

  return (
    <div className={cn("relative overflow-hidden bg-bg-100", className)}>
      {/* MapLibre makes its container position: relative, so size it directly. */}
      <div ref={box} className="!absolute inset-0 h-full w-full" />
      {legend && <MapLegend />}
      {overlay && overlayEl && createPortal(overlay.content, overlayEl)}
      <div
        className={cn(
          "pointer-events-none absolute text-text-300",
          attribution === "short" ? "right-2 text-[10px]" : "right-6 text-[11px]",
        )}
        style={{ bottom: attributionBottom ?? (attribution === "short" ? 8 : 12) }}
      >
        {attribution === "short"
          ? "© Amazon Location · © OpenStreetMap"
          : "© Amazon Location · © OpenStreetMap contributors"}
      </div>
    </div>
  );
}

/** compact: the control room's map panel (190 px, shorter words). */
export function MapLegend({ className, compact = false }: { className?: string; compact?: boolean }) {
  const row = "flex items-center gap-2.5";
  return (
    <div
      className={cn(
        "absolute flex flex-col gap-2 rounded-lg bg-bg-100 px-3.5 py-3 text-[12px] text-text-200 shadow-float",
        compact ? "right-3 bottom-7 w-[190px]" : "right-6 bottom-10 w-[200px]",
        className,
      )}
    >
      <div className="font-medium text-text-100">On the map</div>
      <div className={row}>
        <span className="size-3 rounded-full bg-marigold" />
        Pickup venue
      </div>
      <div className={row}>
        <span className="size-3 rounded-full shadow-[inset_0_0_0_1.5px_#EDEDED]" />
        {compact ? "Night shelter (approx. area)" : "Night shelter"}
      </div>
      <div className={row}>
        <span className="w-6 border-t-2 border-dotted border-text-300" />
        {compact ? "Planned" : "Planned route"}
      </div>
      <div className={row}>
        <span className="w-6 border-t-2 border-marigold" />
        On the way
      </div>
      <div className={row}>
        <span className="w-6 border-t-2 border-green" />
        Delivered
      </div>
    </div>
  );
}
