import { useState, useEffect } from 'react';
import Shell from './Shell';
import Auth from './Auth';
import RideMap from './RideMap';
import { api, session, usePoll, rupee } from './lib';

export default function App() {
  const [user, setUser] = useState(session.get()?.user);
  const out = () => { session.clear(); setUser(null); };
  return (
    <Shell title="Driver" user={user} out={out}>
      {user ? <Dashboard first={user} /> : <Auth role="driver" hint="Demo login: 9000000001 / driver123 (approved). 9000000002 is waiting for approval." onDone={setUser} />}
    </Shell>
  );
}

const time = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const dateStr = t => new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) + ', ' + time(t);

const km = (a, b) => {
  const r = x => x * Math.PI / 180, R = 6371;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

function Dashboard({ first }) {
  const [me, setMe] = useState(first);
  const [reqs, setReqs] = useState([]);
  const [rides, setRides] = useState([]);
  const [sel, setSel] = useState(null);
  const [pos, setPos] = useState(null);
  const [fake, setFake] = useState(false);
  const [geoErr, setGeoErr] = useState('');
  const [err, setErr] = useState('');
  const [showAll, setShowAll] = useState(false);

  const load = async () => {
    const m = await api('/me'); setMe(m);
    setReqs(await api('/driver/requests'));
    setRides(await api('/driver/rides'));
  };
  usePoll(load, 3000);
  const act = fn => async () => { setErr(''); try { await fn(); await load(); } catch (x) { setErr(x.message); } };
  const toggle = act(() => api('/driver/online', { method: 'PATCH', body: { online: !me.online } }));
  const post = (id, what) => act(() => api(`/rides/${id}/${what}`, { method: 'POST' }));

  const active = rides.find(r => ['accepted', 'started'].includes(r.status));
  const done = rides.filter(r => r.status === 'completed');
  const today = done.filter(r => new Date(r.updatedAt).toDateString() === new Date().toDateString());
  const sum = l => l.reduce((a, r) => a + r.totalFare, 0);
  const seats = me.vehicle?.seats || 4;
  const shown = active || sel;
  const whenOf = r => new Date(r.updatedAt || r.time);
  const history = rides.filter(r => !['accepted', 'started'].includes(r.status)).sort((a, b) => whenOf(b) - whenOf(a));
  const groups = [];
  history.forEach(r => {
    const label = whenOf(r).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
    const g = groups.find(x => x.label === label);
    if (g) g.items.push(r); else groups.push({ label, items: [r] });
  });

  // live location: only while online or on a ride
  useEffect(() => {
    if (fake || !(me.online || active)) return;
    if (!navigator.geolocation) { setGeoErr('Location is not supported in this browser.'); return; }
    const id = navigator.geolocation.watchPosition(
      p => { setPos({ lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5) }); setGeoErr(''); },
      e => setGeoErr(e.code === 1 ? 'Allow location access to see rides near you.' : 'Could not get your location.'),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [fake, me.online, !!active]);

  // share it with the server so the passenger can see the cab coming
  useEffect(() => {
    if (pos && (me.online || active)) api('/driver/location', { method: 'PATCH', body: { lat: pos.lat, lng: pos.lng } }).catch(() => {});
  }, [pos?.lat, pos?.lng]);

  const near = r => (pos && r.pickup ? km(pos, r.pickup) : null);
  const forMe = r => String(r.requestedDriver?._id || r.requestedDriver || '') === String(me._id || me.id);
  const sortedReqs = [...reqs].sort((a, b) => (forMe(b) - forMe(a)) || ((near(a) ?? 1e9) - (near(b) ?? 1e9)));

  return (
    <>
      {!me.approved && <div className="card"><b>Waiting for admin approval.</b> You can go online once the admin verifies your documents.</div>}
      <div className="stats">
        <div className="stat"><span className="muted">Status</span><b>{me.online ? 'Online' : 'Offline'}</b></div>
        <div className="stat"><span className="muted">Today's earnings</span><b>{rupee(sum(today))}</b></div>
        <div className="stat"><span className="muted">Completed rides</span><b>{done.length}</b></div>
        <div className="stat"><span className="muted">Rating</span><b>{me.rating}{me.ratingCount ? ` (${me.ratingCount})` : ''}</b></div>
        <div className="stat"><button className={'btn ' + (me.online ? 'dark' : 'ok')} onClick={toggle} disabled={!me.approved}>{me.online ? 'Go offline' : 'Go online'}</button></div>
      </div>
      {err && <p className="err">{err}</p>}
      {geoErr && <p className="err">{geoErr} <button className="link" onClick={() => { setFake(true); setGeoErr(''); setPos({ lat: 22.5726, lng: 88.3639 }); }}>Use test location</button></p>}
      {fake && <p className="hint">Test location is on. Tap the map to move your car. <button className="link" onClick={() => { setFake(false); setPos(null); }}>Use real location</button></p>}

      <div className="grid">
        <div>
          {active && (
            <div className="card sel">
              <div className="row spread"><h3>Current ride</h3><span>{active.womenOnly && <span className="chip women">Women only</span>} <span className={'chip ' + active.status}>{active.status}</span></span></div>
              <p>Seats: <b>{active.passengers.length} of {seats}</b> taken · Fare {rupee(active.totalFare)} · {active.distanceKm} km</p>
              {active.passengers.map(p => (
                <div className="pax" key={p._id}>
                  <b>{p.user.name}</b> · {p.user.phone}<br />
                  <span className="muted">{p.pickup.label} to {p.drop.label} · pays {rupee(p.share)}</span>
                </div>
              ))}
              <div className="row" style={{ marginTop: 12 }}>
                {active.status === 'accepted' && <button className="btn" onClick={post(active._id, 'start')}>Start ride</button>}
                {active.status === 'started' && <button className="btn ok" onClick={post(active._id, 'complete')}>Complete ride</button>}
              </div>
            </div>
          )}

          <div className="card">
            <h3>Ride requests</h3>
            {!me.online && <p className="muted">Go online to see requests.</p>}
            {me.online && !reqs.length && <p className="muted">No requests right now. This list refreshes automatically.</p>}
            {sortedReqs.map(r => (
              <div className={'pax ' + (sel?._id === r._id ? 'sel' : '')} key={r._id} onClick={() => setSel(r)} style={{ cursor: 'pointer' }}>
                <div className="row spread"><b>{r.pickup.label} to {r.drop.label}</b><span>{forMe(r) && <span className="chip ok">Requested you</span>} {r.womenOnly && <span className="chip women">Women only</span>} <span className={'chip ' + r.type}>{r.type}</span></span></div>
                {near(r) != null && <div className="muted"><b>{near(r).toFixed(1)} km from you</b></div>}
                <div className="muted">{time(r.time)} · {r.distanceKm} km · {r.passengers.length} rider(s) · total {rupee(r.totalFare)}</div>
                <button className="btn" disabled={!!active} onClick={e => { e.stopPropagation(); post(r._id, 'accept')(); }}>Accept</button>
              </div>
            ))}
          </div>

          <div className="card">
            <h3>Ride history</h3>
            {!rides.length && <p className="muted">Completed and cancelled rides show up here.</p>}
            {!showAll && history.slice(0, 5).map(r => (
              <HistoryItem key={r._id} r={r} meId={me._id || me.id} onDone={load} />
            ))}
            {showAll && groups.map(g => (
              <div key={g.label}>
                <h4 className="day">{g.label} <span className="muted">· {g.items.length} ride(s) · {rupee(sum(g.items.filter(r => r.status === 'completed')))}</span></h4>
                {g.items.map(r => <HistoryItem key={r._id} r={r} meId={me._id || me.id} onDone={load} />)}
              </div>
            ))}
            {history.length > 5 && (
              <button className="btn line" onClick={() => setShowAll(!showAll)}>
                {showAll ? 'Show less' : `Show all history (${history.length})`}
              </button>
            )}
            <p><b>Total earned: {rupee(sum(done))}</b></p>
          </div>
        </div>
        <RideMap pickup={shown?.pickup} drop={shown?.drop} car={pos} carLabel="You" onPick={fake ? setPos : undefined} height={460} />
      </div>
    </>
  );
}

function HistoryItem({ r, meId, onDone }) {
  const when = r.updatedAt || r.time;
  const got = (r.ratings || []).filter(x => String(x.to) === String(meId));
  const nameOf = id => r.passengers.find(p => String(p.user._id || p.user) === String(id))?.user.name || 'Passenger';
  return (
    <div className="pax">
      <div className="row spread">
        <b>{r.pickup.label} to {r.drop.label}</b>
        <span className={'chip ' + r.status}>{r.status}</span>
      </div>
      <div className="muted">{dateStr(when)} · {r.distanceKm} km · {r.passengers.length} rider(s) · {rupee(r.totalFare)}</div>
      {r.status === 'completed' && (got.length
        ? got.map((x, i) => (
            <p key={i} className="muted">
              {nameOf(x.from)} rated you <Stars n={x.stars} />{x.comment ? ` · "${x.comment}"` : ''}
            </p>
          ))
        : <p className="muted">No rating from passengers yet.</p>)}
      <RateRiders ride={r} onDone={onDone} />
    </div>
  );
}

function Stars({ n }) {
  return <span className="stars-ro" aria-label={`${n} out of 5`}>{'★'.repeat(n)}{'☆'.repeat(5 - n)}</span>;
}

function RateBox({ rideId, to, who, onDone }) {
  const [stars, setStars] = useState(0);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const send = async () => {
    if (!stars || busy) return;
    setBusy(true); setErr('');
    try { await api(`/rides/${rideId}/rate`, { method: 'POST', body: { to, stars, comment: text } }); onDone(); }
    catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <div className="rate">
      <p className="muted">Rate {who}</p>
      <div className="stars" role="radiogroup" aria-label={`Rate ${who}`}>
        {[1, 2, 3, 4, 5].map(n => (
          <button key={n} type="button" role="radio" aria-checked={stars === n} className={'star' + (n <= stars ? ' on' : '')} onClick={() => setStars(n)}>★</button>
        ))}
      </div>
      <input placeholder="Add feedback (optional)" maxLength={300} value={text} onChange={e => setText(e.target.value)} />
      {err && <p className="err">{err}</p>}
      <button className="btn" disabled={!stars || busy} onClick={send}>{busy ? 'Sending…' : 'Send rating'}</button>
    </div>
  );
}

function RateRiders({ ride, onDone }) {
  const u = session.get().user, me = u.id || u._id;
  if (ride.status !== 'completed') return null;
  return ride.passengers.map(p => {
    const uid = p.user._id || p.user;
    const given = (ride.ratings || []).find(x => String(x.from) === String(me) && String(x.to) === String(uid));
    return given
      ? <p key={uid} className="muted">You rated {p.user.name} <Stars n={given.stars} />{given.comment ? ` · "${given.comment}"` : ''}</p>
      : <RateBox key={uid} rideId={ride._id} to={uid} who={p.user.name} onDone={onDone} />;
  });
}