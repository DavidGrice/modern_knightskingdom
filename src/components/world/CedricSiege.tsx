'use client';
// Cedric's Siege — the homestead half of Cedric's two-part arc. Once
// unlocked (game/cedricSiege.ts's tier gate), a nightly roll can bring his
// FULL war party — and his siege engines — down on the homestead, mirroring
// DragonSiegeController.tsx's own nightly-roll shape exactly. Weathering this never
// jails him: only his final stand (game/interaction/performAction.ts's challenge_cedric
// handler, upgraded once cedricFinalStandReady) does that — see combat.ts's
// `finalStand` flag, which is what keeps him alive to fight another night
// here. Wave 38 (A1): jailing him isn't permanent any more either — this
// file also rolls his jailbreak (below), which can put him right back in
// this same rotation for a tier-scaled rematch.
import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '@/game/store/gameStore';
import { ofRaid, useEnemyStore, type EnemyKind } from '@/game/combat';
import { nightNow } from '@/game/dayRollover';
import { worldEnv } from '@/game/env';
import { audio } from '@/lib/audio';
import { bark, newRaid } from '@/game/barks';
import type { ItemId } from '@/game/types';
import { roadEntry } from '@/game/data/road';
import { newEngine } from '@/game/engines';
import { yawTo } from '@/game/facing';
import { takeAim, throwAtMark, type FoesEngine } from '@/game/foesEngines';
import { homeGroundY } from '@/game/ground';
import { resetRaiderRam, raiderRamState } from '@/game/raiderRam';
import { CEDRIC_CAMP } from '@/game/data/world';
import { onKnockOut } from '@/game/knockOutHooks';
import { majorEventOn } from '@/game/majorEvents';
import { cedricSiegeAllowed, cedricJailbreakAllowed, cedricWarState } from '@/game/cedricSiege';
import { difficultyState, MOUNTED_RAIDER_TIER } from '@/game/difficulty';
import { BOSS_ENCOUNTERS } from '@/game/bossEncounter';
import { pick } from '@/lib/rng';
import { exposeDebug } from '@/lib/debugHooks';
import { SetUpEngine } from './Engine';
import { useWorldFrame } from './useWorldFrame';

/** final stand: seconds after the escort arrives before a single wave-2
 *  reinforcement rushes in, if he's still standing — Wave 38 (A1): promoted
 *  from this file's own local constant into the shared boss shape, so a
 *  future boss reads the same field instead of inventing its own. */
const FINAL_STAND_REINFORCE_AT = BOSS_ENCOUNTERS.cedric.reinforceAt ?? 20;

const SIEGE_SECONDS = 70;
const ROLL_CHANCE = 0.22;
/** Wave 38 (A1): once cedricJailbreakAllowed's own cooldown has elapsed, the
 *  odds a given eligible night is the one he actually breaks out — tunable. */
const JAILBREAK_ROLL_CHANCE = 0.3;
/** his two engines that work by themselves: where each is set up beside the end of the road (metres from it), and how long
 *  until it first throws (seconds) */
const ENGINES = [{ type: 'oc6096-4', x: 6, z: 2, first: 5 }, { type: 'oc1289', x: -6, z: -2, first: 9 }] as const;
/** how hard they hit — no wood/stone filtering (unlike the dragon's
 *  breath): a catapult stone does not care what it lands on. Stone still
 *  helps indirectly, since maxHpFor/maxHpForPart scale off material cost. */
const ENGINE_DAMAGE = 16;
/** how long one takes to be loaded again (seconds): this, or up to 4 more */
const LOADING = 14;
const ARMORY_DROPS: ItemId[] = ['helmet', 'chestplate', 'sword', 'shield', 'crossbow'];

/** The player is knocked out while his war party is there: it is gone from the field with the fight then (combat/playerDamage.ts),
 *  and nobody has beaten it. */
let whenYouFall: () => void = () => {};
onKnockOut(() => whenYouFall());

