function Rides() {
  const [rides, setRides] = useState([]);
  const [dpos, setDpos] = useState(null);
  const [err, setErr] = useState('');
  const me = session.get().user.id;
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
    try {
      if (!(await loadRazorpay())) throw new Error('Could not load Razorpay');
      const o = await api(`/rides/${id}/pay/order`, { method: 'POST' });
      new window.Razorpay({
        key: o.keyId, amount: o.amount, currency: o.currency, order_id: o.orderId,
        name: 'Split-Cab', description: 'Your share of the ride', theme: { color: '#12161c' },
        handler: async resp => {
          try { await api(`/rides/${id}/pay/verify`, { method: 'POST', body: resp }); load(); }
          catch (e) { window.alert(e.message); }
        }
      }).open();
    } catch (e) { window.alert(e.message); }
  };

  const act = (id, what) => async () => { setErr(''); try { await api(`/rides/${id}/${what}`, { method: 'POST' }); load(); } catch (x) { setErr(x.message); } };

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
            <p>{r.driver ? <>Driver: <b>{r.driver.name}</b> · {r.driver.vehicle?.model} · {r.driver.vehicle?.plate}</> : <span className="muted">Waiting for a driver to accept…</span>}</p>
            <p>Riders: {r.passengers.map(p => p.user.name).join(', ')} ({r.passengers.length} on board)</p>
            <p>Your fare: <b>{rupee(mine.share)}</b> {mine.soloFare > mine.share && <span className="chip ok">You save {rupee(mine.soloFare - mine.share)}</span>} <span className="muted">· cab total {rupee(r.totalFare)}</span></p>
            <div className="row">
              {r.status === 'completed' && (mine.paid ? <span className="chip ok">Paid</span> : <button className="btn ok" onClick={payNow(r._id)}>Pay {rupee(mine.share)} (test mode)</button>)}
              {['requested', 'accepted'].includes(r.status) && <button className="btn line" onClick={act(r._id, 'cancel')}>Cancel</button>}
            </div>
          </div>
        );
      })}
    </>
  );
}
export default function App() {
  const [user, setUser] = useState(session.get()?.user || null);
  const [tab, setTab] = useState('book');
  if (!user) return <Auth role="passenger" hint="" onDone={setUser} />;
  return (
    <Shell user={user} onLogout={() => { session.clear(); setUser(null); }}>
      <div className="tabs">
        <button className={tab === 'book' ? 'on' : ''} onClick={() => setTab('book')}>Book</button>
        <button className={tab === 'rides' ? 'on' : ''} onClick={() => setTab('rides')}>My rides</button>
      </div>
      {tab === 'book' ? <Book /> : <Rides />}
    </Shell>
  );
}