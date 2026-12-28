import { useEffect, useState, type ReactNode } from 'react';
import type { User } from './lib';

interface ShellProps {
  title: string;
  user?: User | null;
  out?: () => void; // log out
  children?: ReactNode;
}

// Where the public home page lives. Locally this default works; when deployed set VITE_HOME_URL.
const LOCAL = ['localhost', '127.0.0.1'].includes(window.location.hostname);
const HOME: string = import.meta.env.VITE_HOME_URL || (LOCAL ? 'http://localhost:5170' : '/');

export default function Shell({ title, user, out, children }: ShellProps) {
  const [dark, setDark] = useState(() => { try { return localStorage.getItem('splitcab-theme') === 'dark'; } catch { return false; } });
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    try { localStorage.setItem('splitcab-theme', dark ? 'dark' : 'light'); } catch { /* ignore */ }
  }, [dark]);
  useEffect(() => {
    document.documentElement.dataset.role = title.toLowerCase();
    document.title = 'Split-Cab · ' + title;
  }, [title]);

  return (
    <>
      <header className="top">
        <a href={HOME} className="brand" style={{ color: 'inherit', textDecoration: 'none' }} title="Back to home">
          <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
            <circle cx="13" cy="17" r="10" fill="var(--accent, #ffc933)" />
            <circle cx="21" cy="17" r="10" fill="#fff" fillOpacity=".92" />
            <path d="M17 8.4a10 10 0 0 1 0 17.2 10 10 0 0 1 0-17.2z" fill="#12161c" />
          </svg>
          <span>Split-Cab</span>
        </a>
        <span className="role">{title}</span>
        <span className="grow" />
        <button className="btn ghost" style={{ marginRight: 10 }} onClick={() => setDark(!dark)} title="Switch light and dark">{dark ? '☀ Light' : '☾ Dark'}</button>
        {user ? (
          <div className="who">
            <span className="avatar">{user.name?.[0]?.toUpperCase()}</span>
            <span className="name">{user.name}</span>
            <button className="btn ghost" onClick={out}>Log out</button>
          </div>
        ) : (
          <a href={HOME} style={{ color: '#b8c0cc', fontSize: 14, textDecoration: 'none' }}>← Back to home</a>
        )}
      </header>
      <main>{children}</main>
    </>
  );
}
