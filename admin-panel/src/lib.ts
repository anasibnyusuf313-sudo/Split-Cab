import { useEffect, useRef } from 'react';

// ---------- Shared types ----------
export type Role = 'passenger' | 'driver' | 'admin';
export type Gender = 'female' | 'male' | 'other';
export const GENDERS: [Gender, string][] = [['female', 'Woman'], ['male', 'Man'], ['other', 'Other or prefer not to say']];
export interface Point { lat: number; lng: number }
export interface Place extends Point { label: string }
export interface Vehicle { model?: string; plate?: string; seats?: number }

// The logged-in user, as the backend sends it
export interface User {
  id: string;
  name: string;
  phone: string;
  role: Role;
  approved?: boolean;
  online?: boolean;
  vehicle?: Vehicle;
  rating?: number;
  gender?: Gender; // passengers only; missing until they answer
}
export interface Session { token: string; user: User }

// One driver from the "drivers within 3 km" list
export interface NearbyDriver extends Point {
  id: string;
  name: string;
  distanceKm: number;
  vehicle?: Vehicle;
  rating?: number;
  ratingCount?: number;
}

// ---------- Rides ----------
export type RideStatus = 'requested' | 'accepted' | 'started' | 'completed' | 'cancelled';
export type RideType = 'normal' | 'shared';
export interface Person { _id: string; name: string; phone?: string; rating?: number }
export interface CarPosition extends Point { at?: string; name?: string }
export interface Driver extends Person { vehicle?: Vehicle; location?: CarPosition }
export interface RidePassenger { _id: string; user: Person; pickup: Place; drop: Place; soloFare: number; share: number; paid: boolean }
export interface Rating { from: string; to: string; stars: number; comment?: string }
export interface Sos { at?: string; by?: Person | null; handledAt?: string }
export interface Ride {
  _id: string;
  type: RideType;
  womenOnly?: boolean;
  status: RideStatus;
  driver: Driver | null;
  requestedDriver: Person | null; // the driver the passenger chose
  chosenSecondsLeft?: number;     // how long that driver still has to accept (only from /rides/mine)
  passengers: RidePassenger[];
  pickup: Place;
  drop: Place;
  time: string;
  distanceKm: number;
  totalFare: number;
  ratings?: Rating[];
  sos?: Sos;
}

export type LatLngPair = [number, number]; // Leaflet's order: latitude, then longitude
export interface RoadRoute { km: number; mins: number; points: LatLngPair[] }
interface ApiOptions { method?: string; body?: unknown }
// The part of the OSRM reply that we use (it sends longitude first)
interface OsrmReply { routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[] }

export const API: string = import.meta.env.VITE_API || 'http://localhost:5000/api';
const KEY = 'smartcab-' + location.port; // each app keeps its own login
export const session = {
  get: (): Session | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; } },
  set: (v: Session) => localStorage.setItem(KEY, JSON.stringify(v)),
  clear: () => localStorage.removeItem(KEY)
};

// Say what the reply looks like when you call it, for example api<Session>('/auth/login', ...)
export async function api<T = any>(path: string, { method = 'GET', body }: ApiOptions = {}): Promise<T> {
  const token = session.get()?.token;
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

const rad = (d: number) => d * Math.PI / 180;
export const km = (a: Point, b: Point): number => {
  const dLa = rad(b.lat - a.lat), dLo = rad(b.lng - a.lng);
  const x = Math.sin(dLa / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLo / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(x)) * 1.3;
};
export const fare = (d: number): number => Math.round(30 + 12 * d);

// Real driving route from the free OSRM service; null when unreachable (callers fall back to the estimate).
export async function route(a: Point, b: Point): Promise<RoadRoute | null> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 6000);
  try {
    const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=full&geometries=geojson`, { signal: ctl.signal });
    const j: OsrmReply = await res.json();
    const x = j.routes && j.routes[0];
    if (!res.ok || !x) return null;
    return { km: +(x.distance / 1000).toFixed(1), mins: Math.max(1, Math.round(x.duration / 60)), points: x.geometry.coordinates.map(([lng, lat]): LatLngPair => [lat, lng]) };
  } catch { return null; } finally { clearTimeout(t); }
}
export const rupee = (n?: number | null): string => '₹' + (n ?? 0);

export const PLACES: Place[] = [
  { label: 'Esplanade', lat: 22.5646, lng: 88.3510 },
  { label: 'Park Street', lat: 22.5535, lng: 88.3520 },
  { label: 'Howrah Station', lat: 22.5839, lng: 88.3425 },
  { label: 'Salt Lake Sector V', lat: 22.5736, lng: 88.4339 },
  { label: 'Dum Dum Airport', lat: 22.6547, lng: 88.4467 },
  { label: 'Garia', lat: 22.4640, lng: 88.3870 }
];

export function usePoll(fn: () => unknown, ms = 3000) {
  const f = useRef(fn); f.current = fn;
  useEffect(() => {
    const run = () => Promise.resolve(f.current()).catch(() => {});
    run();
    const i = setInterval(run, ms);
    return () => clearInterval(i);
  }, [ms]);
}
