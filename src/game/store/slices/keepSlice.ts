// CLN-07 · the store's keep slice: the composed keep (founding it; raising, working and damaging its parts; carrying
// it) and the assembly workshop's bench. Wave 67 (G-36): raising, working and damaging a piece is done on any socket
// site (game/sites/sites.ts) by its id; the keep's own actions are those on site 'keep'.
import type { ItemId, PlacedBuilding } from '../../types';
import { SET_PLANS, locateStep, setStepCount } from '@/lib/setBuild';
import { swingTimes } from '../../data/derivedStats';
import { KEEP_PART_BY_ID, keepTurn, maxHpForPart } from '../../data/keep';
import {
  KEEP_SITE_ID, siteById, siteComplete, siteGate, siteMaxHp, siteSocket, siteSockets, siteWrite,
  siteSocketWorld,
} from '../../sites/sites';
import { BUILDABLE_BY_ID } from '../../data/buildables';
import { missingText, repairCost } from '../../repair';
import { audio } from '@/lib/audio';
import { aName, capital, spokenName, theName } from '@/lib/words';
import { builtUnderRaid } from '../../barks';
import { buildUndo, seq } from '../storeCounters';
import { hearBricks, sharedActions } from './shared';
import type { SliceCreator } from './types';

/**
 * M · what one workshop step costs. Priced off the part's own measured volume
 * so a base plate is a real outlay and a stud is not — but kept small, because
 * a 204-step castle would otherwise cost more than the homestead.
 */
function partCost(vol: number): Partial<Record<ItemId, number>> {
  const n = Math.max(1, Math.min(4, Math.round(vol * 26)));
  return vol > 0.06 ? { stone: n } : { plank: n };
}

export interface KeepSlice {
  /** which socket of which site the player is stood at, for the socket panel */
  keepSocket: { site: string; socket: string } | null;

  /** J51 · lay the castle foundation at (x, z, y) — sockets open once it
   *  exists. Wave 31 adds `y`: the caller (placeBuilding) already computed a
   *  real elevation via evalPlacement and used to discard it here. */
  foundKeep: (x: number, z: number, y: number, rot?: 0 | 1 | 2 | 3) => void;
  /** open the socket panel for one named socket (of the home keep, unless a site is named) */
  openKeepSocket: (socketId: string, siteId?: string) => void;

  /** M · put a set on the bench (or swap the one that is there) */
  startSet: (setNum: string) => void;
  /** M · set the next piece; returns false if it could not be paid for */
  placeSetPart: () => boolean;
  /** M · clear the bench without finishing */
  clearBench: () => void;
  /** G-36 · commit a part to one socket of a site, paying its bill of pieces */
  raiseSitePart: (siteId: string, socketId: string, partId: string) => void;
  /** G-36 · one hammer swing's worth of work on a site socket's piece — a new one, or a ruin being rebuilt */
  workSitePart: (siteId: string, socketId: string, amount: number, crew?: boolean) => void;
  /** G-36 · a raised piece on a site takes siege damage. Wave 68 (G-05): at 0 HP it lies in ruins — its part kept,
   *  `ruined` set and its work back to 0, a breach to rebuild — where it was knocked down for half its materials. `byFoes`: it is written down
   *  then, if it falls at home (docs/rules/chronicle.md); what the player's own engines, charges and ram bring down is not */
  damageSitePart: (siteId: string, socketId: string, amount: number, cause?: string, byFoes?: boolean) => void;
  /** G-05 · make a damaged, standing piece on a site whole, for repair.ts's repairCost of its HP lost */
  repairSitePart: (siteId: string, socketId: string) => void;
  /** G-02 · open a gate standing on a site's socket (the gatehouse) if it is shut, shut it if it is open */
  /** `forced`: a ram bursts it, and says so itself */
  toggleSiteGate: (siteId: string, socketId: string, forced?: boolean) => void;
  /** the same three on the home keep (site 'keep') */
  raiseKeepPart: (socketId: string, partId: string) => void;
  workKeepPart: (socketId: string, amount: number) => void;
  damageKeepPart: (socketId: string, amount: number, cause?: string, byFoes?: boolean) => void;

  /** J51 · pick the whole foundation up — every socket's part/progress/HP
   *  travels with it, ready to set down again via the same movingBuilding
   *  ghost flow an ordinary building uses */
  pickupKeep: () => void;
}

