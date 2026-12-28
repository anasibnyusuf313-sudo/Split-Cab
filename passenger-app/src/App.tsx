import { useState, useEffect, type ChangeEvent } from 'react';
import Shell from './Shell';
import Auth from './Auth';
import RideMap from './RideMap';
import Receipt from './Receipt';
import { api, session, km, fare, route, usePoll, PLACES, GENDERS, rupee } from './lib';
import type { CarPosition, Gender, NearbyDriver, Place, Ride, RideStatus, RideType, RoadRoute, User } from './lib';

// Razorpay's checkout script adds this to the page
interface RazorpayReply { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
declare global { interface Window { Razorpay?: new (options: object) => { open: () => void } } }

// What the public trip link shows
interface Trip {
  status: RideStatus; pickup: Place; drop: Place; sos: boolean;
  driver: { name: string; model?: string; plate?: string } | null;
  car: CarPosition | null;
}
interface RateBoxProps { rideId: string; to: string; who: string; onDone: () => void }

const msg = (x: unknown) => (x as Error).message;

const soon = () => { const d = new Date(Date.now() + 10 * 60000); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

export default function App() {
  const [user, setUser] = useState<User | null>(session.get()?.user ?? null);
  const out = () => { session.clear(); setUser(null); };
  const track = new URLSearchParams(window.location.search).get('track'); // public trip link
  if (track) return <Shell title="Passenger" user={null}><Track token={track} /></Shell>;
  return (
    <Shell title="Passenger" user={user} out={out}>
      {user ? <Home /> : <Auth role="passenger" hint="Demo login: 9000000003 / pass123" onDone={setUser} />}
    </Shell>
  );
}

function Home() {
  const [tab, setTab] = useState<'book' | 'rides'>('book');
  const [me, setMe] = useState<User | null>(null); // fresh from the backend, because the saved login can be old
  useEffect(() => { api<User>('/me').then(setMe).catch(() => { /* booking still works without it */ }); }, []);
  return (
    <>
      <nav className="tabs">
        <button className={tab === 'book' ? 'on' : ''} onClick={() => setTab('book')}>Book a ride</button>
        <button className={tab === 'rides' ? 'on' : ''} onClick={() => setTab('rides')}>My rides</button>
      </nav>
      {me && !me.gender && <AskGender onDone={setMe} />}
      {tab === 'book' ? <Book woman={me?.gender === 'female'} done={() => setTab('rides')} /> : <Rides />}
    </>
  );
}

// Shown once to passengers who registered before the app asked for gender
function AskGender({ onDone }: { onDone: (u: User) => void }) {
  const [gender, setGender] = useState<Gender | ''>('');
  const [err, setErr] = useState('');
  const save = async () => {
    setErr('');
    try { onDone(await api<User>('/me/gender', { method: 'PATCH', body: { gender } })); }
    catch (x) { setErr(msg(x)); }
  };
  return (
    <div className="card">
      <h3>One question about you</h3>
      <p>Women can choose to share only with other women, so we need your gender. Other riders do not see your answer. You can save it once, and only the admin can change it later.</p>
      <label>Gender
        <select value={gender} onChange={e => setGender(e.target.value as Gender)}>
          <option value="" disabled>Choose one</option>
          {GENDERS.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
        </select>
      </label>
      {err && <p className="err">{err}</p>}
      <button className="btn" disabled={!gender} onClick={save}>Save</button>
    </div>
  );
}

function Book({ woman, done }: { woman: boolean; done: () => void }) {
  const [type, setType] = useState<RideType>('shared');
  const [wantWomen, setWantWomen] = useState(false);
  const womenOnly = woman && type === 'shared' && wantWomen;
  const [pickup, setPickup] = useState<Place | null>(null);
  const [drop, setDrop] = useState<Place | null>(null);
  const [setting, setSetting] = useState<'pickup' | 'drop'>('pickup');
  const [time, setTime] = useState(soon());
  const [matches, setMatches] = useState<Ride[] | null>(null);
  const [err, setErr] = useState('');
  const [drivers, setDrivers] = useState<NearbyDriver[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [rt, setRt] = useState<RoadRoute | null>(null); // real road route

  // drivers online within 3 km of the pickup, refreshed every 5 seconds
  useEffect(() => {
    if (!pickup) { setDrivers([]); setChosen(null); return; }
    let on = true;
    const go = async () => {
      try {
        const list = await api<NearbyDriver[]>(`/drivers/nearby?lat=${pickup.lat}&lng=${pickup.lng}`);
        if (!on) return;
        setDrivers(list);
        setChosen(c => (list.some(x => x.id === c) ? c : null));
      } catch { /* ignore, try again */ }
    };
    go();
    const t = setInterval(go, 5000);
    return () => { on = false; clearInterval(t); };
  }, [pickup?.lat, pickup?.lng]);
  const pickDriver = (id: string) => setChosen(c => (c === id ? null : id));
  const chosenDriver = drivers.find(x => x.id === chosen);
  const withDriver = chosenDriver ? ` with ${chosenDriver.name}` : '';

  useEffect(() => {
    setRt(null);
    if (!(pickup && drop)) return;
    let on = true;
    route(pickup, drop).then(x => { if (on) setRt(x); });
    return () => { on = false; };
  }, [pickup?.lat, pickup?.lng, drop?.lat, drop?.lng]);

  const d = pickup && drop ? (rt ? rt.km : km(pickup, drop)) : 0;
  const idx = (p: Place | null) => PLACES.findIndex(x => x.label === p?.label);
  const mapPick = (p: Place) => { if (setting === 'pickup') { setPickup(p); setSetting('drop'); } else setDrop(p); setMatches(null); };
  const choose = (set: (p: Place) => void) => (e: ChangeEvent<HTMLSelectElement>) => { const p = PLACES[+e.target.value]; if (p) { set(p); setMatches(null); } };
  const run = (f: () => Promise<void>) => async () => { setErr(''); try { await f(); } catch (x) { setErr(msg(x)); } };

  const create = (t: RideType) => run(async () => { await api('/rides', { method: 'POST', body: { type: t, womenOnly, pickup, drop, time: new Date(time).toISOString(), driverId: chosen } }); done(); });
  const find = run(async () => { if (pickup && drop) setMatches(await api<Ride[]>(`/rides/matches?pLat=${pickup.lat}&pLng=${pickup.lng}&dLat=${drop.lat}&dLng=${drop.lng}&time=${new Date(time).toISOString()}&womenOnly=${womenOnly}`)); });
  const join = (id: string) => run(async () => { await api(`/rides/${id}/join`, { method: 'POST', body: { pickup, drop } }); done(); });

  return (
    <div className="grid">
      <div>
        <div className="card">
          <h3>Where to?</h3>
          <label>Ride type
            <select value={type} onChange={e => { setType(e.target.value as RideType); setMatches(null); }}>
              <option value="shared">Shared cab (split the fare)</option>
              <option value="normal">Normal cab (just me)</option>
            </select>
          </label>
          {woman && type === 'shared' && (
            <label className="check">
              <input type="checkbox" checked={wantWomen} onChange={e => { setWantWomen(e.target.checked); setMatches(null); }} />
              <span><b>Share only with women</b>Only women can see and join your ride. The driver may be a man.</span>
            </label>)}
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
            <p className="hint">Online drivers within 3 km. Choose one and only that driver can accept for the first 2 minutes. After that, or if you choose none, any driver can accept.</p>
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
            <p className="muted">{rt ? `${rt.km} km by road · about ${rt.mins} min` : `${d.toFixed(1)} km (estimate)`}</p>
            {type === 'normal'
              ? <div className="fare">{rupee(fare(d))}</div>
              : <>
                  <div className="fare">{rupee(fare(d))} <span className="muted">riding alone</span></div>
                  <div className="opts">
                    {[1, 2, 3, 4].map(n => {
                      const each = Math.round(fare(d * (1 + 0.1 * (n - 1))) / n);
                      return (
                        <div key={n}>
                          <span>{n === 1 ? 'Alone' : `With ${n - 1} more rider${n > 2 ? 's' : ''}`}</span>
                          <b>{rupee(each)} each{n > 1 && fare(d) > each ? ` · save ${rupee(fare(d) - each)}` : ''}</b>
                        </div>
                      );
                    })}
                  </div>
                </>}
            {err && <p className="err">{err}</p>}
            {type === 'normal'
              ? <button className="btn" onClick={create('normal')}>{`Book cab${withDriver}`}</button>
              : <div className="row">
                  <button className="btn" onClick={find}>Find matching rides</button>
                  <button className="btn dark" onClick={create('shared')}>{`Start a new ${womenOnly ? 'women-only' : 'shared'} ride${withDriver}`}</button>
                </div>}
          </div>
        )}

        {matches && (
          <div className="card">
            <h3>{womenOnly ? 'Matching women-only rides' : 'Matching rides'}</h3>
            {!matches.length && <p className="muted">No {womenOnly && 'women-only '}rides match yet. A ride shows here when its pickup and drop are within 3 km of yours and its time is within 15 minutes. You can start a new shared ride and others can join you.</p>}
            {matches.map(m => (
              <div key={m._id} className="pax">
                <div className="row spread"><b>{m.pickup.label} to {m.drop.label}</b>{m.womenOnly && <span className="chip women">Women only</span>}</div>
                <div className="muted">{new Date(m.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {m.passengers.length} rider(s) · {m.driver ? 'driver assigned' : 'looking for driver'}</div>
                <button className="btn" onClick={join(m._id)}>Join this ride</button>
              </div>
            ))}
          </div>
        )}
      </div>
      <RideMap pickup={pickup} drop={drop} onPick={mapPick} height={460} route={rt?.points} drivers={pickup ? drivers : undefined} chosenId={chosen} onDriver={x => pickDriver(x.id)} />
    </div>
  );
}

// The chosen driver gets 2 minutes, then the ride opens to every driver (the backend decides when)
function waitText(r: Ride) {
  if (!r.requestedDriver) return 'Waiting for a driver to accept…';
  const left = r.chosenSecondsLeft ?? 0;
  if (left > 0) return `Waiting for ${r.requestedDriver.name} to accept… Opens to all drivers in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return `${r.requestedDriver.name} did not accept in 2 minutes, so your ride is now open to all drivers.`;
}

function Rides() {
  const [rides, setRides] = useState<Ride[]>([]);
  const [dpos, setDpos] = useState<CarPosition | null>(null);
  const [err, setErr] = useState('');
  const me = session.get()?.user.id;
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<string | null>(null); // the ride whose receipt is open
  const [link, setLink] = useState('');
  const [sos, setSos] = useState<'ask' | 'sent' | null>(null);
  const mineOf = (r: Ride) => r.passengers.find(p => p.user._id === me);
  const isActive = (r: Ride) => ['accepted', 'started'].includes(r.status) && mineOf(r);

  const load = async () => {
    const list = await api<Ride[]>('/rides/mine');
    setRides(list);
    const a = list.find(isActive);
    if (!a) return setDpos(null);
    try { setDpos(await api(`/rides/${a._id}/driver-location`)); } catch { setDpos(null); }
  };
  usePoll(load, 3000);

  const share = async (id: string) => {
    try {
      const { token } = await api(`/rides/${id}/share`, { method: 'POST' });
      const url = `${window.location.origin}${window.location.pathname}?track=${token}`;
      setLink(url);
      if (navigator.share) { try { await navigator.share({ title: 'Track my Split-Cab ride', url }); } catch { /* cancelled */ } }
      else { try { await navigator.clipboard.writeText(url); } catch { /* the link is shown anyway */ } }
    } catch (x) { setErr(msg(x)); }
  };
  const sendSos = async (id: string) => {
    try { await api(`/rides/${id}/sos`, { method: 'POST' }); setSos('sent'); }
    catch (x) { setErr(msg(x)); }
  };

  const loadRazorpay = () => new Promise<boolean>(res => {
    if (window.Razorpay) { res(true); return; }
    const el = document.createElement('script');
    el.src = 'https://checkout.razorpay.com/v1/checkout.js';
    el.onload = () => res(true); el.onerror = () => res(false);
    document.body.appendChild(el);
  });
  const payNow = (id: string) => async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (!(await loadRazorpay()) || !window.Razorpay) throw new Error('Could not load Razorpay');
      const o = await api(`/rides/${id}/pay/order`, { method: 'POST' });
      new window.Razorpay({
        key: o.keyId, amount: o.amount, currency: o.currency, order_id: o.orderId,
        name: 'Split-Cab', description: 'Your share of the ride', theme: { color: '#12161c' },
        modal: { ondismiss: () => setBusy(false) },
        handler: async (resp: RazorpayReply) => {
          try { await api(`/rides/${id}/pay/verify`, { method: 'POST', body: resp }); await load(); }
          catch (e) { window.alert(msg(e)); }
          setBusy(false);
        }
      }).open();
    } catch (e) { setBusy(false); window.alert(msg(e)); }
  };

const act = (id: string, what: string) => async () => {
  if (busy) return;
  setBusy(true); setErr('');
  try { await api(`/rides/${id}/${what}`, { method: 'POST' }); await load(); }
  catch (x) { setErr(msg(x)); }
  setBusy(false);
};

  if (receipt) return <Receipt rideId={receipt} back={() => setReceipt(null)} />;
  if (!rides.length) return <p className="muted">No rides yet. Book one from the first tab.</p>;
  const active = rides.find(isActive);
  const activeMine = active && mineOf(active);
  const ago = dpos?.at ? Math.max(0, Math.round((Date.now() - +new Date(dpos.at)) / 1000)) : null;

  return (
    <>
      {err && <p className="err">{err}</p>}
      {active && activeMine && (
        <div className="card sel">
          <div className="row spread">
            <h3>{active.status === 'started' ? 'You are on your way' : 'Your cab is on the way'}</h3>
            <span className={'chip ' + active.status}>{active.status}</span>
          </div>
          <p className="muted">
            {dpos ? `${dpos.name} · location updated ${ago}s ago` : 'Waiting for the driver’s location…'}
          </p>
          <RideMap pickup={activeMine.pickup} drop={activeMine.drop} car={dpos} carLabel="Driver" height={320} />
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn dark" onClick={() => share(active._id)}>Share trip</button>
            <button className="btn bad" onClick={() => setSos(sos ? null : 'ask')}>SOS</button>
          </div>
          {link && <p className="hint">Trip link ready (copied if your browser allows it): <b style={{ wordBreak: 'break-all' }}>{link}</b></p>}
          {sos && (
            <div className="sos-box">
              {sos === 'ask'
                ? <>
                    <b>Do you need help?</b>
                    <p className="muted">If you are in danger, call 112 now. You can also alert Split-Cab, and the admin will see this ride flagged.</p>
                    <div className="row">
                      <a className="btn bad" href="tel:112">Call 112</a>
                      <button className="btn dark" onClick={() => sendSos(active._id)}>Alert Split-Cab</button>
                      <button className="btn line" onClick={() => setSos(null)}>I am safe</button>
                    </div>
                  </>
                : <>
                    <b>Split-Cab has been alerted.</b>
                    <p className="muted">The ride is flagged in the admin panel. If you are in danger, call 112 now, and share your trip link with someone you trust.</p>
                    <div className="row"><a className="btn bad" href="tel:112">Call 112</a><button className="btn dark" onClick={() => share(active._id)}>Share trip</button></div>
                  </>}
            </div>
          )}
        </div>
      )}
      {rides.map(r => {
        const mine = mineOf(r);
        if (!mine) return null;
        return (
          <div className="card" key={r._id}>
            <div className="row spread">
              <h3>{mine.pickup.label} to {mine.drop.label}</h3>
              <span>{r.womenOnly && <span className="chip women">Women only</span>} <span className={'chip ' + r.type}>{r.type}</span> <span className={'chip ' + r.status}>{r.status}</span></span>
            </div>
            <p>{r.driver ? <>Driver: <b>{r.driver.name}</b> · {r.driver.vehicle?.model} · {r.driver.vehicle?.plate}</> : <span className="muted">{r.status === 'cancelled' ? 'No driver was assigned.' : waitText(r)}</span>}</p>
            <p>Riders: {r.passengers.map(p => p.user.name).join(', ')} ({r.passengers.length} on board)</p>
            <p>Your fare: <b>{rupee(mine.share)}</b> {mine.soloFare > mine.share && <span className="chip ok">You save {rupee(mine.soloFare - mine.share)}</span>} <span className="muted">· cab total {rupee(r.totalFare)}</span></p>
               <div className="row">
              {r.status === 'completed' && (mine.paid ? <span className="chip ok">Paid</span> : <button className="btn ok" disabled={busy} onClick={payNow(r._id)}>{busy ? 'Please wait…' : `Pay ${rupee(mine.share)} (test mode)`}</button>)}
              {r.status === 'completed' && <button className="btn line" onClick={() => setReceipt(r._id)}>View receipt</button>}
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
// Public page opened from a shared trip link: no login needed
function Track({ token }: { token: string }) {
  const [t, setT] = useState<Trip | null | undefined>(undefined);
  usePoll(async () => {
    try { setT(await api<Trip>(`/track/${token}`)); }
    catch (e) { if (/not active/i.test(msg(e))) setT(null); }
  }, 4000);
  if (t === undefined) return <p className="muted">Loading the trip…</p>;
  if (t === null) return <div className="card"><h3>Trip link not active</h3><p className="muted">This link is wrong or the ride is no longer available.</p></div>;
  const ago = t.car?.at ? Math.max(0, Math.round((Date.now() - +new Date(t.car.at)) / 1000)) : null;
  return (
    <div className="card sel">
      <div className="row spread"><h3>Live trip</h3><span className={'chip ' + t.status}>{t.status}</span></div>
      {t.sos && <p className="err">The rider pressed SOS. Please call them now.</p>}
      <p><b>{t.pickup?.label} to {t.drop?.label}</b></p>
      <p>{t.driver ? <>Driver: <b>{t.driver.name}</b> · {t.driver.model} · {t.driver.plate}</> : <span className="muted">Waiting for a driver to accept…</span>}</p>
      <p className="muted">{t.car ? `Cab location updated ${ago}s ago` : t.status === 'completed' ? 'The trip is complete.' : 'The cab location will appear once a driver is on the way.'}</p>
      <RideMap pickup={t.pickup} drop={t.drop} car={t.car} carLabel="Cab" height={380} />
    </div>
  );
}

function Stars({ n }: { n: number }) {
  return <span className="stars-ro" aria-label={`${n} out of 5`}>{'★'.repeat(n)}{'☆'.repeat(5 - n)}</span>;
}

function RateBox({ rideId, to, who, onDone }: RateBoxProps) {
  const [stars, setStars] = useState(0);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const send = async () => {
    if (!stars || busy) return;
    setBusy(true); setErr('');
    try { await api(`/rides/${rideId}/rate`, { method: 'POST', body: { to, stars, comment: text } }); onDone(); }
    catch (e) { setErr(msg(e)); setBusy(false); }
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