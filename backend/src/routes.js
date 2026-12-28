const r = require('express').Router();
const jwt = require('jsonwebtoken'), bcrypt = require('bcryptjs');
const { User, Ride } = require('./models');
const { km, recalc, road } = require('./utils');

const Razorpay = require('razorpay');
const crypto = require('crypto');
const rzp = () => new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });

const SECRET = process.env.JWT_SECRET || 'dev-secret';
const DEFAULT_SEATS = 4;
const seatsOf = ride => ride.driver?.vehicle?.seats || DEFAULT_SEATS;
const same = (a, b) => String(a?._id || a) === String(b?._id || b);

const h = f => (q, s) => f(q, s).catch(e => s.status(400).json({ error: e.message }));
const auth = (...roles) => async (q, s, next) => {
  try {
    const { id } = jwt.verify((q.headers.authorization || '').replace('Bearer ', ''), SECRET);
    q.user = await User.findById(id);
    if (!q.user || (roles.length && !roles.includes(q.user.role))) return s.status(403).json({ error: 'Not allowed' });
    next();
  } catch { s.status(401).json({ error: 'Please log in' }); }
};
const pub = u => ({ id: u._id, name: u.name, phone: u.phone, role: u.role, approved: u.approved, online: u.online, vehicle: u.vehicle, rating: u.rating, gender: u.gender });
const sign = u => ({ token: jwt.sign({ id: u._id }, SECRET, { expiresIn: '7d' }), user: pub(u) });
const pop = q => q.populate('driver', 'name phone vehicle rating').populate('requestedDriver', 'name').populate('passengers.user', 'name phone rating');
const ACTIVE = ['requested', 'accepted', 'started'];
const NEAR_KM = 3;
const GENDERS = ['female', 'male', 'other'];
const isWoman = u => u.gender === 'female';
const OPEN_SOS = { 'sos.at': { $ne: null }, 'sos.handledAt': null };

// A chosen driver has 2 minutes to accept. After that the ride is open to every driver.
// This is worked out from the ride's age whenever it is read, so no timer has to keep running on the server.
const CHOSEN_MS = 2 * 60000;
const chosenMsLeft = ride => (ride.requestedDriver ? Math.max(0, +ride.createdAt + CHOSEN_MS - Date.now()) : 0);

// ---------- Auth ----------
r.post('/auth/register', h(async (q, s) => {
  const { name, phone, password, role, vehicle, gender } = q.body;
  if (!name || !phone || !password) throw new Error('Name, phone and password are required');
  if (!['passenger', 'driver'].includes(role)) throw new Error('Invalid role');
  if (gender && !GENDERS.includes(gender)) throw new Error('Choose a gender from the list');
  if (await User.findOne({ phone })) throw new Error('This phone number is already registered');
  const u = await User.create({ name, phone, password: await bcrypt.hash(password, 8), role, approved: role !== 'driver', vehicle, gender: role === 'passenger' && gender ? gender : undefined });
  s.json(sign(u));
}));
r.post('/auth/login', h(async (q, s) => {
  const u = await User.findOne({ phone: q.body.phone });
  if (!u || !(await bcrypt.compare(q.body.password || '', u.password))) throw new Error('Wrong phone or password');
  s.json(sign(u));
}));
r.get('/me', auth(), (q, s) => s.json(pub(q.user)));
// Accounts made before the gender question can answer it once. After that only the admin can change it,
// so nobody can switch back and forth to get into women-only rides.
r.patch('/me/gender', auth('passenger'), h(async (q, s) => {
  if (!GENDERS.includes(q.body.gender)) throw new Error('Choose a gender from the list');
  const u = await User.findOneAndUpdate({ _id: q.user._id, gender: null }, { gender: q.body.gender }, { new: true });
  if (!u) throw new Error('Your gender is already saved. Ask the admin if it needs to be corrected.');
  s.json(pub(u));
}));

