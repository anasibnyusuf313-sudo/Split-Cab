const m = require('mongoose');
const S = m.Schema;
const Pt = { lat: Number, lng: Number, label: String };

const User = m.model('User', new S({
  name: String,
  phone: { type: String, unique: true },
  password: String,
  role: { type: String, enum: ['passenger', 'driver', 'admin'] },
  gender: { type: String, enum: ['female', 'male', 'other'] }, // passengers only; empty on accounts made before this was added
  approved: { type: Boolean, default: true },   // drivers start as false
  online: { type: Boolean, default: false },
  vehicle: { model: String, plate: String, seats: { type: Number, default: 4 } },
  rating: { type: Number, default: 0 },
  ratingCount: { type: Number, default: 0 },
  location: { lat: Number, lng: Number, at: Date }
}, { timestamps: true }));

const Ride = m.model('Ride', new S({
  type: { type: String, enum: ['normal', 'shared'] },
  status: { type: String, default: 'requested' }, // requested > accepted > started > completed | cancelled
  womenOnly: { type: Boolean, default: false }, // shared rides that only women can see and join
  driver: { type: S.Types.ObjectId, ref: 'User', default: null },
  shareToken: { type: String, index: true },
  sos: { at: Date, by: { type: S.Types.ObjectId, ref: 'User' }, handledAt: Date }, // handledAt is empty until the admin deals with it
  requestedDriver: { type: S.Types.ObjectId, ref: 'User', default: null }, // passenger chose this driver
  ratings: [{
  from: { type: S.Types.ObjectId, ref: 'User' },
  to: { type: S.Types.ObjectId, ref: 'User' },
  stars: Number,
  comment: String,
  at: { type: Date, default: Date.now }
}],
  passengers: [{
    user: { type: S.Types.ObjectId, ref: 'User' },
    pickup: Pt, drop: Pt,
    soloFare: Number, share: Number, roadKm: Number,
    paid: { type: Boolean, default: false },
    paidAt: Date,
    paymentId: { type: String, select: false } // sent only on that rider's own receipt
  }],
  pickup: Pt, drop: Pt,
  distanceKm: Number, totalFare: Number,
  time: Date,
  completedAt: Date
}, { timestamps: true }));

module.exports = { User, Ride };