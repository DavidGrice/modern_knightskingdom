import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { useGameStore } from './store/gameStore';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { CAMPAIGN, CAMPAIGN_BEATS, campaignDone } from './data/campaign';
import { campaignGateWorked, campaignPieceSet, tickCampaign, type CampaignDeps } from './campaign';
import { wasBarked } from './barks';
import { useSubtitle } from './subtitles';
import { crewState } from './crew';
import { towerState } from './campaignSiege';
import { clearMarch, marchState } from './campaignMarch';
import type { CharacterConfig } from './types';

// G-12a · Richard's challenges (G-12b: each scripted ground's) with no voice file there at all — the case CI is in (public/assets does not exist
// there), and a player's whose copy lacks the challenge sounds: on the real audio manager, against a stand-in Web
// Audio whose every fetch answers 404. In a module of its own: the manager remembers a sound it has decoded, and one
// that answered 404, for the session.

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const started: string[] = [];

class FakeContext {
  state = 'running';
  destination = {};
  resume() { return Promise.resolve(); }
  createGain() { return { gain: { value: 1 }, connect: (n: unknown) => n }; }
  createBufferSource() {
    const src = { buffer: null as { url: string } | null, connect: (n: unknown) => n, start: () => { started.push(src.buffer!.url); }, stop: () => {} };
    return src;
  }
  decodeAudioData(ab: { url: string }) { return Promise.resolve({ url: ab.url, duration: 2 }); }
}
const settle = async () => { for (let k = 0; k < 10; k++) await Promise.resolve(); };

beforeEach(() => {
  vi.stubGlobal('window', {});
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('fetch', () => Promise.resolve({ ok: false, status: 404, arrayBuffer: () => Promise.resolve({}) }));
});
afterEach(() => vi.unstubAllGlobals());

it.each(Object.keys(CAMPAIGN))('%s: nothing throws, nothing is said or shown, and the script still runs to its end', async (GROUND) => {
  const ORIGIN = WORLD_DESTINATION_BY_ID[GROUND].origin;
  game().newGame(HERO);
  useGameStore.setState({ destination: GROUND });
  const player = { x: ORIGIN.x, z: ORIGIN.z - 87.5 };
  const deps: CampaignDeps = { player, voice: audio, heard: wasBarked, trialRunning: () => false };
  const beats = CAMPAIGN_BEATS[GROUND];
  const subtitles: unknown[] = [];
  started.length = 0;
  const unsub = useSubtitle.subscribe((s) => { if (s.line) subtitles.push(s.line); });
  for (let guard = 0; guard < 400 && !campaignDone(GROUND, game().campaign); guard++) {
    expect(() => tickCampaign(game(), deps)).not.toThrow();
    await settle();
    if (campaignDone(GROUND, game().campaign)) break;
    const beat = beats[game().campaign[GROUND] ?? 0];
    if (!('wait' in beat)) continue;
    const w = beat.wait;
    if ('reach' in w) Object.assign(player, { x: ORIGIN.x + w.reach.x, z: ORIGIN.z + w.reach.z });
    else if ('talk' in w) useGameStore.setState({ panel: 'dialogue', dialogueNpc: w.talk });
    else if ('act' in w) campaignGateWorked(game(), w.act, () => {});
    else if ('set' in w) campaignPieceSet(game(), () => {}); // G-14a
    else if ('man' in w || 'fire' in w) {
      // G-13 · the ground's engine manned, and a shot loosed from it
      const type = 'man' in w ? w.man : w.fire;
      useGameStore.setState({ buildings: [{ id: `e${guard}`, type, x: ORIGIN.x, z: ORIGIN.z, y: 20, rot: 0, built: 1, world: GROUND }] });
      Object.assign(crewState, { engineId: `e${guard}`, loosed: 'fire' in w ? 1 : 0 });
    } else if ('down' in w) Object.assign(towerState, { active: true, ground: GROUND, wrecked: true });
    else if ('paint' in w) useGameStore.setState({ jailPaint: { door: 18, window: 18, battlements: 18 } }); // G-14b
    else if ('jailed' in w) Object.assign(marchState, { ground: GROUND, shut: true });
    else {
      // G-12b · the piece raised, or set down, where the step wants it
      const type = 'build' in w ? w.build : w.place;
      const site = w.site ?? { x: 0, z: 0 };
      const y = 'place' in w ? w.floor : 20;
      useGameStore.setState({ buildings: [{ id: `p${guard}`, type, x: ORIGIN.x + site.x, z: ORIGIN.z + site.z, y, rot: 0, built: 1, world: GROUND }] });
    }
  }
  unsub();
  Object.assign(crewState, { engineId: null, loosed: 0 });
  Object.assign(towerState, { active: false, ground: null, wrecked: false });
  clearMarch();
  expect(campaignDone(GROUND, game().campaign)).toBe(true);
  expect(game().campaign[GROUND]).toBe(beats.length);
  expect(started).toEqual([]);
  expect(subtitles).toEqual([]);
  expect(CAMPAIGN[GROUND].steps.length).toBeGreaterThan(0);
});