// ---------- Passenger ----------
r.post('/rides', auth('passenger'), h(async (q, s) => {
  const { type, pickup, drop, time, driverId } = q.body;
  const womenOnly = type === 'shared' && q.body.womenOnly === true;
  if (womenOnly && !isWoman(q.user)) throw new Error('Only women can start a women-only ride');
  if (!pickup || !drop) throw new Error('Choose a pickup and a drop point');
  if (await Ride.findOne({ 'passengers.user': q.user._id, status: { $in: ACTIVE } })) throw new Error('You already have an active ride');
  let requestedDriver = null;
  if (driverId) {
    const d = await User.findOne({ _id: driverId, role: 'driver', approved: true, online: true });
    if (!d || !d.location || d.location.lat == null || km(d.location, pickup) > NEAR_KM) throw new Error('That driver is no longer available near you. Please choose another.');
    if (await Ride.findOne({ driver: d._id, status: { $in: ['accepted', 'started'] } })) throw new Error('That driver just took another ride. Please choose another.');
    requestedDriver = d._id;
  }
  const ride = new Ride({ type, womenOnly, pickup, drop, requestedDriver, time: time ? new Date(time) : new Date(), passengers: [{ user: q.user._id, pickup, drop, roadKm: (await road(pickup, drop)) || undefined }] });
  recalc(ride);
  await ride.save();
  s.json(ride);
}));

// Online drivers within 3 km of a point, nearest first (for the passenger to choose from)
r.get('/drivers/nearby', auth('passenger'), h(async (q, s) => {
  const p = { lat: +q.query.lat, lng: +q.query.lng };
  if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) throw new Error('Choose a pickup first');
  const drivers = await User.find({ role: 'driver', approved: true, online: true, 'location.lat': { $ne: null } }).select('name vehicle rating ratingCount location');
  const busy = (await Ride.find({ status: { $in: ['accepted', 'started'] }, driver: { $in: drivers.map(d => d._id) } }).select('driver')).map(x => String(x.driver));
  s.json(drivers
    .filter(d => !busy.includes(String(d._id)))
    .map(d => ({ id: d._id, name: d.name, vehicle: d.vehicle, rating: d.rating, ratingCount: d.ratingCount, lat: d.location.lat, lng: d.location.lng, distanceKm: Math.round(km(d.location, p) * 10) / 10 }))
    .filter(d => d.distanceKm <= NEAR_KM)
    .sort((a, b) => a.distanceKm - b.distanceKm));
}));

// Shared-ride matching: pickups close, drops close, times within 15 min, seat free.
// Women-only rides are left out for everyone else. A woman can also ask for women-only rides alone.
r.get('/rides/matches', auth('passenger'), h(async (q, s) => {
  const p = { lat: +q.query.pLat, lng: +q.query.pLng }, d = { lat: +q.query.dLat, lng: +q.query.dLng };
  const t = new Date(q.query.time || Date.now());
  const onlyWomen = q.query.womenOnly === 'true';
  const rides = await pop(Ride.find({ type: 'shared', status: { $in: ['requested', 'accepted'] } }));
  s.json(rides.filter(x =>
    x.passengers.length < seatsOf(x) &&
    (x.womenOnly ? isWoman(q.user) : !onlyWomen) &&
    !x.passengers.some(y => same(y.user, q.user)) &&
    km(x.pickup, p) <= 3 && km(x.drop, d) <= 3 &&
    Math.abs(x.time - t) <= 15 * 60000));
}));

r.post('/rides/:id/join', auth('passenger'), h(async (q, s) => {
  const ride = await Ride.findById(q.params.id).populate('driver');
  if (!ride || ride.type !== 'shared' || !['requested', 'accepted'].includes(ride.status)) throw new Error('This ride is no longer available');
  if (ride.womenOnly && !isWoman(q.user)) throw new Error('This ride is for women only');
  if (ride.passengers.length >= seatsOf(ride)) throw new Error('No seats left');
  if (await Ride.findOne({ 'passengers.user': q.user._id, status: { $in: ACTIVE } })) throw new Error('You already have an active ride');
  ride.passengers.push({ user: q.user._id, pickup: q.body.pickup, drop: q.body.drop, roadKm: (await road(q.body.pickup, q.body.drop)) || undefined });
  recalc(ride);
  await ride.save();
  s.json({ ok: true });
}));

r.get('/rides/mine', auth('passenger'), h(async (q, s) =>
  s.json((await pop(Ride.find({ 'passengers.user': q.user._id }).sort('-createdAt')))
    .map(x => ({ ...x.toJSON(), chosenSecondsLeft: Math.ceil(chosenMsLeft(x) / 1000) })))));

