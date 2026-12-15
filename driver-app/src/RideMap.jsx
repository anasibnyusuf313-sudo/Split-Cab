import { useEffect } from 'react';
import { MapContainer, TileLayer, CircleMarker, Polyline, useMapEvents, useMap } from 'react-leaflet';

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

export default function RideMap({ pickup, drop, onPick, height = 320 }) {
  return (
    <MapContainer center={[22.5726, 88.3639]} zoom={12} style={{ height }} className="map">
      <TileLayer attribution="© OpenStreetMap contributors" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Clicks onPick={onPick} />
      <Fit a={pickup} b={drop} c={car} />
      {pickup && <CircleMarker center={[pickup.lat, pickup.lng]} radius={10} pathOptions={{ color: '#1c2128', fillColor: '#ffc933', fillOpacity: 1 }} />}
      {drop && <CircleMarker center={[drop.lat, drop.lng]} radius={10} pathOptions={{ color: '#1c2128', fillColor: '#2563eb', fillOpacity: 1 }} />}
      {pickup && drop && <Polyline positions={[[pickup.lat, pickup.lng], [drop.lat, drop.lng]]} pathOptions={{ color: '#2563eb', dashArray: '6 8' }} />}
    </MapContainer>
  );
}
