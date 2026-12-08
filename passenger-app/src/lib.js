import { useEffect, useRef } from 'react';

export const API = import.meta.env.VITE_API || 'http://localhost:5000/api';
const KEY = 'smartcab-' + location.port; // each app keeps its own login
export const session = {
  get: () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } },
  set: v => localStorage.setItem(KEY, JSON.stringify(v)),
  clear: () => localStorage.removeItem(KEY)
};

export async function api(path, { method = 'GET', body } = {}) {
  const token = session.get()?.token;
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: body && JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

const rad = d => d * Math.PI / 180;
export const km = (a, b) => {
  const dLa = rad(b.lat - a.lat), dLo = rad(b.lng - a.lng);
  const x = Math.sin(dLa / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLo / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(x)) * 1.3;
};
export const fare = d => Math.round(30 + 12 * d);
export const rupee = n => '₹' + (n ?? 0);

export const PLACES = [
  { label: 'Esplanade', lat: 22.5646, lng: 88.3510 },
  { label: 'Park Street', lat: 22.5535, lng: 88.3520 },
  { label: 'Howrah Station', lat: 22.5839, lng: 88.3425 },
  { label: 'Salt Lake Sector V', lat: 22.5736, lng: 88.4339 },
  { label: 'Dum Dum Airport', lat: 22.6547, lng: 88.4467 },
  { label: 'Garia', lat: 22.4640, lng: 88.3870 }
];

export function usePoll(fn, ms = 3000) {
  const f = useRef(fn); f.current = fn;
  useEffect(() => {
    const run = () => Promise.resolve(f.current()).catch(() => {});
    run();
    const i = setInterval(run, ms);
    return () => clearInterval(i);
  }, [ms]);
}