// A rider's receipt for a completed ride: every share, how it was worked out, and who has paid
r.get('/rides/:id/receipt', auth('passenger'), h(async (q, s) => {
  const ride = await Ride.findOne({ _id: q.params.id, 'passengers.user': q.user._id, status: 'completed' })
    .select('+passengers.paymentId').populate('driver', 'name vehicle').populate('passengers.user', 'name');
  if (!ride) throw new Error('A receipt is ready once the ride is completed');
  s.json({
    id: ride._id, type: ride.type, womenOnly: ride.womenOnly, time: ride.time, completedAt: ride.completedAt,
    driver: ride.driver && { name: ride.driver.name, model: ride.driver.vehicle?.model, plate: ride.driver.vehicle?.plate },
    distanceKm: ride.distanceKm, totalFare: ride.totalFare,
    riders: ride.passengers.map(p => {
      const you = same(p.user, q.user);
      return { you, name: p.user?.name || 'Passenger', pickup: p.pickup?.label, drop: p.drop?.label, soloFare: p.soloFare, share: p.share,
        paid: p.paid, ...(you && { paidAt: p.paidAt, paymentId: p.paymentId }) };
    })
  });
}));

// ---- Safety: share a live trip link, and SOS ----
r.post('/rides/:id/share', auth('passenger'), h(async (q, s) => {
  const ride = await Ride.findOne({ _id: q.params.id, 'passengers.user': q.user._id, status: { $in: ACTIVE } });
  if (!ride) throw new Error('Only an active ride can be shared');
  if (!ride.shareToken) { ride.shareToken = crypto.randomBytes(12).toString('hex'); await ride.save(); }
  s.json({ token: ride.shareToken });
}));
// Public: anyone with the link sees the trip, the driver and the cab's position. No phone numbers or rider names.
r.get('/track/:token', h(async (q, s) => {
  const ride = await Ride.findOne({ shareToken: String(q.params.token) }).populate('driver', 'name vehicle location');
  if (!ride) return s.status(404).json({ error: 'This trip link is not active' });
  const live = ['accepted', 'started'].includes(ride.status);
  const d = ride.driver, loc = d && d.location;
  s.json({
    status: ride.status, pickup: ride.pickup, drop: ride.drop, sos: !!(ride.sos && ride.sos.at),
    driver: d ? { name: d.name, model: d.vehicle && d.vehicle.model, plate: d.vehicle && d.vehicle.plate } : null,
    car: live && loc && loc.lat != null ? { lat: loc.lat, lng: loc.lng, at: loc.at, name: d.name } : null
  });
}));
r.post('/rides/:id/sos', auth('passenger'), h(async (q, s) => {
  const ride = await Ride.findOne({ _id: q.params.id, 'passengers.user': q.user._id, status: { $in: ACTIVE } });
  if (!ride) throw new Error('SOS works only during an active ride');
  ride.sos = { at: new Date(), by: q.user._id };
  await ride.save();
  s.json({ ok: true });
}));

r.post('/rides/:id/cancel', auth('passenger'), h(async (q, s) => {
  const ride = await Ride.findById(q.params.id);
  if (!ride || ['started', 'completed', 'cancelled'].includes(ride.status)) throw new Error('This ride can no longer be cancelled');
  ride.passengers = ride.passengers.filter(x => !same(x.user, q.user));
  if (!ride.passengers.length) ride.status = 'cancelled'; else recalc(ride);
  await ride.save();
  s.json({ ok: true });
}));

r.post('/rides/:id/pay/order', auth('passenger'), h(async (q, s) => {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) throw new Error('Payments are not configured');
  const ride = await Ride.findById(q.params.id);
  const p = ride && ride.passengers.find(x => String(x.user) === String(q.user._id));
  if (!p || ride.status !== 'completed') throw new Error('Ride is not completed yet');
  if (p.paid) throw new Error('Already paid');
  const order = await rzp().orders.create({
    amount: Math.round(p.share * 100), currency: 'INR',
    receipt: ('r' + ride._id + '_' + Date.now()).slice(0, 40),
    notes: { rideId: String(ride._id), userId: String(q.user._id) }
  });
  s.json({ orderId: order.id, amount: order.amount, currency: order.currency, keyId: process.env.RAZORPAY_KEY_ID });
}));

