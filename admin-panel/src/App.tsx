import { useEffect, useState } from 'react';
import Shell from './Shell';
import Auth from './Auth';
import { api, session, usePoll, rupee, GENDERS } from './lib';
import type { Driver, Gender, Person, Ride, User } from './lib';

interface Stats { passengers?: number; drivers?: number; pendingDrivers?: number; rides?: number; sharedRides?: number; sosRides?: number; revenue?: number }
interface DriverAccount extends Driver { approved: boolean }
interface PassengerAccount extends Person { gender?: Gender }
type Tab = 'drivers' | 'rides' | 'passengers';

const msg = (x: unknown) => (x as Error).message;
const when = (t?: string) => (t ? new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

export default function App() {
  const [user, setUser] = useState<User | null>(session.get()?.user ?? null);
  const out = () => { session.clear(); setUser(null); };
  return (
    <Shell title="Admin" user={user} out={out}>
     {user ? <Panel /> : <Auth role="admin" hint="" onDone={setUser} />}
    </Shell>
  );
}

function Panel() {
  const [stats, setStats] = useState<Stats>({});
  const [drivers, setDrivers] = useState<DriverAccount[]>([]);
  const [users, setUsers] = useState<PassengerAccount[]>([]);
  const [rides, setRides] = useState<Ride[]>([]);
  const [tab, setTab] = useState<Tab>('drivers');
  usePoll(async () => {
    setStats(await api('/admin/stats')); setDrivers(await api('/admin/drivers'));
    setUsers(await api('/admin/users')); setRides(await api('/admin/rides'));
  }, 4000);
  const reject = (id: string) => async () => {
  if (!window.confirm('Reject this driver application? The account will be deleted.')) return;
  try {
    await api(`/admin/drivers/${id}`, { method: 'DELETE' });
    window.location.reload();
  } catch (e) {
    window.alert(msg(e) || 'Could not reject driver');
  }
};
  const approve = (id: string, approved: boolean) => async () => {
    await api(`/admin/drivers/${id}/approve`, { method: 'PATCH', body: { approved } });
    setDrivers(await api('/admin/drivers'));
  };
  const setGender = async (u: PassengerAccount, gender: string) => {
    try { await api(`/admin/users/${u._id}/gender`, { method: 'PATCH', body: { gender } }); setUsers(await api('/admin/users')); }
    catch (e) { window.alert(msg(e)); }
  };
  const tabs: Tab[] = ['drivers', 'rides', 'passengers'];

  return (
    <>
      <SosAlerts />
      <div className="stats">
        {[['Passengers', stats.passengers], ['Drivers', stats.drivers], ['Awaiting approval', stats.pendingDrivers],
          ['Rides', stats.rides], ['Shared rides', stats.sharedRides], ['Open SOS alerts', stats.sosRides], ['Completed fares', rupee(stats.revenue)]]
          .map(([k, v]) => <div className="stat" key={k}><span className="muted">{k}</span><b>{v ?? '…'}</b></div>)}
      </div>
      <nav className="tabs">{tabs.map(t => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}</nav>

      {tab === 'drivers' && <table><thead><tr><th>Name</th><th>Phone</th><th>Vehicle</th><th>Seats</th><th>Status</th><th></th></tr></thead><tbody>
        {drivers.map(d => (
          <tr key={d._id}><td>{d.name}</td><td>{d.phone}</td><td>{d.vehicle?.model} · {d.vehicle?.plate}</td><td>{d.vehicle?.seats}</td>
            <td><span className={'chip ' + (d.approved ? 'ok' : 'requested')}>{d.approved ? 'Approved' : 'Pending'}</span></td>
                        <td>{d.approved ? <button className="btn line" onClick={approve(d._id, false)}>Revoke</button> : <><button className="btn ok" onClick={approve(d._id, true)}>Approve</button> <button className="btn line" style={{ marginLeft: 8, color: '#c0392b', borderColor: '#c0392b' }} onClick={reject(d._id)}>Reject</button></>}</td></tr>))}
      </tbody></table>}

      {tab === 'rides' && <table><thead><tr><th>Route</th><th>Type</th><th>Riders</th><th>Driver</th><th>Fare</th><th>Status</th></tr></thead><tbody>
        {rides.map(r => (
          <tr key={r._id}><td>{r.pickup.label} to {r.drop.label}</td><td><span className={'chip ' + r.type}>{r.type}</span>{r.womenOnly && <> <span className="chip women">Women only</span></>}</td>
            <td>{r.passengers.map(p => p.user?.name).join(', ')}</td><td>{r.driver?.name || '-'}</td><td>{rupee(r.totalFare)}</td>
            <td><span className={'chip ' + r.status}>{r.status}</span>{r.sos?.at && <> <span className={'chip ' + (r.sos.handledAt ? '' : 'bad')}>{r.sos.handledAt ? 'SOS handled' : 'SOS'}</span></>}</td></tr>))}
      </tbody></table>}

      {tab === 'passengers' && <table><thead><tr><th>Name</th><th>Phone</th><th>Gender</th><th>Rating</th></tr></thead><tbody>
        {users.map(u => <tr key={u._id}><td>{u.name}</td><td>{u.phone}</td>
          <td><select aria-label={`Gender of ${u.name}`} value={u.gender || ''} onChange={e => setGender(u, e.target.value)}>
            <option value="" disabled>Not answered</option>
            {GENDERS.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
          </select></td><td>{u.rating}</td></tr>)}
      </tbody></table>}
    </>
  );
}

// Every SOS that nobody has dealt with yet. It sits above the tabs, so the admin sees it on any screen.
function SosAlerts() {
  const [alerts, setAlerts] = useState<Ride[]>([]);
  const [offline, setOffline] = useState(false);
  const [err, setErr] = useState('');
  const load = async () => {
    try { setAlerts(await api<Ride[]>('/admin/sos')); setOffline(false); }
    catch { setOffline(true); }
  };
  usePoll(load, 3000);

  // Show the count on the browser tab too, in case the admin is looking at another page
  useEffect(() => {
    document.title = (alerts.length ? `(${alerts.length}) SOS · ` : '') + 'Split-Cab · Admin';
    return () => { document.title = 'Split-Cab · Admin'; };
  }, [alerts.length]);

  const handled = (r: Ride) => async () => {
    if (!window.confirm(`Mark the SOS from ${r.sos?.by?.name || 'this passenger'} as handled?`)) return;
    setErr('');
    try { await api(`/admin/rides/${r._id}/sos`, { method: 'PATCH', body: { at: r.sos?.at } }); }
    catch (x) { setErr(msg(x)); }
    await load();
  };

  return (
    <div role="alert">
      {offline && <p className="err">Could not check for SOS alerts. Trying again…</p>}
      {err && <p className="err">{err}</p>}
      {alerts.map(r => {
        const by = r.sos?.by, d = r.driver, at = d?.location;
        const others = r.passengers.filter(p => p.user && p.user._id !== by?._id).map(p => p.user.name);
        return (
          <div className="card sos-alert" key={r._id}>
            <div className="row spread">
              <h3>SOS from {by?.name || 'a passenger'}</h3>
              <span><span className="chip bad">SOS</span> <span className={'chip ' + r.status}>{r.status}</span></span>
            </div>
            <p>Pressed at <b>{when(r.sos?.at)}</b> · {r.pickup.label} to {r.drop.label}</p>
            <p>Passenger: <b>{by?.name || 'Unknown'}</b>{by?.phone && <> · <a href={`tel:${by.phone}`}>{by.phone}</a></>}{others.length > 0 && ` · riding with ${others.join(', ')}`}</p>
            <p>{d
              ? <>Driver: <b>{d.name}</b>{d.phone && <> · <a href={`tel:${d.phone}`}>{d.phone}</a></>} · {d.vehicle?.model} · {d.vehicle?.plate}</>
              : 'No driver has accepted this ride yet.'}</p>
            {at?.lat != null && <p>Driver’s last location: <a href={`https://www.google.com/maps?q=${at.lat},${at.lng}`} target="_blank" rel="noreferrer">open in Google Maps</a> <span className="hint">(updated {when(at.at)})</span></p>}
            <button className="btn bad" onClick={handled(r)}>Mark as handled</button>
          </div>
        );
      })}
    </div>
  );
}
