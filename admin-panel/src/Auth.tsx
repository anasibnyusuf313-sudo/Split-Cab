import { useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { api, session, GENDERS, type Role, type Session, type User } from './lib';

interface AuthProps {
  role: Role;
  hint?: ReactNode;
  onDone: (user: User) => void;
}
interface AuthForm {
  name: string;
  phone: string;
  password: string;
  gender: string;
  model: string;
  plate: string;
  seats: number | string; // starts as 4, and becomes text once the user types
}

const COPY: Record<Role, { title: ReactNode; text: string; perks: string[] }> = {
  passenger: {
    title: <>Ride together.<br /><em>Save together.</em></>,
    text: 'Match with people travelling your way and split the fare automatically.',
    perks: ['Find shared rides on your route', 'Pay only your fair share', 'Verified drivers and live ride status']
  },
  driver: {
    title: <>Fill every seat.<br /><em>Earn more per trip.</em></>,
    text: 'Accept shared rides, see the full route up front and track your earnings.',
    perks: ['See every passenger and pickup', 'Seat management built in', 'Daily and total earnings']
  },
  admin: {
    title: <>Keep every ride<br /><em>safe and smooth.</em></>,
    text: 'Verify drivers, monitor shared rides and keep the platform healthy.',
    perks: ['Approve or revoke drivers', 'Watch rides and fares live', 'One view of the whole platform']
  }
};

export default function Auth({ role, hint, onDone }: AuthProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [f, setF] = useState<AuthForm>({ name: '', phone: '', password: '', gender: '', model: '', plate: '', seats: 4 });
  const [err, setErr] = useState('');
  const set = (k: keyof AuthForm) => (e: ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const c = COPY[role];

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setErr('');
    try {
      const body = mode === 'login'
        ? { phone: f.phone, password: f.password }
        : { name: f.name, phone: f.phone, password: f.password, role,
            gender: role === 'passenger' ? f.gender : undefined,
            vehicle: role === 'driver' ? { model: f.model, plate: f.plate, seats: +f.seats } : undefined };
      const d = await api<Session>('/auth/' + mode, { method: 'POST', body });
      if (d.user.role !== role) throw new Error(`This is the ${role} app. Please use the ${d.user.role} app.`);
      session.set(d); onDone(d.user);
    } catch (x) { setErr((x as Error).message); }
  }

  return (
    <div className="authwrap">
      <section className="hero">
        <h1>{c.title}</h1>
        <p>{c.text}</p>
        <ul>{c.perks.map(p => <li key={p}>{p}</li>)}</ul>
        <div className="lane" />
      </section>

      <form className="card auth" onSubmit={submit}>
        <h2>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
        {mode === 'register' && <label>Full name<input value={f.name} onChange={set('name')} required /></label>}
        <label>Admin ID<input value={f.phone} onChange={set('phone')} autoComplete="username" required /></label>
        <label>Password<input type="password" value={f.password} onChange={set('password')} required /></label>
        {mode === 'register' && role === 'passenger' && (
          <label>Gender
            <select value={f.gender} onChange={e => setF({ ...f, gender: e.target.value })} required>
              <option value="">Choose one</option>
              {GENDERS.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
            </select>
          </label>)}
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
    </div>
  );
}
