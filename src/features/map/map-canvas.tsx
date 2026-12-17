"use dom";

import "maplibre-gl/dist/maplibre-gl.css";
import { IS_DOM } from "expo/dom";
import type MapLibreGL from "maplibre-gl";
import type { Map as MapLibre } from "maplibre-gl";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import { colors, tints } from "@/ui/theme";

import { LITERARY_SOURCE, MAPLIBRE_SCRIPT, mapStyle, PLACES_SOURCE, START_VIEW } from "./map-style";
import { polygonAt } from "./geometry";
import { markerSvg, placeBadgeSvg } from "./markers";
import { useMapFocus } from "./map-camera";
import type { LatLng, LiteraryPlace, MapFocus, MapItem } from "./types";

type Lib = typeof MapLibreGL;
let loading: Promise<Lib> | null = null;

// Adds the pinned map library script once and resolves with the global it defines.
function loadMapLibre(): Promise<Lib> {
  const global = window as unknown as { maplibregl?: Lib };
  if (global.maplibregl) return Promise.resolve(global.maplibregl);
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = MAPLIBRE_SCRIPT.src;
    script.integrity = MAPLIBRE_SCRIPT.integrity;
    script.crossOrigin = "anonymous";
    script.onload = () => (global.maplibregl ? resolve(global.maplibregl) : reject(new Error("map library missing")));
    script.onerror = () => {
      loading = null;
      reject(new Error("The map could not load. Check the connection and open it again."));
    };
    document.head.appendChild(script);
  });
  return loading;
}

// Fills the buildings that hold a bookshop, library or café. The tiles do not link a place to its building, so each
// place on screen is looked up: the building drawn under its point. Only what is loaded is found.
// shortcut: a building cut by a tile edge is filled in parts, and a place whose point is off its building is not; good enough until the map is slow or wrong in practice.
function highlightBuildings(m: MapLibre, places: LiteraryPlace[]) {
  const source = m.getSource(LITERARY_SOURCE) as MapLibreGL.GeoJSONSource | undefined;
  if (!source || m.getZoom() < 13) return source?.setData({ type: "FeatureCollection", features: [] });
  const found = new Map<string, { type: "Feature"; geometry: object; properties: { kind: string } }>();
  const view = m.getBounds();
  for (const place of places) {
    if (!view.contains([place.lng, place.lat])) continue;
    const building = m.queryRenderedFeatures(m.project([place.lng, place.lat]), { layers: ["building"] })[0];
    const geometry = building && polygonAt(building.geometry, [place.lng, place.lat]);
    if (geometry) found.set(JSON.stringify(geometry), { type: "Feature", geometry, properties: { kind: place.kind === "cafe" ? "cafe" : "book" } });
  }
  const features = [...found.values()];
  // Setting the same data again would draw again and fire "idle" again, for ever.
  const key = JSON.stringify(features);
  if (key !== (m as unknown as { literaryKey?: string }).literaryKey) {
    (m as unknown as { literaryKey?: string }).literaryKey = key;
    source.setData({ type: "FeatureCollection", features });
  }
}

type Props = {
  items: MapItem[];
  selectedId: string | null;
  // Place mode: a fixed pin at the centre; onCenter reports where it sits after each move.
  picking: boolean;
  me: LatLng | null;
  // Bookshops, libraries and cafés (literary_places), drawn with their own badge from a wide view on.
  places: LiteraryPlace[];
  // The reader's photo, or their generated avatar, shown in the drop above their position.
  avatar?: { uri: string | null; tint: string; generated: boolean } | null;
  focus: MapFocus | null;
  // The place the person searched for: marked with a large gold pin and its name, so it stands out from the events.
  found?: (LatLng & { name: string }) | null;
  onSelect: (id: string | null) => Promise<void>;
  onCenter: (center: LatLng) => Promise<void>;
  // The map has drawn, or could not load: the screen may take its loading picture away.
  onReady: () => Promise<void>;
  dom?: import("expo/dom").DOMProps;
};

