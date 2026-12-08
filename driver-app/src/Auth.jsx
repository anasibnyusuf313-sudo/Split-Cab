import { useState } from 'react';
import { api, session } from './lib';

export default function Auth({ role, hint, onDone }) {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', phone: '', password: '', model: '', plate: '', seats: 4 });
  const [err, setErr] = useState('');
  const set = k => e => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault(); setErr('');
    try {
      const body = mode === 'login'
        ? { phone: f.phone, password: f.password }
        : { name: f.name, phone: f.phone, password: f.password, role,
            vehicle: role === 'driver' ? { model: f.model, plate: f.plate, seats: +f.seats } : undefined };
      const d = await api('/auth/' + mode, { method: 'POST', body });
      if (d.user.role !== role) throw new Error(`This is the ${role} app. Please use the ${d.user.role} app.`);
      session.set(d); onDone(d.user);
    } catch (x) { setErr(x.message); }
  }

  return (
    <form className="card auth" onSubmit={submit}>
      <h2>{mode === 'login' ? 'Log in' : 'Create account'}</h2>
      {mode === 'register' && <label>Full name<input value={f.name} onChange={set('name')} required /></label>}
      <label>Phone number<input value={f.phone} onChange={set('phone')} required /></label>
      <label>Password<input type="password" value={f.password} onChange={set('password')} required /></label>
      {mode === 'register' && role === 'driver' && <>
        <label>Vehicle model<input value={f.model} onChange={set('model')} required /></label>
        <label>Number plate<input value={f.plate} onChange={set('plate')} required /></label>
        <label>Passenger seats<input type="number" min="1" max="8" value={f.seats} onChange={set('seats')} /></label>
      </>}
      {err && <p className="err">{err}</p>}
      <button className="btn">{mode === 'login' ? 'Log in' : 'Register'}</button>
      {role !== 'admin' && (
        <button type="button" className="link" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setErr(''); }}>
          {mode === 'login' ? 'New here? Create an account' : 'Have an account? Log in'}
        </button>)}
      <p className="hint">{hint}</p>
    </form>
  );
}
