import { Camera, GeoJSONSource, Layer, Map } from '@maplibre/maplibre-react-native';
import { useMemo } from 'react';
import { StyleSheet } from 'react-native';

import { colors } from '@/theme';

import { boundsOf, dot, routeLine, type RunMapProps, STYLE, ZOOM } from './shape';

export function RunMap({ points = [], here, follow, inset = { top: 0, bottom: 0 } }: RunMapProps) {
  const line = useMemo(() => routeLine(points), [points]);
  const bounds = useMemo(() => (follow ? null : boundsOf(points)), [follow, points]);
  const padding = { top: inset.top + 32, bottom: inset.bottom + 32, left: 32, right: 32 };
  return (
    <Map
      style={StyleSheet.absoluteFill}
      mapStyle={STYLE}
      logo={false}
      attributionPosition={{ bottom: inset.bottom + 8, right: 8 }}
      compass={false}
      touchPitch={false}
      accessibilityLabel="Map">
      {follow && here && (
        <Camera center={[here.lon, here.lat]} zoom={ZOOM} padding={{ ...padding, left: 0, right: 0 }} duration={600} easing="ease" />
      )}
      {bounds && <Camera initialViewState={{ bounds, padding }} />}
      <GeoJSONSource id="route" data={line}>
        <Layer id="route-edge" type="line" paint={{ 'line-color': colors.ground, 'line-width': 9 }} layout={{ 'line-cap': 'round', 'line-join': 'round' }} />
        <Layer id="route-line" type="line" paint={{ 'line-color': colors.bib, 'line-width': 5 }} layout={{ 'line-cap': 'round', 'line-join': 'round' }} />
      </GeoJSONSource>
      <GeoJSONSource id="ends" data={dot(follow ? null : points[0])}>
        <Layer id="start-dot" type="circle" paint={{ 'circle-radius': 6, 'circle-color': colors.good, 'circle-stroke-width': 3, 'circle-stroke-color': colors.ground }} />
      </GeoJSONSource>
      <GeoJSONSource id="here" data={dot(follow ? here : points.at(-1))}>
        <Layer id="here-dot" type="circle" paint={{ 'circle-radius': 8, 'circle-color': colors.bib, 'circle-stroke-width': 3, 'circle-stroke-color': colors.ink }} />
      </GeoJSONSource>
    </Map>
  );
}
