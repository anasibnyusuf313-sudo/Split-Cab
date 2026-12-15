import { useState } from 'react';
import Shell from './Shell';
import Auth from './Auth';
import { api, session, usePoll, rupee } from './lib';

export default function App() {
  const [user, setUser] = useState(session.get()?.user);
  const out = () => { session.clear(); setUser(null); };
  return (
    <Shell title="Admin" user={user} out={out}>
      {user ? <Panel /> : <Auth role="admin" hint="Demo login: 9000000000 / admin123" onDone={setUser} />}
    </Shell>
  );
}

function Panel() {
  const [stats, setStats] = useState({});
  const [drivers, setDrivers] = useState([]);
  const [users, setUsers] = useState([]);
  const [rides, setRides] = useState([]);
  const [tab, setTab] = useState('drivers');
  usePoll(async () => {
    setStats(await api('/admin/stats')); setDrivers(await api('/admin/drivers'));
    setUsers(await api('/admin/users')); setRides(await api('/admin/rides'));
  }, 4000);
  const reject = id => async () => {
  if (!window.confirm('Reject this driver application? The account will be deleted.')) return;
  try {
    await api(`/admin/drivers/${id}`, { method: 'DELETE' });
    window.location.reload();
  } catch (e) {
    window.alert(e.message || 'Could not reject driver');
  }
};
  const approve = (id, approved) => async () => {
    await api(`/admin/drivers/${id}/approve`, { method: 'PATCH', body: { approved } });
    setDrivers(await api('/admin/drivers'));
  };
  const tabs = ['drivers', 'rides', 'passengers'];

  return (
    <>
      <div className="stats">
        {[['Passengers', stats.passengers], ['Drivers', stats.drivers], ['Awaiting approval', stats.pendingDrivers],
          ['Rides', stats.rides], ['Shared rides', stats.sharedRides], ['Completed fares', rupee(stats.revenue)]]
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
          <tr key={r._id}><td>{r.pickup.label} to {r.drop.label}</td><td><span className={'chip ' + r.type}>{r.type}</span></td>
            <td>{r.passengers.map(p => p.user?.name).join(', ')}</td><td>{r.driver?.name || '-'}</td><td>{rupee(r.totalFare)}</td>
            <td><span className={'chip ' + r.status}>{r.status}</span></td></tr>))}
      </tbody></table>}

      {tab === 'passengers' && <table><thead><tr><th>Name</th><th>Phone</th><th>Rating</th></tr></thead><tbody>
        {users.map(u => <tr key={u._id}><td>{u.name}</td><td>{u.phone}</td><td>{u.rating}</td></tr>)}
      </tbody></table>}
    </>
  );
}
