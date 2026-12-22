import 'maplibre-gl/dist/maplibre-gl.css';

import { type GeoJSONSource, Map, setWorkerUrl } from 'maplibre-gl';
import { useEffect, useMemo, useRef, useState } from 'react';

import { colors } from '@/theme';

import { boundsOf, dot, routeLine, type RunMapProps, STYLE, ZOOM } from './shape';

setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');

/** The browser version of the map, for looking at the app on a computer. */
export function RunMap({ points = [], here, follow, inset = { top: 0, bottom: 0 } }: RunMapProps) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<Map | null>(null);
  const line = useMemo(() => routeLine(points), [points]);

  useEffect(() => {
    const m = new Map({ container: box.current!, style: STYLE, attributionControl: { compact: true }, zoom: 2 });
    m.on('load', () => {
      const cap = { 'line-cap': 'round', 'line-join': 'round' } as const;
      for (const id of ['route', 'start', 'here']) m.addSource(id, { type: 'geojson', data: dot(null) });
      m.addLayer({ id: 'edge', source: 'route', type: 'line', layout: cap, paint: { 'line-color': colors.ground, 'line-width': 9 } });
      m.addLayer({ id: 'line', source: 'route', type: 'line', layout: cap, paint: { 'line-color': colors.bib, 'line-width': 5 } });
      m.addLayer({ id: 'start', source: 'start', type: 'circle', paint: { 'circle-radius': 6, 'circle-color': colors.good, 'circle-stroke-width': 3, 'circle-stroke-color': colors.ground } });
      m.addLayer({ id: 'here', source: 'here', type: 'circle', paint: { 'circle-radius': 8, 'circle-color': colors.bib, 'circle-stroke-width': 3, 'circle-stroke-color': colors.ink } });
      setMap(m);
    });
    return () => m.remove();
  }, []);

  useEffect(() => {
    if (!map) return;
    const put = (id: string, data: GeoJSON.GeoJSON) => map.getSource<GeoJSONSource>(id)?.setData(data);
    put('route', line);
    put('start', dot(follow ? null : points[0]));
    put('here', dot(follow ? here : points.at(-1)));
    const padding = { top: inset.top + 32, bottom: inset.bottom + 32, left: 32, right: 32 };
    if (follow && here) map.jumpTo({ center: [here.lon, here.lat], zoom: ZOOM, padding: { ...padding, left: 0, right: 0 } });
    const bounds = follow ? null : boundsOf(points);
    if (bounds) map.fitBounds(bounds, { padding, animate: false });
  }, [map, line, points, here, follow, inset.top, inset.bottom]);

  // Keep the map's credit above whatever covers its bottom edge.
  useEffect(() => {
    const credit = box.current?.querySelector<HTMLElement>('.maplibregl-ctrl-bottom-right');
    if (credit) credit.style.bottom = `${inset.bottom}px`;
  }, [map, inset.bottom]);

  return <div ref={box} style={{ position: 'absolute', inset: 0 }} />;
}
