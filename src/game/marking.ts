// The player marks the enemies in sight (game/markedFoes.ts): what the key asks for, and what comes of it.
//
// Who is in sight only the camera knows. So the key asks, and the next frame of the game's world looks
// (components/combat/Marking.tsx) and answers here.
import { audio } from '@/lib/audio';
import { counted } from '@/lib/words';
import { bark } from './barks';
import { foeCalled, type EnemyData } from './combat';
import { markFoes } from './markedFoes';
import { useGameStore } from './store/gameStore';
import { onSessionReset } from './store/sessionHooks';
import { guardsHome } from './data/villagers';

export const marking = {
  /** the key was pressed, and nobody has looked yet */
  asked: false,
};

export function askToMark(): void {
  marking.asked = true;
}
onSessionReset(() => { marking.asked = false; });

/** Whether this is somebody to be marked: not the falling, and not Storm, whose duel is settled sword to sword and who has
 *  nobody called to it. */
export const markable = ({ kind, mob }: EnemyData): boolean => kind !== 'storm' && mob.state !== 'dying';

const NOBODY = 'There is nobody to mark here.';

/** Marks who was in sight, each so far off (metres), and `focus` as the one the player looks at. */
export function markSeen(seen: readonly { foe: EnemyData; far: number }[], focus: EnemyData | null): void {
  const st = useGameStore.getState();
  if (!seen.length) {
    // (said once, however often the key is pressed)
    if (!st.notifications.some(({ text }) => text === NOBODY)) st.notify(NOBODY);
    return;
  }
  const fresh = new Set(markFoes(seen.map(({ foe, far }) => ({ id: foe.id, far })), focus?.id ?? null, st.gifts.markPlus));
  audio.play('brick_link', 0.6);
  // the defenders hear it at home, where they fight
  if (!st.destination && st.villagers.some(guardsHome)) bark('orderHeard');
  const news = seen.filter(({ foe }) => fresh.has(foe.id));
  if (news.length) st.notify(`Marked ${news.length === 1 ? foeCalled(news[0].foe) : counted(news.length, 'enemy', 'enemies')}.`, false, 'marked');
}