function WarParty({ onDone }: { onDone: (routed: boolean) => void }) {
  const [guns] = useState(() => {
    const entry = roadEntry();
    return ENGINES.map(({ type, x, z, first }) => {
      const at = { x: entry.x + x, z: entry.z + z };
      const engine: FoesEngine = newEngine(type, { ...at, y: homeGroundY(at.x, at.z) }, yawTo(at, { x: 0, z: 0 }));
      return { engine, left: first as number };
    });
  });
  const t = useRef(0);
  const done = useRef(false);

  const finish = (routed: boolean) => {
    if (done.current) return;
    done.current = true;
    onDone(routed);
  };

  useWorldFrame((_, dt) => {
    if (done.current) return;
    const st = useGameStore.getState();
    t.current += dt;
    if (t.current >= SIEGE_SECONDS) { finish(false); return; }

    // repel check: the whole war party is gone — he broke and fled (see the
    // finalStand-gated flee guard in game/enemyAi/movement.ts), same as "all raiders gone"
    // already means for an ordinary raid
    const raiders = useEnemyStore.getState().enemies.filter(ofRaid);
    if (raiders.length === 0) { finish(true); return; }

    for (const gun of guns) {
      gun.left -= dt;
      if (!takeAim(gun.engine, st, gun.left, dt) || gun.left > 0) continue;
      gun.left = LOADING + Math.random() * 4;
      throwAtMark(gun.engine, ENGINE_DAMAGE, "was knocked down by Cedric's siege engines");
    }
  });

  return guns.map(({ engine }) => <SetUpEngine key={engine.type} engine={engine} />);
}