export const createKeepSlice: SliceCreator<KeepSlice> = (set, get) => {
  const { payRebuild } = sharedActions(set, get);
  return {
    keepSocket: null,

    // ---- J51 · the composed keep -------------------------------------
    openKeepSocket: (socketId, siteId = KEEP_SITE_ID) => set({ keepSocket: { site: siteId, socket: socketId }, panel: 'keepSocket' }),

    foundKeep: (x, z, y, rot = 0) => {
      const st = get();
      if (st.keep) { st.notify('Your castle has its foundation already.'); return; }
      // a real PlacedBuilding, `type: 'keep'`, alongside the socket-tracking
      // `st.keep` state — a genuinely pre-existing gap found generalising the
      // interior system: nothing ever added one, so the interact-detection
      // loop's own `b.type === 'keep'` check (game/interaction/findTarget.ts) could
      // never actually match anything, and "Enter the Keep" was unreachable
      // regardless of this refactor. Built immediately — the FOUNDATION reads
      // as already laid the moment it's placed; the individual socket pieces
      // on top keep their own separate construction time (workKeepPart).
      // Wave 31 · `y` threaded through from placeBuilding's own
      // evalPlacement result rather than hardcoded — see KeepState.y.
      const placed: PlacedBuilding = { id: `b${seq.build++}`, type: 'keep', x, z, y, rot, built: 1, world: null };
      set({ keep: { x, z, y, rot: keepTurn(rot), parts: {}, built: {} }, buildings: [...st.buildings, placed], dirty: true });
      audio.play('brick_link', 0.8);
      st.notify('The foundation is laid! Choose a corner and build something on it.', true, 'keep');
    },

    raiseSitePart: (siteId, socketId, partId) => {
      const st = get();
      const site = siteById(st, siteId);
      const socket = site && siteSocket(site, socketId);
      const part = KEEP_PART_BY_ID[partId];
      if (!site || !socket || !part) return;
      if (!part.fits.includes(socket.kind)) {
        st.notify(`${capital(aName(part.name))} does not fit there. Choose another place.`);
        return;
      }
      if (site.parts[socketId]) { st.notify('Something stands there already.'); return; }
      // the bill of pieces has to be in the parts bin, same as any build
      if (!st.canAfford(part.cost)) {
        st.notify(`You need ${missingText(part.cost, st.inventory)} to build ${aName(part.name)}.`);
        return;
      }
      const inv = { ...st.inventory };
      for (const [item, n] of Object.entries(part.cost)) {
        inv[item as ItemId] = (inv[item as ItemId] ?? 0) - (n ?? 0);
      }
      set({
        inventory: inv,
        ...siteWrite(st, siteId, { parts: { ...site.parts, [socketId]: partId }, built: { ...site.built, [socketId]: 0 } }),
        dirty: true,
      });
      audio.play('brick_link', 0.7);
      if (!st.destination) builtUnderRaid(); // G-09 · Cedric's taunt, if he leads a raid on
      st.notify(`The place for the ${part.name} is marked. Now build it!`, true, 'hammer');
    },

    workSitePart: (siteId, socketId, amount, crew = false) => {
      const st = get();
      const site = siteById(st, siteId);
      if (!site || !site.parts[socketId]) return;
      const before = site.built[socketId] ?? 0;
      if (before >= 1) return;
      // G-07 (OD-22) · a ruin is raised again for its whole bill, paid as the work on it starts (shared.ts's payRebuild);
      // with the stores short it waits, as a building's does
      const ruinPart = site.ruined?.[socketId] && before === 0 ? KEEP_PART_BY_ID[site.parts[socketId]] : null;
      if (ruinPart && !payRebuild(`${siteId}:${socketId}`, ruinPart.name, ruinPart.cost, crew)) return;
      const after = Math.min(1, before + amount * swingTimes(st));
      const built = { ...site.built, [socketId]: after };
      if (after >= 1 && site.ruined?.[socketId]) {
        // G-05 · a ruin raised again: whole, and no longer a ruin — but it earns nothing a first raising did (the XP,
        // the castle's fanfare), the same as a building's ruin (buildSlice.ts's constructBuilding)
        const ruined = { ...site.ruined };
        delete ruined[socketId];
        set({ ...siteWrite(st, siteId, { built, ruined }), dirty: true });
        audio.play('brick_link', 0.9);
        st.notify(`The ${KEEP_PART_BY_ID[site.parts[socketId]].name} is rebuilt!`, true, 'hammer');
        return;
      }
      set({ ...siteWrite(st, siteId, { built }), dirty: true });
      if (after >= 1) {
        const part = KEEP_PART_BY_ID[site.parts[socketId]];
        st.addXp('building', part.buildXp);
        audio.play('brick_link', 0.9);
        const left = siteSockets(site).length - Object.values(built).filter((v) => v >= 1).length;
        st.notify(`The ${part.name} is finished!${left ? ` ${left} more to go.` : ''}`, true, 'hammer');
        if (siteComplete({ ...site, built })) {
          st.notify('Your castle is complete!', true, 'keep');
          audio.play('treasure', 0.9);
        }
      }
    },

    damageSitePart: (siteId, socketId, amount, cause, byFoes) => {
      const st = get();
      const site = siteById(st, siteId);
      if (!site) return;
      const partId = site.parts[socketId];
      const part = partId ? KEEP_PART_BY_ID[partId] : null;
      // only a finished piece can be sieged — a bare socket or a construction
      // ghost has nothing standing on it yet to knock down
      if (!part || (site.built[socketId] ?? 0) < 1) return;
      const max = siteMaxHp(site, socketId), at = siteSocketWorld(site, socketId) ?? site;
      const crashAt = (volume: number) => hearBricks(at, volume, st.interior);
      const hp = (site.hp?.[socketId] ?? max) - amount;
      if (hp > 0) {
        set({ ...siteWrite(st, siteId, { hp: { ...site.hp, [socketId]: hp } }), dirty: true });
        crashAt(0.6);
        return;
      }
      // G-05 · battered down to a ruin: the part stays on its socket, built back to 0 so nothing reads it as standing
      // (the walk, the seal, the raiders' targets), and rebuilt by hammer or builders (G-07, OD-22: for its whole bill)
      // — no refund here, as a building's ruin has none (OD-02: outright destruction is a lost raid's, G-07)
      const hpRest = { ...site.hp };
      delete hpRest[socketId];
      set({
        ...siteWrite(st, siteId, {
          built: { ...site.built, [socketId]: 0 }, hp: hpRest, ruined: { ...site.ruined, [socketId]: true },
        }),
        dirty: true,
      });
      if (byFoes && siteId === KEEP_SITE_ID) st.recordEvent('fell', spokenName(part.name));
      crashAt(0.8);
      // (G-15b · a band's stronghold's is the band's to rebuild, not his)
      st.notify(`The ${part.name} ${cause ?? 'was knocked down'} and is a ruin now.${siteId === KEEP_SITE_ID ? ' You can rebuild it.' : ''}`, true, 'warn');
    },

    repairSitePart: (siteId, socketId) => {
      const st = get();
      const site = siteById(st, siteId);
      const part = site ? KEEP_PART_BY_ID[site.parts[socketId] ?? ''] : null;
      const hp = site?.hp?.[socketId];
      // a ruin is rebuilt (workSitePart), not repaired; a piece with no HP on record is whole
      if (!site || !part || (site.built[socketId] ?? 0) < 1 || hp === undefined) return;
      const max = maxHpForPart(part);
      const cost = repairCost(part.cost, max - hp, max);
      if (!st.canAfford(cost)) {
        st.notify(`You need ${missingText(cost, st.inventory)} to repair the ${part.name}.`);
        audio.play('brick_collide', 0.5);
        return;
      }
      const inv = { ...st.inventory };
      for (const [itemId, n] of Object.entries(cost)) inv[itemId as ItemId] = (inv[itemId as ItemId] ?? 0) - (n as number);
      const hpRest = { ...site.hp };
      delete hpRest[socketId];
      set({ ...siteWrite(st, siteId, { hp: hpRest }), inventory: inv, dirty: true });
      audio.play('brick_link', 0.85);
      st.notify(`The ${part.name} is repaired!`, true, 'hammer');
    },

    toggleSiteGate: (siteId, socketId, forced = false) => {
      const st = get();
      const site = siteById(st, siteId);
      const gate = site && siteGate(site, socketId);
      if (!site || !gate) return; // no gate here, or none standing: a ruined gatehouse is a breach either way
      // the keep's record is replaced, so the solids, the grid, line of sight and the seal all take the change
      set({ ...siteWrite(st, siteId, { gateOpen: { ...site.gateOpen, [socketId]: gate !== 'open' } }), dirty: true });
      audio.play(gate === 'open' ? 'portcullis' : 'drawbridge', 0.8);
      if (!forced) st.notify(gate === 'open' ? 'You close the Gatehouse.' : 'You open the Gatehouse.');
    },

    raiseKeepPart: (socketId, partId) => get().raiseSitePart(KEEP_SITE_ID, socketId, partId),
    workKeepPart: (socketId, amount) => get().workSitePart(KEEP_SITE_ID, socketId, amount),
    damageKeepPart: (socketId, amount, cause, byFoes) => get().damageSitePart(KEEP_SITE_ID, socketId, amount, cause, byFoes),

    pickupKeep: () => {
      const st = get();
      const keep = st.keep;
      const b = st.buildings.find((x) => x.type === 'keep');
      if (!keep || !b || st.movingBuilding) return;
      // every socket's part/progress/HP travels with the foundation, lossless
      // — carried outside movingBuilding (a plain PlacedBuilding has nowhere
      // to hold that) and restored by cancelMove/finishMove (buildSlice.ts)
      // (Wave 67 · and its ruins and gates: all of KeepState but where it stands)
      const { x: _x, z: _z, y: _y, ...extra } = keep;
      buildUndo.carriedKeepExtra = { ...extra, hp: keep.hp ?? {} };
      set({
        keep: null,
        buildings: st.buildings.filter((x) => x.id !== b.id),
        movingBuilding: b,
        buildSelection: null,
        dirty: true,
      });
      audio.play('brick_collide', 0.5);
    },

    // ---- M · the assembly workshop ------------------------------------
    startSet: (setNum) => {
      const st = get();
      if (!SET_PLANS[setNum]) return;
      if (st.builtSets.includes(setNum)) {
        st.notify(`You have already built ${theName(SET_PLANS[setNum].name)}.`);
        return;
      }
      // G-14a · Richard's jail is built with him, at his challenge's ground
      if (SET_PLANS[setNum].ground) return;
      set({ workshop: { setNum, step: 0 }, panel: 'none', dirty: true });
      audio.play('brick_link', 0.7);
      st.notify(`The pieces of ${theName(SET_PLANS[setNum].name)} lie on the bench. Put the first one in place.`, true, 'bench');
    },

    clearBench: () => set({ workshop: null, dirty: true }),

    placeSetPart: () => {
      const st = get();
      const w = st.workshop;
      if (!w) return false;
      const total = setStepCount(w.setNum);
      if (w.step >= total) return false;
      const at = locateStep(w.setNum, w.step);
      const plan = SET_PLANS[w.setNum];
      const part = at ? plan.modules[at.module].steps[at.step] : null;
      // a step costs bricks out of the parts bin, priced off the part's own
      // size — a base plate is a handful, a stud is one
      const cost = partCost(part?.vol ?? 0.02);
      if (!st.canAfford(cost)) {
        st.notify(`You need ${missingText(cost, st.inventory)} for this piece.`);
        audio.play('brick_collide', 0.4);
        return false;
      }
      const inv = { ...st.inventory };
      for (const [id, n] of Object.entries(cost)) inv[id as ItemId] = (inv[id as ItemId] ?? 0) - (n as number);
      const step = w.step + 1;
      const done = step >= total;
      set({
        inventory: inv,
        workshop: done ? null : { setNum: w.setNum, step },
        builtSets: done ? [...st.builtSets, w.setNum] : st.builtSets,
        dirty: true,
      });
      audio.play('brick_link', 0.5);
      st.addXp('building', 4);
      if (done) {
        audio.play('treasure', 0.9);
        const buildable = plan.modules.some(({ asset }) => BUILDABLE_BY_ID[asset]);
        st.notify(`You finished ${theName(plan.name)}!${buildable ? ' Its pieces are in the build menu now ({build}).' : ''}`, true);
      } else if (step % 10 === 0) {
        st.notify(`${step} of ${total} pieces are in place.`);
      }
      return true;
    },
  };
};
