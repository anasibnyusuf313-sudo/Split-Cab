const bcrypt = require('bcryptjs');
const { User, Ride } = require('./models');
const { recalc } = require('./utils');

const P = {
  esplanade: { lat: 22.5646, lng: 88.3510, label: 'Esplanade' },
  parkSt:    { lat: 22.5535, lng: 88.3520, label: 'Park Street' },
  sector5:   { lat: 22.5736, lng: 88.4339, label: 'Salt Lake Sector V' }
};

module.exports = async function seed() {
  const pw = async p => bcrypt.hash(p, 8);
  const [, driver, , p1, p2] = await User.insertMany([
    { name: 'Admin', phone: '9000000000', password: await pw('admin123'), role: 'admin' },
    { name: 'Ravi Driver', phone: '9000000001', password: await pw('driver123'), role: 'driver', approved: true, vehicle: { model: 'Swift Dzire', plate: 'WB 06 AB 1234', seats: 4 } },
    { name: 'Pending Driver', phone: '9000000002', password: await pw('driver123'), role: 'driver', approved: false, vehicle: { model: 'WagonR', plate: 'WB 02 CD 5678', seats: 4 } },
    { name: 'Asha', phone: '9000000003', password: await pw('pass123'), role: 'passenger', gender: 'female' },
    { name: 'Rohan', phone: '9000000004', password: await pw('pass123'), role: 'passenger', gender: 'male' }
  ]);
  // One open shared ride so the "find matches" demo works immediately.
  const ride = new Ride({ type: 'shared', pickup: P.esplanade, drop: P.sector5, time: new Date(Date.now() + 10 * 60000), passengers: [{ user: p2._id, pickup: P.esplanade, drop: P.sector5 }] });
  recalc(ride);
  await ride.save();
  console.log('Seeded demo data');
};
