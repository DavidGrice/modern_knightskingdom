'use client';
// The gates: who one is, a new name, or a guest whose game stays in this browser.
import { useState } from 'react';
import { useAppStore } from '@/game/store/appStore';
import { Masthead, useKnightAtTheDoor } from '../door/FrontDoor';
import { RICHARD } from '../door/knight';
import { Button, Card, Field, Tabs, type Tab } from '../ui/kit';

type Mode = 'login' | 'register';
const TABS: readonly Tab<Mode>[] = [
  { id: 'login', name: 'Sign in', mark: 'key' },
  { id: 'register', name: 'Create account', mark: 'quill' },
];
const ENTER: Record<Mode, string> = { login: 'Enter the kingdom', register: 'Swear the oath' };

export default function AuthStack() {
  const [mode, setMode] = useState<Mode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const setUser = useAppStore((s) => s.setUser);
  const setGuest = useAppStore((s) => s.setGuest);
  const resetTo = useAppStore((s) => s.resetTo);
  useKnightAtTheDoor(RICHARD);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const res = await fetch(`/api/auth/${mode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok || !data?.user) {
      setError(data?.error ?? 'Could not reach the castle gates. Try again.');
      return;
    }
    const me = await fetch('/api/auth/me').then((r) => r.json()).catch(() => null);
    // CLN-09 · a save we could not ask about counts as one: the menu reads it for itself, and asks before a new game is
    // written over it
    setUser(data.user, typeof me?.hasSave === 'boolean' ? me.hasSave : true);
    resetTo('menu');
  }

  function playAsGuest() {
    setUser(null);
    setGuest(true);
    resetTo('menu');
  }

  return (
    <>
      <div className="door-page">
        <Masthead />
        <Card className="door-sign">
          <Tabs label="Who are you?" tabs={TABS} on={mode} onPick={(id) => { setMode(id); setError(''); }} />
          <form onSubmit={submit}>
            <Field label="Name" value={username} onChange={(e) => setUsername(e.target.value)} maxLength={20} autoComplete="username" autoFocus />
            <Field
              label="Secret word" type="password" value={password} onChange={(e) => setPassword(e.target.value)} maxLength={64}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
            <output role="alert">{error}</output>
            <Button type="submit" kind="main" mark="keep" large wide disabled={busy || !username || !password}>
              {busy ? 'Entering…' : ENTER[mode]}
            </Button>
          </form>
          <Button kind="quiet" onClick={playAsGuest}>Play as guest, saved in this browser</Button>
        </Card>
      </div>
      <div className="door-version">v0.4</div>
    </>
  );
}
