import { currentScreen, useAppStore } from '@/game/store/appStore';
import { hearTime } from '@/lib/serverClock';

/** As the page opens: whoever is still signed in goes straight to their menu. On a slow connection that is known only after a while, and
 *  whoever has gone on by then, as a guest or by signing in again, stays where they are. */
export async function restoreSession(): Promise<void> {
  const answer = await fetch('/api/auth/me').catch(() => null);
  hearTime(answer);
  const known = await answer?.json().catch(() => null);
  const app = useAppStore.getState(), { guest, user, setUser, resetTo } = app;
  if (!known?.user || guest || user || currentScreen(app) !== 'auth') return;
  setUser(known.user, known.hasSave);
  resetTo('menu');
}