r.post('/rides/:id/pay/verify', auth('passenger'), h(async (q, s) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = q.body;
  const expected = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(razorpay_order_id + '|' + razorpay_payment_id).digest('hex');
  if (expected !== razorpay_signature) throw new Error('Payment verification failed');
  const order = await rzp().orders.fetch(razorpay_order_id);
  if (order.notes.rideId !== q.params.id || order.notes.userId !== String(q.user._id)) throw new Error('Order does not match this ride');
  const ride = await Ride.findById(q.params.id);
  const p = ride && ride.passengers.find(x => String(x.user) === String(q.user._id));
  if (!p) throw new Error('Ride not found');
  p.paid = true;
  p.paidAt = new Date();
  p.paymentId = razorpay_payment_id;
  await ride.save();
  s.json({ ok: true, paymentId: razorpay_payment_id });
}));

// ---------- Driver ----------
r.patch('/driver/online', auth('driver'), h(async (q, s) => {
  if (!q.user.approved) throw new Error('Your account is waiting for admin approval');
  q.user.online = !!q.body.online;
  await q.user.save();
  s.json(pub(q.user));
}));
r.get('/driver/requests', auth('driver'), h(async (q, s) => {
  if (!q.user.approved || !q.user.online) return s.json([]);
  const seats = q.user.vehicle?.seats || DEFAULT_SEATS;
  const rides = await pop(Ride.find({ status: 'requested', driver: null, $or: [{ requestedDriver: null }, { requestedDriver: q.user._id }, { createdAt: { $lte: new Date(Date.now() - CHOSEN_MS) } }] }).sort('time'));
  s.json(rides.filter(x => x.passengers.length <= seats));
}));
r.get('/driver/rides', auth('driver'), h(async (q, s) =>
  s.json(await pop(Ride.find({ driver: q.user._id }).sort('-createdAt')))));

r.post('/rides/:id/accept', auth('driver'), h(async (q, s) => {
  if (!q.user.approved) throw new Error('Your account is waiting for admin approval');
  if (await Ride.findOne({ driver: q.user._id, status: { $in: ['accepted', 'started'] } }))
    throw new Error('Finish your current ride first (no overlapping bookings)');
  const ride = await Ride.findOne({ _id: q.params.id, status: 'requested', driver: null });
  if (!ride) throw new Error('Another driver already took this ride');
  if (chosenMsLeft(ride) > 0 && !same(ride.requestedDriver, q.user)) throw new Error('The passenger requested a different driver for this ride');
  if (ride.passengers.length > (q.user.vehicle?.seats || DEFAULT_SEATS)) throw new Error('Not enough seats in your vehicle');
  // One database step, so two drivers who press Accept together cannot both get the ride
  const won = await Ride.findOneAndUpdate({ _id: ride._id, status: 'requested', driver: null }, { driver: q.user._id, status: 'accepted' });
  if (!won) throw new Error('Another driver already took this ride');
  s.json({ ok: true });
}));
for (const [path, from, to] of [['start', 'accepted', 'started'], ['complete', 'started', 'completed']]) {
  r.post(`/rides/:id/${path}`, auth('driver'), h(async (q, s) => {
    const ride = await Ride.findOne({ _id: q.params.id, driver: q.user._id });
    if (!ride || ride.status !== from) throw new Error(`Ride must be ${from} to ${path}`);
    ride.status = to;
    if (to === 'completed') ride.completedAt = new Date();
    await ride.save();
    s.json({ ok: true });
  }));
}

r.post('/rides/:id/rate', auth('passenger', 'driver'), h(async (q, s) => {
  const ride = await Ride.findById(q.params.id);
  if (!ride || ride.status !== 'completed') throw new Error('You can rate a ride after it is completed');
  const stars = Math.round(+q.body.stars);
  if (!(stars >= 1 && stars <= 5)) throw new Error('Choose 1 to 5 stars');
  const me = q.user._id;
  let to;
  if (q.user.role === 'passenger') {
    if (!ride.driver || !ride.passengers.some(p => same(p.user, me))) throw new Error('This is not your ride');
    to = ride.driver;
  } else {
    if (!ride.driver || !same(ride.driver, me)) throw new Error('This is not your ride');
    to = q.body.to;
    if (!ride.passengers.some(p => same(p.user, to))) throw new Error('That person was not on this ride');
  }
  if ((ride.ratings || []).some(x => same(x.from, me) && same(x.to, to))) throw new Error('You already rated this person');
  ride.ratings.push({ from: me, to, stars, comment: String(q.body.comment || '').slice(0, 300) });
  await ride.save();
  const u = await User.findById(to);
  const n = u.ratingCount || 0;
  const avg = n ? Math.round(((u.rating * n + stars) / (n + 1)) * 10) / 10 : stars;
  await User.updateOne({ _id: to }, { rating: avg, ratingCount: n + 1 });
  s.json({ ok: true });
}));

