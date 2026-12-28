const rad = d => d * Math.PI / 180;
// Straight-line distance x1.3 as a rough road factor (keeps the demo free of paid routing APIs).
const km = (a, b) => {
  const dLa = rad(b.lat - a.lat), dLo = rad(b.lng - a.lng);
  const x = Math.sin(dLa / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLo / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(x)) * 1.3;
};

// Real driving distance from the free OSRM service. Returns km, or null when it cannot be reached
// (the caller then falls back to straight line x 1.3, so booking never breaks).
async function road(a, b) {
  if (!a || !b) return null;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 4000);
  try {
    const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=false`, { signal: ctl.signal });
    const j = await res.json();
    const m = j.routes && j.routes[0] && j.routes[0].distance;
    return res.ok && m > 0 ? +(m / 1000).toFixed(1) : null;
  } catch { return null; } finally { clearTimeout(t); }
}
const fare = d => Math.round(30 + 12 * d); // base Rs.30 + Rs.12/km

// Recalculate route length, total fare and each passenger's share.
// Share is proportional to what each passenger would pay riding alone, so everyone saves.
function recalc(ride) {
  const n = ride.passengers.length;
  const dist = p => p.roadKm || km(p.pickup, p.drop); // real road distance when known
  ride.passengers.forEach(p => { p.soloFare = fare(dist(p)); });
  const longest = Math.max(...ride.passengers.map(dist));
  ride.distanceKm = +(longest * (1 + 0.1 * (n - 1))).toFixed(1); // +10% detour per extra rider
  ride.totalFare = n === 1 ? ride.passengers[0].soloFare : fare(ride.distanceKm);
  const sum = ride.passengers.reduce((a, p) => a + p.soloFare, 0);
  // Whole rupees that always add up to the cab total: round every share down, then give the
  // rupees left over to the riders who lost the most in the rounding.
  const exact = ride.passengers.map(p => ride.totalFare * p.soloFare / sum);
  ride.passengers.forEach((p, i) => { p.share = Math.floor(exact[i]); });
  const left = ride.totalFare - ride.passengers.reduce((a, p) => a + p.share, 0);
  exact.map((x, i) => ({ i, lost: x - Math.floor(x) })).sort((a, b) => b.lost - a.lost)
    .slice(0, left).forEach(({ i }) => { ride.passengers[i].share += 1; });
}
module.exports = { km, fare, recalc, road };