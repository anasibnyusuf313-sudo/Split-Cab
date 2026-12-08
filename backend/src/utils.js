const rad = d => d * Math.PI / 180;
// Straight-line distance x1.3 as a rough road factor (keeps the demo free of paid routing APIs).
const km = (a, b) => {
  const dLa = rad(b.lat - a.lat), dLo = rad(b.lng - a.lng);
  const x = Math.sin(dLa / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLo / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(x)) * 1.3;
};
const fare = d => Math.round(30 + 12 * d); // base Rs.30 + Rs.12/km

// Recalculate route length, total fare and each passenger's share.
// Share is proportional to what each passenger would pay riding alone, so everyone saves.
function recalc(ride) {
  const n = ride.passengers.length;
  ride.passengers.forEach(p => { p.soloFare = fare(km(p.pickup, p.drop)); });
  const longest = Math.max(...ride.passengers.map(p => km(p.pickup, p.drop)));
  ride.distanceKm = +(longest * (1 + 0.1 * (n - 1))).toFixed(1); // +10% detour per extra rider
  ride.totalFare = fare(ride.distanceKm);
  const sum = ride.passengers.reduce((a, p) => a + p.soloFare, 0);
  ride.passengers.forEach(p => { p.share = Math.round(ride.totalFare * p.soloFare / sum); });
}
module.exports = { km, fare, recalc };
