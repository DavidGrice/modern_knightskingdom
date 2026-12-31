// The land of an outlaw band: nobody else claims it, and nobody else builds within their walls.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { begin, game } from '@/testing/session';
import { plate } from '@/testing/ground';
import { CLAIM_RADIUS, sizeFor } from './data/buildables';
import { HIDEOUTS, hideoutSpot, SITE_HALF } from './data/hideouts';
import { STRONGHOLD_SIZE } from './data/stronghold';
import { mountGround, unmountGround } from './ground';
import { offerOf } from './offers';
import { playerState, resetPlayerState } from './playerState';
import { useGameStore } from './store/gameStore';
import { strongholdSite } from './strongholds';

const BAND = HIDEOUTS[0], AT = hideoutSpot(BAND), HALF = STRONGHOLD_SIZE / 2;

beforeEach(() => {
  begin({ nodes: [], buildings: [], destination: BAND.destination, unlocks: ['mining'], inventory: { stone: 90 } });
  mountGround(BAND.destination, plate(AT.x, 0, AT.z, 90));
});
afterEach(() => { unmountGround(); resetPlayerState(); });

describe('the ground of a band', () => {
  it('is not offered to whoever stands on it', () => {
    const offered = (dx: number) => { Object.assign(playerState, { x: AT.x + dx, z: AT.z }); return !!offerOf(game()); };
    expect([0, SITE_HALF - 1, SITE_HALF + 1].map(offered)).toEqual([false, false, true]);
  });

  it('is not built on within their walls, though the land has been claimed; beside the walls it is', () => {
    // a claim from before they had raised any, whose plot reaches into them
    const claim = { x: AT.x + HALF, z: AT.z, groundY: 0 }, [long, deep] = sizeFor('mc006', 1);
    useGameStore.setState({ claimedWorlds: { [BAND.destination]: claim } });
    const lies = (dx: number) => game().evalPlacement('mc006', AT.x + dx, AT.z, 1).valid;
    const spots = [HALF - 4, HALF + long / 2 - 0.5, HALF + long / 2 + 0.1, HALF + CLAIM_RADIUS - long / 2];
    expect(spots.map(lies)).toEqual([true, true, true, true]);
    useGameStore.setState({ sites: [strongholdSite(BAND, 3)] });
    expect(spots.map(lies)).toEqual([false, false, true, true]);
    expect(game().placeBuilding('mc006', AT.x + HALF - 4, AT.z, 1)).toBe(false);
    expect([deep > long, game().buildings, game().inventory.stone]).toEqual([true, [], 90]);
  });
});
