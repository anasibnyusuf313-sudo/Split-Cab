import { useEffect } from 'react';
import { MapContainer, TileLayer, CircleMarker, Polyline, Tooltip, useMapEvents, useMap } from 'react-leaflet';

function Clicks({ onPick }) {
  useMapEvents({ click: e => onPick && onPick({ lat: +e.latlng.lat.toFixed(5), lng: +e.latlng.lng.toFixed(5), label: 'Map point' }) });
  return null;
}
function Fit({ a, b, c }) {
  const map = useMap();
  useEffect(() => {
    if (!(a && b)) return;
    const pts = [a, b, c].filter(Boolean).map(p => [p.lat, p.lng]);
    map.fitBounds(pts, { padding: [40, 40] });
  }, [a?.lat, a?.lng, b?.lat, b?.lng, !!c]);
  return null;
}

function Follow({ p, enabled }) {
  const map = useMap();
  useEffect(() => { if (p && enabled) map.setView([p.lat, p.lng], Math.max(map.getZoom(), 14)); },
    [p?.lat, p?.lng, enabled]);
  return null;
}
export default function RideMap({ pickup, drop, onPick, car, carLabel = 'Driver', height = 320 }) {
  return (
    <MapContainer center={[22.5726, 88.3639]} zoom={12} style={{ height }} className="map">
      <TileLayer attribution="© OpenStreetMap contributors" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Clicks onPick={onPick} />
      <Fit a={pickup} b={drop} c={car} />
      <Follow p={car} enabled={!(pickup && drop)} />
      {pickup && <CircleMarker center={[pickup.lat, pickup.lng]} radius={10} pathOptions={{ color: '#1c2128', fillColor: '#ffc933', fillOpacity: 1 }} />}
      {drop && <CircleMarker center={[drop.lat, drop.lng]} radius={10} pathOptions={{ color: '#1c2128', fillColor: '#2563eb', fillOpacity: 1 }} />}
      {pickup && drop && <Polyline positions={[[pickup.lat, pickup.lng], [drop.lat, drop.lng]]} pathOptions={{ color: '#2563eb', dashArray: '6 8' }} />}
      {car && <CircleMarker center={[car.lat, car.lng]} radius={20} pathOptions={{ weight: 0, fillColor: '#16a34a', fillOpacity: 0.2 }} />}
      {car && (
        <CircleMarker center={[car.lat, car.lng]} radius={9} pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#16a34a', fillOpacity: 1 }}>
          <Tooltip permanent direction="top" offset={[0, -10]}>{carLabel}</Tooltip>
        </CircleMarker>
      )}
    </MapContainer>
  );
}