export default function CedricSiege() {
  const destination = useGameStore((s) => s.destination);
  const [active, setActive] = useState(false);
  const lastNightChecked = useRef<number | null>(null);
  const lastJailbreakChecked = useRef<number | null>(null);
  const endRef = useRef<(routed: boolean, youFell?: boolean) => void>(() => {});
  const finalStandT = useRef(0);
  const finalStandWasActive = useRef(false);

  const end = (routed: boolean, youFell = false) => {
    if (!cedricWarState.active) return; // (it has ended already)
    cedricWarState.active = false;
    raiderRamState.active = false;
    setActive(false);
    const st = useGameStore.getState();
    st.recordCedricSiege(routed);
    if (routed) {
      st.addItems({ gold: 40, plank: 6, stone: 6, iron_ore: 4 }, 'grant');
      st.addXp('combat', 40);
      st.grantArmory(pick(ARMORY_DROPS), 1);
    }
    st.notify(
      routed
        ? "You beat Cedric's war party! They flee into the night, and your homestead still stands."
        : youFell ? "Cedric's war party left before dawn. Your homestead still stands."
        : "Your homestead still stands! Cedric's siege engines are gone, but some of his men are still here. Fight them off!",
      true,
      'bull',
    );
    if (!st.destination) audio.play('horn', 0.8);
  };
  endRef.current = end;
  useEffect(() => {
    whenYouFall = () => endRef.current(false, true);
    return () => { whenYouFall = () => {}; };
  }, []);

  // test hook, same convention as __kkSiege (DragonSiegeController)
  useEffect(() => {
    exposeDebug('__kkCedricSiege', {
      get active() { return active; },
      end: (routed: boolean) => endRef.current(routed),
    });
  }, [active]);

  // G-04 · the world comes down in the middle of a siege, when one leaves the game or it has failed: end() never runs, and
  // a siege flag left set would hold off every major event (game/majorEvents.ts), raids included, for the rest of the
  // session. A siege whose runner is gone is over. (His final stand is not this runner's: the frame loop above clears
  // it from the enemy store, which the screen coming down does not touch.)
  useEffect(() => () => { cedricWarState.active = false; }, []);

  useWorldFrame((_, dt) => {
    // final stand: runs wherever the player is (his own camp, a different
    // `destination` entirely from the homestead) — deliberately NOT behind
    // the homestead-only gate below
    if (cedricWarState.finalStandActive) {
      if (!finalStandWasActive.current) { finalStandT.current = 0; finalStandWasActive.current = true; }
      finalStandT.current += dt;
      const enemies = useEnemyStore.getState().enemies;
      const cedricLive = enemies.some((e) => e.kind === 'cedric' && e.mob.state !== 'dying');
      if (!cedricLive) {
        cedricWarState.finalStandActive = false;
        cedricWarState.reinforced = false;
        finalStandWasActive.current = false;
      } else if (!cedricWarState.reinforced && finalStandT.current > FINAL_STAND_REINFORCE_AT) {
        cedricWarState.reinforced = true;
        const a1 = Math.random() * Math.PI * 2;
        const a2 = a1 + Math.PI;
        useEnemyStore.getState().spawn('bandit', CEDRIC_CAMP.x + Math.cos(a1) * 3, CEDRIC_CAMP.z + Math.sin(a1) * 3, false);
        useEnemyStore.getState().spawn('bandit', CEDRIC_CAMP.x + Math.cos(a2) * 3, CEDRIC_CAMP.z + Math.sin(a2) * 3, false);
        useGameStore.getState().notify("More of Cedric's men run to help him!", true, 'bull');
        audio.play('warcry', 0.8);
      }
    } else {
      finalStandWasActive.current = false;
    }

    // Wave 38 (A1) jailbreak roll: deliberately NOT behind the
    // `destination`/`active` homestead guard below — springing him from his
    // cell happens at his own camp regardless of where the player currently
    // is, and only flips a store flag rather than spawning anything itself.
    // cedricJailbreakAllowed's own `defeatedCedric` check already prevents
    // this from ever firing while he's actively out (mid-siege or mid-final-
    // stand, both of which require him NOT jailed in the first place).
    if (worldEnv.night > 0.8 && nightNow() !== lastJailbreakChecked.current) {
      if (cedricJailbreakAllowed(useGameStore.getState())) {
        lastJailbreakChecked.current = nightNow();
        if (Math.random() < JAILBREAK_ROLL_CHANCE) {
          useGameStore.getState().freeCedric();
        }
      }
    }

    if (destination || active) return;
    const st = useGameStore.getState();
    // deep night, once per day, never on top of another major event (G-04's
    // arbiter: a dragon in the air, a siege already on, his final stand, a
    // raid or its warning — game/majorEvents.ts), and never on top of an
    // ordinary raid's own stragglers
    if (worldEnv.night > 0.8 && nightNow() !== lastNightChecked.current && !majorEventOn()) {
      if (!cedricSiegeAllowed(st)) return;
      if (useEnemyStore.getState().enemies.some(ofRaid)) return;
      lastNightChecked.current = nightNow();
      if (Math.random() < ROLL_CHANCE) {
        cedricWarState.active = true;
        st.notify("Cedric and his whole war party attack your homestead! Defend it!", true, 'bull');
        audio.play('horn', 0.95);
        audio.play('warcry', 0.8);

        const entry = roadEntry();
        const warPos = (i: number, n: number): [number, number] => {
          const a = (i / n) * Math.PI * 2;
          return [entry.x + Math.cos(a) * 4, entry.z + Math.sin(a) * 4];
        };
        const [cx, cz] = warPos(0, 6);
        useEnemyStore.getState().spawn('cedric', cx, cz, true, undefined, true);
        // G-09 · a raid of his: his taunt, in place of his wordless greeting, and none of its lines heard yet
        newRaid();
        bark('cedricRaid');
        const [gx, gz] = warPos(1, 6);
        useEnemyStore.getState().spawn('gilbert', gx, gz, true, undefined, true);
        // Wave 36 (A3): once the player has climbed to the game's current
        // difficulty ceiling, two of the four plain-bandit slots ride
        // Cedric's own tethered chargers instead — literally HIS war party
        // on HIS own two named horses (l7339231/l7339232, faction:'cedric'
        // in the rig lab's own capability data), a real escalation on top of
        // an already-tuned encounter rather than part of its first unlock.
        const mounted = difficultyState.tier >= MOUNTED_RAIDER_TIER;
        for (let i = 2; i < 6; i++) {
          const [sx, sz] = warPos(i, 6);
          const kind: EnemyKind = mounted && i < 4 ? 'mountedRaider' : 'bandit';
          useEnemyStore.getState().spawn(kind, sx, sz, true, undefined, true);
        }
        // Wave 37 (A3 remainder) · one of Cedric's own crew sets up a stone
        // thrower and works it against the homestead independently
        // (game/enemyAi/siegeEngine.ts). Spawned already IN PLACE (approaching=false)
        // rather than walking in from the road like the rest of the party —
        // it's here to man the gun, not join the charge.
        useEnemyStore.getState().spawn('siegeCrew', entry.x + 7, entry.z + 7, true, undefined, false);
        // his vehicles, plural, guaranteed — not the ordinary raid's 40% coin-flip
        resetRaiderRam(entry.x + 10, entry.z);
        setActive(true);
      }
    }
  });

  if (!active) return null;
  return <group visible={!destination}><WarParty onDone={end} /></group>; // (it goes on while the player is away, as a raid does)
}
