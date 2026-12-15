require('dotenv').config();
const mongoose = require('mongoose');

const views = [
  ['passengers', 'users', [{ $match: { role: 'passenger' } }, { $project: { password: 0 } }]],
  ['drivers', 'users', [{ $match: { role: 'driver' } }, { $project: { password: 0 } }]],
  ['admins', 'users', [{ $match: { role: 'admin' } }, { $project: { password: 0 } }]],
  ['pending_rides', 'rides', [{ $match: { status: { $in: ['requested', 'accepted', 'started'] } } }]],
  ['completed_rides', 'rides', [{ $match: { status: 'completed' } }]],
  ['cancelled_rides', 'rides', [{ $match: { status: 'cancelled' } }]]
];

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const db = mongoose.connection.db;
  for (const [name, source, pipeline] of views) {
    const found = await db.listCollections({ name }).toArray();
    if (found[0]) {
      if (found[0].type === 'view') await db.dropCollection(name);
      else { console.log('Skipped', name, '(a real collection with this name exists)'); continue; }
    }
    await db.createCollection(name, { viewOn: source, pipeline });
    console.log('View ready:', name);
  }
  await mongoose.disconnect();
})().catch(e => { console.error(e.message); process.exit(1); });