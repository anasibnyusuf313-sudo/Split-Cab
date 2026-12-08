require('dotenv').config();
const express = require('express'), cors = require('cors'), mongoose = require('mongoose');
const { User } = require('./models');
const seed = require('./seed');

let ready;
function connect() {
  if (!ready) {
    ready = (async () => {
      let uri = process.env.MONGO_URI;
      if (!uri) {
        const { MongoMemoryServer } = require('mongodb-memory-server');
        uri = (await MongoMemoryServer.create()).getUri();
        console.log('Using in-memory MongoDB (data resets on restart)');
      }
      await mongoose.connect(uri);
      if (!(await User.countDocuments())) await seed();
    })().catch(e => { ready = null; throw e; });
  }
  return ready;
}

const app = express();
app.use(cors());
app.use(express.json());
app.get('/health', (_, res) => res.json({ ok: true }));
app.use(async (req, res, next) => {
  try { await connect(); next(); }
  catch (e) { res.status(500).json({ error: 'Database connection failed: ' + e.message }); }
});
app.use('/api', require('./routes'));

if (!process.env.VERCEL) {
  const port = process.env.PORT || 5000;
  connect().then(() => app.listen(port, () => console.log('API running on http://localhost:' + port)));
}

module.exports = app;