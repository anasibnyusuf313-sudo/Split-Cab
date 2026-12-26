import { useState, useEffect } from 'react';
import Shell from './Shell';
import Auth from './Auth';
import RideMap from './RideMap';
import { api, session, km, fare, usePoll, PLACES, rupee } from './lib';

const soon = () => { const d = new Date(Date.now() + 10 * 60000); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

export default function App() {
  const [user, setUser] = useState(session.get()?.user);
  const out = () => { session.clear(); setUser(null); };
  return (
    <Shell title="Passenger" user={user} out={out}>
      {user ? <Home /> : <Auth role="passenger" hint="Demo login: 9000000003 / pass123" onDone={setUser} />}
    </Shell>
  );
}

function Home() {
  const [tab, setTab] = useState('book');
  return (
    <>
      <nav className="tabs">
        <button className={tab === 'book' ? 'on' : ''} onClick={() => setTab('book')}>Book a ride</button>
        <button className={tab === 'rides' ? 'on' : ''} onClick={() => setTab('rides')}>My rides</button>
      </nav>
      {tab === 'book' ? <Book done={() => setTab('rides')} /> : <Rides />}
    </>
  );
}

function Book({ done }) {
  const [type, setType] = useState('shared');
  const [pickup, setPickup] = useState(null);
  const [drop, setDrop] = useState(null);
  const [setting, setSetting] = useState('pickup');
  const [time, setTime] = useState(soon());
  const [matches, setMatches] = useState(null);
  const [err, setErr] = useState('');
  const [drivers, setDrivers] = useState([]);
  const [chosen, setChosen] = useState(null);

  // drivers online within 3 km of the pickup, refreshed every 5 seconds
  useEffect(() => {
    if (!pickup) { setDrivers([]); setChosen(null); return; }
    let on = true;
    const go = async () => {
      try {
        const list = await api(`/drivers/nearby?lat=${pickup.lat}&lng=${pickup.lng}`);
        if (!on) return;
        setDrivers(list);
        setChosen(c => (list.some(x => x.id === c) ? c : null));
      } catch { /* ignore, try again */ }
    };
    go();
    const t = setInterval(go, 5000);
    return () => { on = false; clearInterval(t); };
  }, [pickup?.lat, pickup?.lng]);
  const pickDriver = id => setChosen(c => (c === id ? null : id));
  const chosenDriver = drivers.find(x => x.id === chosen);
  const withDriver = chosenDriver ? ` with ${chosenDriver.name}` : '';

  const d = pickup && drop ? km(pickup, drop) : 0;
  const idx = p => PLACES.findIndex(x => x.label === p?.label);
  const mapPick = p => { if (setting === 'pickup') { setPickup(p); setSetting('drop'); } else setDrop(p); setMatches(null); };
  const choose = set => e => { const p = PLACES[+e.target.value]; if (p) { set(p); setMatches(null); } };
  const run = f => async () => { setErr(''); try { await f(); } catch (x) { setErr(x.message); } };

  const create = t => run(async () => { await api('/rides', { method: 'POST', body: { type: t, pickup, drop, time, driverId: chosen } }); done(); });
  const find = run(async () => setMatches(await api(`/rides/matches?pLat=${pickup.lat}&pLng=${pickup.lng}&dLat=${drop.lat}&dLng=${drop.lng}&time=${new Date(time).toISOString()}`)));
  const join = id => run(async () => { await api(`/rides/${id}/join`, { method: 'POST', body: { pickup, drop } }); done(); });

  return (
    <div className="grid">
      <div>
        <div className="card">
          <h3>Where to?</h3>
          <label>Ride type
            <select value={type} onChange={e => { setType(e.target.value); setMatches(null); }}>
              <option value="shared">Shared cab (split the fare)</option>
              <option value="normal">Normal cab (just me)</option>
            </select>
          </label>
          <label>Pickup
            <select value={idx(pickup)} onChange={choose(setPickup)}>
              <option value={-1}>{pickup ? pickup.label : 'Choose a place or tap the map'}</option>
              {PLACES.map((p, i) => <option key={p.label} value={i}>{p.label}</option>)}
            </select>
          </label>
          <label>Drop
            <select value={idx(drop)} onChange={choose(setDrop)}>
              <option value={-1}>{drop ? drop.label : 'Choose a place or tap the map'}</option>
              {PLACES.map((p, i) => <option key={p.label} value={i}>{p.label}</option>)}
            </select>
          </label>
          <label>Pickup time<input type="datetime-local" value={time} onChange={e => { setTime(e.target.value); setMatches(null); }} /></label>
          <p className="hint">Map taps set the <b>{setting}</b> point. <button className="link" onClick={() => setSetting(setting === 'pickup' ? 'drop' : 'pickup')}>Switch to {setting === 'pickup' ? 'drop' : 'pickup'}</button></p>
        </div>

        {pickup && (
          <div className="card">
            <h3>Drivers near your pickup</h3>
            <p className="hint">Online drivers within 3 km. Choose one and your request goes only to that driver, or choose none and any driver can accept.</p>
            {!drivers.length && <p className="muted">No drivers online within 3 km right now. This list refreshes automatically.</p>}
            {drivers.map(x => (
              <div key={x.id} className={'pax ' + (chosen === x.id ? 'sel' : '')}>
                <div className="row spread">
                  <b>{x.name}</b>
                  <span className="muted">{x.distanceKm} km away</span>
                </div>
                <div className="muted">{x.vehicle?.model || 'Cab'} · {x.vehicle?.plate} · {x.vehicle?.seats || 4} seats · {x.rating ? `★ ${x.rating} (${x.ratingCount || 0})` : 'New driver'}</div>
                <button className={'btn ' + (chosen === x.id ? 'ok' : 'line')} onClick={() => pickDriver(x.id)}>{chosen === x.id ? 'Chosen ✓ (tap to undo)' : 'Choose this driver'}</button>
              </div>
            ))}
          </div>
        )}

        {d > 0 && (
          <div className="card">
            <p className="muted">{d.toFixed(1)} km</p>
            {type === 'normal'
              ? <div className="fare">{rupee(fare(d))}</div>
              : <><div className="fare">{rupee(fare(d))} <span className="muted">riding alone</span></div>
                  <p>With one more rider: about <b>{rupee(Math.round(fare(d * 1.1) / 2))}</b> each</p></>}
            {err && <p className="err">{err}</p>}
            {type === 'normal'
              ? <button className="btn" onClick={create('normal')}>{`Book cab${withDriver}`}</button>
              : <div className="row">
                  <button className="btn" onClick={find}>Find matching rides</button>
                  <button className="btn dark" onClick={create('shared')}>{`Start a new shared ride${withDriver}`}</button>
                </div>}
          </div>
        )}

        {matches && (
          <div className="card">
            <h3>Matching rides</h3>
            {!matches.length && <p className="muted">No rides match yet. Start a new shared ride and others can join you.</p>}
            {matches.map(m => (
              <div key={m._id} className="pax">
                <b>{m.pickup.label} to {m.drop.label}</b>
                <div className="muted">{new Date(m.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {m.passengers.length} rider(s) · {m.driver ? 'driver assigned' : 'looking for driver'}</div>
                <button className="btn" onClick={join(m._id)}>Join this ride</button>
              </div>
            ))}
          </div>
        )}
      </div>
      <RideMap pickup={pickup} drop={drop} onPick={mapPick} height={460} drivers={pickup ? drivers : undefined} chosenId={chosen} onDriver={x => pickDriver(x.id)} />
    </div>
  );
}

function Rides() {
  const [rides, setRides] = useState([]);
  const [dpos, setDpos] = useState(null);
  const [err, setErr] = useState('');
  const me = session.get().user.id;
  const [busy, setBusy] = useState(false);
  const mineOf = r => r.passengers.find(p => (p.user._id || p.user) === me);
  const isActive = r => ['accepted', 'started'].includes(r.status) && mineOf(r);

  const load = async () => {
    const list = await api('/rides/mine');
    setRides(list);
    const a = list.find(isActive);
    if (!a) return setDpos(null);
    try { setDpos(await api(`/rides/${a._id}/driver-location`)); } catch { setDpos(null); }
  };
  usePoll(load, 3000);

  const loadRazorpay = () => new Promise(res => {
    if (window.Razorpay) return res(true);
    const el = document.createElement('script');
    el.src = 'https://checkout.razorpay.com/v1/checkout.js';
    el.onload = () => res(true); el.onerror = () => res(false);
    document.body.appendChild(el);
  });
  const payNow = id => async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (!(await loadRazorpay())) throw new Error('Could not load Razorpay');
      const o = await api(`/rides/${id}/pay/order`, { method: 'POST' });
      new window.Razorpay({
        key: o.keyId, amount: o.amount, currency: o.currency, order_id: o.orderId,
        name: 'Split-Cab', description: 'Your share of the ride', theme: { color: '#12161c' },
        modal: { ondismiss: () => setBusy(false) },
        handler: async resp => {
          try { await api(`/rides/${id}/pay/verify`, { method: 'POST', body: resp }); await load(); }
          catch (e) { window.alert(e.message); }
          setBusy(false);
        }
      }).open();
    } catch (e) { setBusy(false); window.alert(e.message); }
  };

const act = (id, what) => async () => {
  if (busy) return;
  setBusy(true); setErr('');
  try { await api(`/rides/${id}/${what}`, { method: 'POST' }); await load(); }
  catch (x) { setErr(x.message); }
  setBusy(false);
};

  if (!rides.length) return <p className="muted">No rides yet. Book one from the first tab.</p>;
  const active = rides.find(isActive);
  const activeMine = active && mineOf(active);
  const ago = dpos?.at ? Math.max(0, Math.round((Date.now() - new Date(dpos.at)) / 1000)) : null;

  return (
    <>
      {err && <p className="err">{err}</p>}
      {active && (
        <div className="card sel">
          <div className="row spread">
            <h3>{active.status === 'started' ? 'You are on your way' : 'Your cab is on the way'}</h3>
            <span className={'chip ' + active.status}>{active.status}</span>
          </div>
          <p className="muted">
            {dpos ? `${dpos.name} · location updated ${ago}s ago` : 'Waiting for the driver’s location…'}
          </p>
          <RideMap pickup={activeMine.pickup} drop={activeMine.drop} car={dpos} carLabel="Driver" height={320} />
        </div>
      )}
      {rides.map(r => {
        const mine = mineOf(r);
        if (!mine) return null;
        return (
          <div className="card" key={r._id}>
            <div className="row spread">
              <h3>{mine.pickup.label} to {mine.drop.label}</h3>
              <span><span className={'chip ' + r.type}>{r.type}</span> <span className={'chip ' + r.status}>{r.status}</span></span>
            </div>
            <p>{r.driver ? <>Driver: <b>{r.driver.name}</b> · {r.driver.vehicle?.model} · {r.driver.vehicle?.plate}</> : <span className="muted">{r.requestedDriver ? `Waiting for ${r.requestedDriver.name} to accept…` : 'Waiting for a driver to accept…'}</span>}</p>
            <p>Riders: {r.passengers.map(p => p.user.name).join(', ')} ({r.passengers.length} on board)</p>
            <p>Your fare: <b>{rupee(mine.share)}</b> {mine.soloFare > mine.share && <span className="chip ok">You save {rupee(mine.soloFare - mine.share)}</span>} <span className="muted">· cab total {rupee(r.totalFare)}</span></p>
               <div className="row">
              {r.status === 'completed' && (mine.paid ? <span className="chip ok">Paid</span> : <button className="btn ok" disabled={busy} onClick={payNow(r._id)}>{busy ? 'Please wait…' : `Pay ${rupee(mine.share)} (test mode)`}</button>)}
              {['requested', 'accepted'].includes(r.status) && <button className="btn line" disabled={busy} onClick={act(r._id, 'cancel')}>{busy ? 'Please wait…' : 'Cancel'}</button>}
            </div>
            {r.status === 'completed' && r.driver && (() => {
              const given = (r.ratings || []).find(x => String(x.from) === String(me));
              return given
                ? <p className="muted">You rated {r.driver.name} <Stars n={given.stars} />{given.comment ? ` · "${given.comment}"` : ''}</p>
                : <RateBox rideId={r._id} to={r.driver._id} who={r.driver.name} onDone={load} />;
            })()}
          </div>
        );
      })}
    </>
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