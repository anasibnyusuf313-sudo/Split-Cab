import { useEffect } from 'react';
import { MapContainer, TileLayer, CircleMarker, Circle, Polyline, Tooltip, useMapEvents, useMap } from 'react-leaflet';
import type { LatLngPair, NearbyDriver, Place, Point } from './lib';

type MaybePoint = Point | null | undefined;

interface RideMapProps {
  pickup?: Place | null;
  drop?: Place | null;
  onPick?: (place: Place) => void;
  car?: Point | null;            // live cab position
  carLabel?: string;
  height?: number;
  drivers?: NearbyDriver[];      // drivers to choose from
  chosenId?: string | null;
  onDriver?: (driver: NearbyDriver) => void;
  route?: LatLngPair[];          // real road route
}

function Clicks({ onPick }: Pick<RideMapProps, 'onPick'>) {
  useMapEvents({ click: e => onPick && onPick({ lat: +e.latlng.lat.toFixed(5), lng: +e.latlng.lng.toFixed(5), label: 'Map point' }) });
  return null;
}
function Fit({ a, b, c }: { a: MaybePoint; b: MaybePoint; c: MaybePoint }) {
  const map = useMap();
  useEffect(() => {
    if (!(a && b)) return;
    const pts = [a, b, c].filter((p): p is Point => Boolean(p)).map((p): LatLngPair => [p.lat, p.lng]);
    map.fitBounds(pts, { padding: [40, 40] });
  }, [a?.lat, a?.lng, b?.lat, b?.lng, !!c]);
  return null;
}

function Follow({ p, enabled }: { p: MaybePoint; enabled: boolean }) {
  const map = useMap();
  useEffect(() => { if (p && enabled) map.setView([p.lat, p.lng], Math.max(map.getZoom(), 14)); },
    [p?.lat, p?.lng, enabled]);
  return null;
}

function Center({ p, enabled }: { p: MaybePoint; enabled: boolean }) {
  const map = useMap();
  useEffect(() => { if (p && enabled) map.setView([p.lat, p.lng], 13); }, [p?.lat, p?.lng, enabled]);
  return null;
}
export default function RideMap({ pickup, drop, onPick, car, carLabel = 'Driver', height = 320, drivers, chosenId, onDriver, route }: RideMapProps) {
  return (
    <MapContainer center={[22.5726, 88.3639]} zoom={12} style={{ height }} className="map">
      <TileLayer attribution="© OpenStreetMap contributors" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Clicks onPick={onPick} />
      <Fit a={pickup} b={drop} c={car} />
      <Follow p={car} enabled={!(pickup && drop)} />
      <Center p={pickup} enabled={!!drivers && !drop} />
      {pickup && <CircleMarker center={[pickup.lat, pickup.lng]} radius={10} pathOptions={{ color: '#1c2128', fillColor: '#ffc933', fillOpacity: 1 }} />}
      {drop && <CircleMarker center={[drop.lat, drop.lng]} radius={10} pathOptions={{ color: '#1c2128', fillColor: '#2563eb', fillOpacity: 1 }} />}
      {pickup && drop && !route && <Polyline positions={[[pickup.lat, pickup.lng], [drop.lat, drop.lng]]} pathOptions={{ color: '#2563eb', dashArray: '6 8' }} />}
      {route && <Polyline positions={route} pathOptions={{ color: '#2a63c9', weight: 5, opacity: 0.85 }} />}
      {drivers && pickup && <Circle center={[pickup.lat, pickup.lng]} radius={3000} pathOptions={{ color: '#f6b800', weight: 1, dashArray: '4 6', fillOpacity: 0.05 }} />}
      {(drivers || []).map(d => (
        <CircleMarker key={d.id} center={[d.lat, d.lng]} radius={d.id === chosenId ? 11 : 8} bubblingMouseEvents={false}
          pathOptions={{ color: '#14171c', weight: 2, fillColor: d.id === chosenId ? '#16a34a' : '#f6b800', fillOpacity: 1 }}
          eventHandlers={{ click: () => onDriver && onDriver(d) }}>
          <Tooltip direction="top" offset={[0, -8]}>{d.name} · {d.distanceKm} km</Tooltip>
        </CircleMarker>
      ))}
      {car && <CircleMarker center={[car.lat, car.lng]} radius={20} pathOptions={{ weight: 0, fillColor: '#16a34a', fillOpacity: 0.2 }} />}
      {car && (
        <CircleMarker center={[car.lat, car.lng]} radius={9} pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#16a34a', fillOpacity: 1 }}>
          <Tooltip permanent direction="top" offset={[0, -10]}>{carLabel}</Tooltip>
        </CircleMarker>
      )}
    </MapContainer>
  );
}