// The one map of Lisette (design §4, approach A): maplibre-gl, inline on web and in a WebView on Android.
export default function MapCanvas({ items, selectedId, picking, me, places, avatar, focus, found, onSelect, onCenter, onReady }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre | null>(null);
  const fitted = useRef(false);
  const placesRef = useRef(places);
  const lib = useRef<Lib | null>(null);
  // Set once the library and the map exist, so the effects below run again with them.
  const [ready, setReady] = useState(false);
  const select = useEffectEvent((id: string | null) => void onSelect(id));
  const moved = useEffectEvent((center: LatLng) => {
    if (picking) void onCenter(center);
  });

  const loaded = useEffectEvent(() => void onReady());
  // A tap on a bookshop, library or café names it, with its address, in a small popup; elsewhere it clears the
  // selection, or moves the pin.
  const tapped = useEffectEvent((at: LatLng, place?: { name: string; address?: string }) => {
    if (picking) return void map.current?.jumpTo({ center: [at.lng, at.lat] });
    select(null);
    if (!place || !map.current || !lib.current) return;
    const box = document.createElement("div");
    box.style.cssText = `color:${colors.ink};font:14px sans-serif`;
    const name = document.createElement("strong");
    name.textContent = place.name;
    box.append(name);
    if (place.address) box.append(document.createElement("br"), place.address);
    new lib.current.Popup({ closeButton: false, offset: 14 }).setLngLat([at.lng, at.lat]).setDOMContent(box).addTo(map.current);
  });

  useEffect(() => {
    let m: MapLibre | null = null;
    let gone = false;
    const fail = (error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`map: ${message}`);
      // Shown instead of a blank area, for example when this WebView has no WebGL or no connection.
      if (container.current) container.current.textContent = message;
      loaded();
    };
    loadMapLibre()
      .then((maplibregl) => {
        if (gone || !container.current) return;
        lib.current = maplibregl;
        const self = (m = new maplibregl.Map({
          container: container.current,
          style: mapStyle(),
          center: START_VIEW.center,
          zoom: START_VIEW.zoom,
          attributionControl: { compact: true },
          dragRotate: false,
          touchPitch: false,
        }));
        m.touchZoomRotate.disableRotation();
        // Without a listener MapLibre logs the raw error object, which reaches the native console as "null".
        m.on("error", (event) => console.error(`map: ${event.error?.message ?? String(event.error)}`));
        // Placing: a tap moves the pin there, like dragging the map under it.
        m.on("click", (event) => {
          const place = self.queryRenderedFeatures(event.point, { layers: ["poi"] })[0]?.properties;
          tapped({ lat: event.lngLat.lat, lng: event.lngLat.lng }, typeof place?.name === "string" ? { name: place.name, address: place.address || undefined } : undefined);
        });
        m.on("mousemove", "poi", () => (self.getCanvas().style.cursor = "pointer"));
        m.on("mouseleave", "poi", () => (self.getCanvas().style.cursor = ""));
        m.once("load", loaded);
        // The badges of the literary places are drawn from SVG when the style first asks for them.
        m.on("styleimagemissing", (event) => {
          const kind = event.id === "place-book" ? "book" : event.id === "place-cafe" ? "cafe" : null;
          if (!kind) return;
          const image = new Image(64, 64);
          image.onload = () => !self.hasImage(event.id) && self.addImage(event.id, image, { pixelRatio: 2 });
          image.src = `data:image/svg+xml;utf8,${encodeURIComponent(placeBadgeSvg(kind))}`;
        });
        m.on("idle", () => highlightBuildings(self, placesRef.current));
        m.on("moveend", () => {
          const c = self.getCenter();
          moved({ lat: c.lat, lng: c.lng });
        });
        map.current = m;
        setReady(true);
      })
      .catch(fail);
    return () => {
      gone = true;
      m?.remove();
    };
  }, []);

  // The map draws the places from this source; the buildings under them are filled when the map next rests.
  useEffect(() => {
    placesRef.current = places;
    const source = map.current?.getSource(PLACES_SOURCE) as MapLibreGL.GeoJSONSource | undefined;
    source?.setData({
      type: "FeatureCollection",
      features: places.map((p) => ({ type: "Feature", geometry: { type: "Point", coordinates: [p.lng, p.lat] }, properties: { id: p.id, name: p.name, kind: p.kind, address: p.address } })),
    });
  }, [places, ready]);

  // shortcut: HTML markers, switch to a symbol layer with clustering if a city has more than about 300 items
  useEffect(() => {
    const m = map.current;
    const L = lib.current;
    if (!m || !L) return;
    const markers = items.map((item) => {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-label", `${item.title}, ${item.creatorName}`);
      button.style.cssText = "background:none;border:0;padding:0;cursor:pointer;line-height:0";
      button.innerHTML = markerSvg(item, item.id === selectedId);
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        select(item.id);
      });
      return new L.Marker({ element: button, anchor: item.kind === "event" && item.id !== selectedId ? "bottom" : "center" })
        .setLngLat([item.lng, item.lat])
        .addTo(m);
    });
    return () => markers.forEach((marker) => marker.remove());
  }, [items, selectedId, ready]);

  // Show every item once, unless the screen asked to look at one place.
  useEffect(() => {
    const m = map.current;
    if (!m || !lib.current || fitted.current) return;
    if (focus) {
      fitted.current = true;
      return;
    }
    if (items.length === 0) return;
    fitted.current = true;
    const bounds = new lib.current.LngLatBounds();
    items.forEach((item) => bounds.extend([item.lng, item.lat]));
    m.fitBounds(bounds, { padding: 48, maxZoom: 13, duration: 0 });
  }, [items, focus, ready]);

  useMapFocus(map, focus, ready);

  useEffect(() => {
    const m = map.current;
    const L = lib.current;
    if (!m || !L || !found) return;
    const box = document.createElement("div");
    box.setAttribute("aria-hidden", "true");
    box.style.cssText = "display:flex;flex-direction:column;align-items:center;pointer-events:none";
    // The name comes from a place search, so it is set as text, never as markup.
    const label = document.createElement("div");
    label.textContent = found.name;
    label.style.cssText = `max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:5px 12px;margin-bottom:2px;border-radius:14px;background:${colors.burgundy};color:${colors.onBurgundy};font:600 13px sans-serif;box-shadow:0 2px 6px ${colors.shadow}`;
    const pin = document.createElement("div");
    pin.style.lineHeight = "0";
    pin.innerHTML =
      `<svg xmlns="http://www.w3.org/2000/svg" width="52" height="52" viewBox="0 0 24 24"><ellipse cx="12" cy="21.2" rx="6" ry="2" fill="${colors.burgundy}" opacity="0.3"/>` +
      `<path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z" fill="${colors.gold}" stroke="${colors.burgundy}" stroke-width="1.5" stroke-linejoin="round"/><circle cx="12" cy="9.5" r="2.8" fill="${colors.burgundy}"/></svg>`;
    box.append(label, pin);
    const marker = new L.Marker({ element: box, anchor: "bottom" }).setLngLat([found.lng, found.lat]).addTo(m);
    return () => void marker.remove();
  }, [found, ready]);

  // Report the starting centre too, so "Put it here" works without moving the map.
  useEffect(() => {
    const m = map.current;
    if (!picking || !m) return;
    const c = m.getCenter();
    void onCenter({ lat: c.lat, lng: c.lng });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picking, ready]);

  useEffect(() => {
    const m = map.current;
    const L = lib.current;
    if (!m || !L || !me) return;
    // A burgundy dot on the spot, with a drop above it that holds the reader's photo.
    const pin = document.createElement("div");
    pin.setAttribute("aria-hidden", "true");
    pin.style.cssText = "display:flex;flex-direction:column;align-items:center;pointer-events:none";
    // The generated avatar is drawn 1.7 times the circle, with the mascot's face (centre of the 120-unit drawing) in the middle.
    const fit = avatar?.generated ? "width:170%;max-width:none;height:auto;margin:-20% 0 0 -35%" : "width:100%;height:100%;object-fit:cover";
    const photo = avatar?.uri ? `<img src="${avatar.uri.startsWith("data:") ? avatar.uri : encodeURI(avatar.uri)}" alt="" style="display:block;${fit}"/>` : "";
    pin.innerHTML =
      `<div style="width:44px;height:44px;border-radius:50%;overflow:hidden;box-sizing:border-box;background:${avatar?.tint ?? tints[0]};border:3px solid ${colors.burgundy};box-shadow:0 2px 6px ${colors.shadow}">${photo}</div>` +
      `<div style="width:0;height:0;margin-top:-1px;border-left:7px solid transparent;border-right:7px solid transparent;border-top:9px solid ${colors.burgundy}"></div>` +
      `<div style="width:14px;height:14px;box-sizing:border-box;border-radius:50%;background:${colors.burgundy};border:2px solid ${colors.paper};box-shadow:0 1px 3px ${colors.shadow}"></div>`;
    // The anchor is the bottom of the dot; the offset moves it down by the dot's radius so its centre is the position.
    const marker = new L.Marker({ element: pin, anchor: "bottom", offset: [0, 7] }).setLngLat([me.lng, me.lat]).addTo(m);
    return () => void marker.remove();
  }, [me, avatar, ready]);

  return (
    // In the WebView the page has no height of its own, so the map takes the whole viewport; on web it fills its parent.
    <div style={{ ...(IS_DOM ? { position: "fixed", inset: 0 } : { position: "relative", width: "100%", height: "100%" }), background: colors.paper }}>
      <div ref={container} style={{ position: "absolute", inset: 0, color: colors.inkMuted, fontFamily: "sans-serif" }} />
      {picking ? (
        <div aria-hidden="true" style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -100%)", pointerEvents: "none", lineHeight: 0 }}>
          <svg width="40" height="40" viewBox="0 0 24 24">
            <path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z" fill={colors.burgundy} stroke={colors.paper} strokeWidth="1.5" />
            <circle cx="12" cy="9.5" r="2.5" fill={colors.paper} />
          </svg>
        </div>
      ) : null}
    </div>
  );
}
