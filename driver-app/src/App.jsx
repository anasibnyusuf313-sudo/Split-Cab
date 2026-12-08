import { useState } from 'react';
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

function Dashboard({ first }) {
  const [me, setMe] = useState(first);
  const [reqs, setReqs] = useState([]);
  const [rides, setRides] = useState([]);
  const [sel, setSel] = useState(null);
  const [err, setErr] = useState('');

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

  return (
    <>
      {!me.approved && <div className="card"><b>Waiting for admin approval.</b> You can go online once the admin verifies your documents.</div>}
      <div className="stats">
        <div className="stat"><span className="muted">Status</span><b>{me.online ? 'Online' : 'Offline'}</b></div>
        <div className="stat"><span className="muted">Today's earnings</span><b>{rupee(sum(today))}</b></div>
        <div className="stat"><span className="muted">Completed rides</span><b>{done.length}</b></div>
        <div className="stat"><span className="muted">Rating</span><b>{me.rating}</b></div>
        <div className="stat"><button className={'btn ' + (me.online ? 'dark' : 'ok')} onClick={toggle} disabled={!me.approved}>{me.online ? 'Go offline' : 'Go online'}</button></div>
      </div>
      {err && <p className="err">{err}</p>}

      <div className="grid">
        <div>
          {active && (
            <div className="card sel">
              <div className="row spread"><h3>Current ride</h3><span className={'chip ' + active.status}>{active.status}</span></div>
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
            {reqs.map(r => (
              <div className={'pax ' + (sel?._id === r._id ? 'sel' : '')} key={r._id} onClick={() => setSel(r)} style={{ cursor: 'pointer' }}>
                <div className="row spread"><b>{r.pickup.label} to {r.drop.label}</b><span className={'chip ' + r.type}>{r.type}</span></div>
                <div className="muted">{time(r.time)} · {r.distanceKm} km · {r.passengers.length} rider(s) · total {rupee(r.totalFare)}</div>
                <button className="btn" disabled={!!active} onClick={e => { e.stopPropagation(); post(r._id, 'accept')(); }}>Accept</button>
              </div>
            ))}
          </div>

          <div className="card">
            <h3>Ride history</h3>
            {!rides.length && <p className="muted">Completed and cancelled rides show up here.</p>}
            {rides.filter(r => !['accepted', 'started'].includes(r.status)).map(r => (
              <div className="pax" key={r._id}>{r.pickup.label} to {r.drop.label} · {rupee(r.totalFare)} <span className={'chip ' + r.status}>{r.status}</span></div>
            ))}
            <p><b>Total earned: {rupee(sum(done))}</b></p>
          </div>
        </div>
        <RideMap pickup={shown?.pickup} drop={shown?.drop} height={460} />
      </div>
    </>
  );
}
