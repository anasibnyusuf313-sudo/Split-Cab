require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const M = require('./src/models');
const User = M.User || M;

const [name, phone, password] = process.argv.slice(2);
if (!name || !phone || !password) {
  console.log('Usage: node add-admin.js "Name" phone password');
  process.exit(1);
}

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const hash = await bcrypt.hash(password, 8);
  const u = await User.findOneAndUpdate(
    { phone },
    { $set: { name, phone, password: hash, role: 'admin', approved: true } },
    { upsert: true, new: true }
  );
  console.log('Admin ready:', u.name, u.phone);
  await mongoose.disconnect();
})().catch(e => { console.error(e.message); process.exit(1); });