r.patch('/driver/location', auth('driver'), h(async (q, s) => {
  const lat = Number(q.body.lat), lng = Number(q.body.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Error('Invalid location');
  await User.updateOne({ _id: q.user._id }, { $set: { location: { lat, lng, at: new Date() } } });
  s.json({ ok: true });
}));

// A passenger can see only the driver of their own accepted or started ride
r.get('/rides/:id/driver-location', auth('passenger'), h(async (q, s) => {
  const ride = await Ride.findOne({ _id: q.params.id, 'passengers.user': q.user._id, status: { $in: ['accepted', 'started'] } });
  if (!ride || !ride.driver) return s.json(null);
  const d = await User.findById(ride.driver).select('name location');
  s.json(d && d.location && d.location.lat != null ? { name: d.name, lat: d.location.lat, lng: d.location.lng, at: d.location.at } : null);
}));

// ---------- Admin ----------
r.get('/admin/stats', auth('admin'), h(async (q, s) => {
  const done = await Ride.find({ status: 'completed' });
  s.json({
    passengers: await User.countDocuments({ role: 'passenger' }),
    drivers: await User.countDocuments({ role: 'driver' }),
    pendingDrivers: await User.countDocuments({ role: 'driver', approved: false }),
    rides: await Ride.countDocuments(),
    sharedRides: await Ride.countDocuments({ type: 'shared' }),
    sosRides: await Ride.countDocuments(OPEN_SOS),
    revenue: done.reduce((a, x) => a + x.totalFare, 0)
  });
}));
r.get('/admin/drivers', auth('admin'), h(async (q, s) => s.json(await User.find({ role: 'driver' }).select('-password').sort('approved'))));
r.get('/admin/users', auth('admin'), h(async (q, s) => s.json(await User.find({ role: 'passenger' }).select('-password'))));
// For correcting a wrong answer: this decides who can use women-only rides
r.patch('/admin/users/:id/gender', auth('admin'), h(async (q, s) => {
  if (!GENDERS.includes(q.body.gender)) throw new Error('Choose a gender from the list');
  const u = await User.findOneAndUpdate({ _id: q.params.id, role: 'passenger' }, { gender: q.body.gender }, { new: true });
  if (!u) throw new Error('Passenger not found');
  s.json(pub(u));
}));
r.get('/admin/rides', auth('admin'), h(async (q, s) => s.json(await pop(Ride.find().sort('-createdAt').limit(50)).populate('sos.by', 'name phone'))));
// SOS alerts stay here, even after the ride ends, until the admin marks them as handled
r.get('/admin/sos', auth('admin'), h(async (q, s) => s.json(await Ride.find(OPEN_SOS).sort('-sos.at')
  .populate('driver', 'name phone vehicle location').populate('passengers.user', 'name phone').populate('sos.by', 'name phone'))));
r.patch('/admin/rides/:id/sos', auth('admin'), h(async (q, s) => {
  // "at" is the alert the admin was looking at, so a newer SOS on the same ride is never closed by mistake
  const x = await Ride.findOneAndUpdate({ _id: q.params.id, 'sos.at': new Date(q.body.at), 'sos.handledAt': null }, { 'sos.handledAt': new Date() });
  if (!x) throw new Error('This alert has changed. Please check the list again.');
  s.json({ ok: true });
}));
r.delete('/admin/drivers/:id', auth('admin'), h(async (q, s) => {
  const d = await User.findOneAndDelete({ _id: q.params.id, role: 'driver', approved: false });
  if (!d) throw new Error('Only drivers awaiting approval can be rejected');
  s.json({ ok: true });
}));
r.patch('/admin/drivers/:id/approve', auth('admin'), h(async (q, s) => {
  const d = await User.findOneAndUpdate({ _id: q.params.id, role: 'driver' }, { approved: !!q.body.approved, ...(q.body.approved ? {} : { online: false }) }, { new: true });
  s.json(pub(d));
}));

module.exports = r;