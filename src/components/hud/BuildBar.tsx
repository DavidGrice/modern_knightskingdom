'use client';
// Build menu 3.0 (2026-07-20): relocated to the right-hand rail — the
// minimap already hides during build mode, freeing that whole side — as a
// tall vertical panel instead of a cramped bottom bar, with category tabs
// laid out as a proper 2-column grid (piece counts included) rather than one
// long horizontal strip, plus the same sort/hide-unavailable toolbar pattern
// the crafting-menu overhaul established.
import { useMemo, useState } from 'react';
import { useGameStore } from '@/game/store/gameStore';
import {
  BUILDABLES, BUILD_CATEGORIES, KEEP_HOME_ONLY, LAND_TIERS, MAX_LAND_TIER, buildableHere, costBill, keepAway,
} from '@/game/data/buildables';
import { CAPTURE_RADIUS, MAX_BLUEPRINT_PIECES, blueprintCost } from '@/game/blueprints';
import { STARTER_BLUEPRINTS } from '@/game/data/blueprints';
import { billText } from '@/game/repair';
import { buildCamState } from '@/game/buildCam';
import { SET_PLANS, setOwning } from '@/lib/setBuild';
import { givenBy } from '@/game/data/campaign';
import { campaignGift } from '@/game/campaign';
import { ITEMS } from '@/game/data/items';
import { homeVillagers, MAX_VILLAGERS, villagerRequirement } from '@/game/data/villagers';
import { isHomeBuilding } from '@/game/types';
import type { Buildable, ItemId } from '@/game/types';
import Ico from '../ui/Ico';
import { useControlNames } from '../ui/useControlNames';

// Wave 9 · the wrecking tool's confirmation. Area demolition is the only
// action in the game that can level a whole wall run in one click, so it is
// the only one that arms first and fires second: the drag marks the patch, the
// rail says what is in it and what comes back, and nothing moves until this
// button is pressed. (Deliberately not `window.confirm` — the game's one use
// of that sits on the main menu, outside the HUD, and a browser dialog in the
// middle of a build session steals focus and breaks the held-key state.)
function DemolishConfirm() {
  const demolishRect = useGameStore((s) => s.demolishRect);
  const demolishPreview = useGameStore((s) => s.demolishPreview);
  const demolishArea = useGameStore((s) => s.demolishArea);
  const setDemolishRect = useGameStore((s) => s.setDemolishRect);
  // subscribed, not just read: the marquee stays armed while the player pans
  // around it, so a piece torn down by hand in the meantime has to drop out of
  // the count before they press the button
  const buildings = useGameStore((s) => s.buildings);
  // and a piece battered meanwhile is worth less (repair.ts's salvageOf)
  const buildingHp = useGameStore((s) => s.buildingHp);
  const { ids, refund } = useMemo(
    () => demolishPreview(),
    [demolishRect, buildings, buildingHp, demolishPreview],
  );
  if (!demolishRect) return null;
  const back = Object.entries(refund);
  return (
    <div className="build-hint clickable" style={{ borderColor: '#e04434' }}>
      <b>{ids.length} {ids.length === 1 ? 'piece' : 'pieces'}</b> inside the patch
      {back.length > 0 && (
        <> — returns {back.map(([id, n]) => `${n} ${ITEMS[id as ItemId]?.name ?? id}`).join(', ')}</>
      )}
      {' '}
      <button
        className="menu-btn small compact inline"
        disabled={ids.length === 0}
        onClick={demolishArea}
      >
        ✓ Pull it down
      </button>
      {' '}
      <button
        className="menu-btn small compact inline"
        onClick={() => setDemolishRect(null)}
      >
        Cancel
      </button>
    </div>
  );
}

// Wave 12 · the spade's own confirmation, deliberately the same arm-then-fire
// shape as the wrecking tool above rather than a new interaction: cutting a
// waterway spends gold and takes ground out of use permanently-until-filled,
// which is the same "one gesture, large consequence" class of action.
//
// One panel serves both halves of the tool because the rectangle decides which
// half it is: a patch over water fills it in and hands gold back, a patch of
// dry ground is a cut. What it cannot do, it says here, live.
function DigConfirm() {
  const digRect = useGameStore((s) => s.digRect);
  const digPreview = useGameStore((s) => s.digPreview);
  const digArea = useGameStore((s) => s.digArea);
  const setDigRect = useGameStore((s) => s.setDigRect);
  // subscribed for the same reason DemolishConfirm subscribes to buildings: an
  // armed patch survives panning about, and the gold it needs can be spent (or
  // a tree felled off it) in the meantime
  const inventory = useGameStore((s) => s.inventory);
  const buildings = useGameStore((s) => s.buildings);
  const view = useMemo(
    () => digPreview(),
    [digRect, buildings, inventory, digPreview],
  );
  if (!digRect) return null;
  const w = Math.round(digRect.maxX - digRect.minX);
  const d = Math.round(digRect.maxZ - digRect.minZ);
  return (
    <div className="build-hint clickable" style={{ borderColor: view.problem ? '#e04434' : '#3fa8d8' }}>
      <b>{w}×{d}m</b>
      {view.mode === 'fill'
        ? <> of water — filling it in returns <b>{view.refund}g</b> of what it cost</>
        : <> of ground — <b>{view.cost}g</b> to your diggers</>}
      {view.problem && <> · <span style={{ color: '#ffb0a4' }}>{view.problem}</span></>}
      {' '}
      <button
        className="menu-btn small compact inline"
        disabled={!!view.problem}
        onClick={digArea}
      >
        {view.mode === 'fill' ? '✓ Fill it in' : '✓ Dig it out'}
      </button>
      {' '}
      <button
        className="menu-btn small compact inline"
        onClick={() => setDigRect(null)}
      >
        Cancel
      </button>
    </div>
  );
}

type Tab = Buildable['category'] | 'blueprints';
type BuildSort = 'default' | 'az' | 'affordable';

// the catalog never changes at runtime, so counted only when the place does: G-12b · a challenge ground's own piece
// (Buildable.onlyAt) is offered there alone
const categoryCounts = (destination: string | null): Record<string, number> => Object.fromEntries(
  BUILD_CATEGORIES.map((c) => [c.id, BUILDABLES.filter((b) => b.category === c.id && buildableHere(b, destination)).length]),
);

/** why the Build Bar holds a piece locked (null: it does not). M · a piece that belongs to a real set is locked until
 *  you have built that set in the workshop — which is what makes finishing one worth the bench time, rather than the set
 *  being a display piece. G-14b · and one a challenge of Richard's gives, until it has. G-15b · and the castle's
 *  foundation away from home (`destination`), with the word why */
export function pieceLock(
  b: Buildable, unlocks: readonly string[], builtSets: readonly string[], destination: string | null = null,
): string | null {
  if (keepAway(b.id, destination)) return KEEP_HOME_ONLY;
  if (b.requiresUnlock && !unlocks.includes(b.requiresUnlock)) return givenBy(b.requiresUnlock) ?? 'Locked — advance the quest line';
  const owner = setOwning(b.id);
  return owner && !builtSets.includes(owner) ? `Build ${SET_PLANS[owner]?.name} in the workshop` : null;
}

function BlueprintsTab() {
  const blueprintSelection = useGameStore((s) => s.blueprintSelection);
  const setBlueprintSelection = useGameStore((s) => s.setBlueprintSelection);
  const setSelection = useGameStore((s) => s.setBuildSelection);
  const customBlueprints = useGameStore((s) => s.customBlueprints);
  const captureBlueprint = useGameStore((s) => s.captureBlueprint);
  const deleteBlueprint = useGameStore((s) => s.deleteBlueprint);
  const canAfford = useGameStore((s) => s.canAfford);
  const [name, setName] = useState('');

  const all = [...STARTER_BLUEPRINTS, ...customBlueprints];

  return (
    <div className="build-grid" style={{ flexDirection: 'column', display: 'flex', gap: 8 }}>
      <div className="opt-row" style={{ marginBottom: 4 }}>
        <input
          className="build-search"
          placeholder="Name a new blueprint…"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
          style={{ flex: 1 }}
        />
        <button
          className="menu-btn"
          style={{ width: 'auto', padding: '6px 14px' }}
          onClick={() => {
            if (captureBlueprint(name || 'Unnamed Blueprint', buildCamState.x, buildCamState.z)) setName('');
          }}
        >
          📋 Capture Nearby as Blueprint
        </button>
      </div>
      <div className="loading-note" style={{ marginBottom: 4 }}>
        Captures every building within {CAPTURE_RADIUS} m of the middle of the view (up to {MAX_BLUEPRINT_PIECES} pieces), stacked
        ones and all. Pan there, then capture.
      </div>
      {all.map((bp) => (
        <div
          key={bp.id}
          className={`recipe-row pickable ${blueprintSelection === bp.id ? 'selected' : ''} ${canAfford(blueprintCost(bp)) ? '' : 'unaffordable'}`}
          onClick={() => {
            setSelection(null);
            setBlueprintSelection(blueprintSelection === bp.id ? null : bp.id);
          }}
        >
          <div className="icon">📋</div>
          <div className="r-main">
            <div className="r-name">{bp.name}{bp.starter ? '' : ' (custom)'}</div>
            <div className="r-cost">{bp.pieces.length} pieces: {billText(blueprintCost(bp))}</div>
          </div>
          {!bp.starter && (
            <button onClick={(e) => { e.stopPropagation(); deleteBlueprint(bp.id); }}>Delete</button>
          )}
        </div>
      ))}
    </div>
  );
}

export default function BuildBar() {
  const named = useControlNames();
  const selection = useGameStore((s) => s.buildSelection);
  const setSelection = useGameStore((s) => s.setBuildSelection);
  const setBlueprintSelection = useGameStore((s) => s.setBlueprintSelection);
  const moving = useGameStore((s) => s.movingBuilding);
  const cancelMove = useGameStore((s) => s.cancelMove);
  const unlocks = useGameStore((s) => s.unlocks);
  const builtSets = useGameStore((s) => s.builtSets);
  const canAfford = useGameStore((s) => s.canAfford);
  const buildings = useGameStore((s) => s.buildings);
  const landTier = useGameStore((s) => s.landTier);
  const buyLand = useGameStore((s) => s.buyLand);
  const inventory = useGameStore((s) => s.inventory);
  const villagers = useGameStore((s) => s.villagers);
  const buildTool = useGameStore((s) => s.buildTool);
  const setBuildTool = useGameStore((s) => s.setBuildTool);
  const destination = useGameStore((s) => s.destination);
  const campaign = useGameStore((s) => s.campaign);
  const freeform = useGameStore((s) => s.freeformBuild);
  const setFreeformBuild = useGameStore((s) => s.setFreeformBuild);
  const [tab, setTab] = useState<Tab>('essentials');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<BuildSort>('default');
  const [hideUnavailable, setHideUnavailable] = useState(false);

  const lock = (b: Buildable) => pieceLock(b, unlocks, builtSets, destination);
  // G-14b · Richard's gift, on the site his challenge marks for it
  const gift = (b: Buildable) => !!campaignGift(destination, campaign, b.id, buildings);
  function affordable(b: Buildable) { return lock(b) === null && (gift(b) || canAfford(b.cost)); }

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = q ? BUILDABLES.filter((b) => b.name.toLowerCase().includes(q)) : BUILDABLES.filter((b) => b.category === tab);
    list = list.filter((b) => buildableHere(b, destination));
    if (hideUnavailable) list = list.filter(affordable);
    if (sort === 'az') list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === 'affordable') list = [...list].sort((a, b) => Number(affordable(b)) - Number(affordable(a)));
    return list;
  }, [tab, search, sort, hideUnavailable, unlocks, builtSets, inventory, destination, campaign, buildings]);
  const counts = useMemo(() => categoryCounts(destination), [destination]);

  return (
    <>
      <div className="build-hint clickable">
        {moving ? (
          <>
            <b>Moving {BUILDABLES.find((b) => b.id === moving.type)?.name}</b> — click to set down · <b>R</b> rotate ·{' '}
            <button className="menu-btn small compact inline" onClick={cancelMove}>
              Cancel
            </button>
          </>
        ) : buildTool === 'demolish' ? (
          <>
            <b>Wrecking Tool</b> — drag a patch over what you want gone, then confirm ·{' '}
            <b>X</b> or the tool row below puts it away
          </>
        ) : buildTool === 'dig' ? (
          <>
            <b>Diggers</b> — drag out a patch of ground and they will cut it to water: one patch is a
            pond, a long thin one a canal, four round your wall a moat · drag over water to fill it
            back in · <b>G</b> puts the spade away
          </>
        ) : (
          <>
            <b>Aerial Build View</b> — hold click to place · <b>shift-drag</b> lays a wall run ·
            click a piece to move it · <b>R</b> rotate · <b>U</b> undo · right-click removes ·{' '}
            <b>WASD</b>/middle-drag pan · <b>Q</b>/<b>E</b> turn the view · scroll zoom · <b>{named('{build}')}</b>/<b>Esc</b> return
            {/* Wave 51 (C6) · only worth saying while the control does
                anything — [ / ] are inert outside freeform (BuildController's
                own key handler no-ops there too) */}
            {freeform && <> · <b>[</b>/<b>]</b> resize (hold shift for a bigger step)</>}
          </>
        )}
      </div>
      <DemolishConfirm />
      <DigConfirm />
      <div className="build-menu clickable">
        {/* Wave 9 · the two things that change what the LEFT BUTTON does, kept
            together above the catalogue: which tool is in hand, and whether
            the grid is holding it. Both are also keys (X, F) — the row is for
            discovering that they exist. */}
        <div className="build-sort" style={{ marginBottom: 6 }}>
          <button
            className={buildTool === 'build' ? 'selected' : ''}
            onClick={() => setBuildTool('build')}
            title="Place, move and stack pieces"
          >
            🔨 Build
          </button>
          <button
            className={buildTool === 'demolish' ? 'selected' : ''}
            onClick={() => setBuildTool(buildTool === 'demolish' ? 'build' : 'demolish')}
            title="Drag a patch, then confirm — takes down every piece inside it (X)"
          >
            🧹 Demolish Area
          </button>
          {/* Wave 12 · the spade sits with the other two things that change
              what the left button does. Home only: a waterway is cut into the
              homestead's own flat ground, and there is nothing sensible for it
              to mean on a claimed plot halfway up a template bake's hillside
              (the store refuses it there too — this just does not offer it). */}
          {!destination && (
            <button
              className={buildTool === 'dig' ? 'selected' : ''}
              onClick={() => setBuildTool(buildTool === 'dig' ? 'build' : 'dig')}
              title="Drag a patch, then confirm — your diggers cut it to water (G). Drag over water to fill it back in."
            >
              🌊 Dig Water
            </button>
          )}
          <button
            className={freeform ? 'selected' : ''}
            onClick={() => setFreeformBuild(!freeform)}
            title="Ignore the grid: place at the cursor, turn in small steps (R), and resize with [ / ] — hold shift for a bigger step of either. Pieces still cost the same and still collide/stack at their catalogue size no matter how big or small they look."
          >
            ✥ Freeform
          </button>
        </div>
        <input
          className="build-search"
          placeholder="Search all pieces…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="build-tabs">
          {BUILD_CATEGORIES.map((c) => (
            <button
              key={c.id}
              className={tab === c.id && !search ? 'active' : ''}
              onClick={() => { setTab(c.id); setSearch(''); }}
            >
              <Ico e={c.icon} /> {c.label} <span className="build-tab-count">{counts[c.id]}</span>
            </button>
          ))}
          <button
            className={tab === 'blueprints' ? 'active' : ''}
            onClick={() => { setTab('blueprints'); setSearch(''); }}
          >
            📋 Blueprints
          </button>
        </div>
        {!(tab === 'blueprints' && !search) && (
          <div className="build-toolbar">
            <div className="build-sort">
              {(['default', 'az', 'affordable'] as BuildSort[]).map((s) => (
                <button key={s} className={sort === s ? 'selected' : ''} onClick={() => setSort(s)}>
                  {s === 'default' ? 'Default' : s === 'az' ? 'A–Z' : 'Affordable'}
                </button>
              ))}
            </div>
            <label className="build-filter-toggle">
              <input type="checkbox" checked={hideUnavailable} onChange={(e) => setHideUnavailable(e.target.checked)} style={{ width: 'auto' }} />
              Hide unavailable
            </label>
          </div>
        )}
        {tab === 'blueprints' && !search ? (
          <BlueprintsTab />
        ) : (
          <div className="build-grid">
            {visible.map((b) => {
              const why = lock(b);
              const isLocked = why !== null;
              const given = gift(b);
              const afford = given || canAfford(b.cost);
              const cls = [
                'build-item',
                selection === b.id ? 'selected' : '',
                isLocked ? 'locked' : !afford ? 'unaffordable' : '',
              ].join(' ');
              return (
                <div
                  key={b.id}
                  className={cls}
                  title={why ?? b.name}
                  onClick={() => {
                    if (isLocked) return;
                    setBlueprintSelection(null);
                    setSelection(selection === b.id ? null : b.id);
                  }}
                >
                  {b.thumb ? <img src={b.thumb} alt={b.name} draggable={false} /> : <div className="b-ico"><Ico e={b.icon} /></div>}
                  <div className="b-name">{isLocked ? '🔒 ' : ''}{b.name}</div>
                  {/* J45 · the cost is a BILL OF PIECES: each line is the
                      actual catalogue brick it will take, with its own
                      thumbnail, rather than an emoji and a number. Wave 29 ·
                      a HAND-PICKED bill of distinct SKUs when the buildable
                      authors one (costBill reads Buildable.pieces), else the
                      original one-brick-per-family fallback — same call
                      either way. */}
                  <div className="b-cost">
                    {given ? <span className="b-cost-part" title="Richard's materials, on the site he marks">free there</span> : costBill(b).map((line) => (
                      <span className="b-cost-part" key={line.key} title={line.label}>
                        {line.thumb
                          ? <img className="b-cost-thumb" src={line.thumb} alt="" />
                          : <span>{line.icon}</span>}
                        {line.qty}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
            {visible.length === 0 && <div className="loading-note">No pieces match.</div>}
          </div>
        )}
        {/* what the homestead is actually worth right now — the palette's
            own footer, pinned last in flow */}
        {(() => {
          const built = buildings.filter(isHomeBuilding).length;
          const home = homeVillagers(villagers).length;
          const next = home < MAX_VILLAGERS ? villagerRequirement(home + 1) : null;
          const tier = LAND_TIERS[landTier];
          const nextLand = landTier < MAX_LAND_TIER ? LAND_TIERS[landTier + 1] : null;
          const gold = inventory.gold ?? 0;
          return (
            <>
              <div className="build-foot">
                <span><b>{built}</b> structures</span>
                <span>{next ? <>next kin at <b>{next.buildings}</b></> : 'fully settled'}</span>
              </div>
              {/* F20 · the fence you own, and what the next deed costs. Every
                  tier is `corner + N walls + corner` to a side, so the grid
                  always closes on a corner. Wave 17 #4: that's the north/
                  south walls' own count (they share the X-span `walls` is
                  derived from) — the east/west walls run a different length
                  now that south is pinned independently of north, so "walls
                  a side" is no longer literally true for all four; said as
                  "per N/S wall" instead rather than implying one uniform
                  fence all the way round. */}
              <div className="build-foot" style={{ borderTop: 0, paddingTop: 0 }}>
                <span>{tier.name} — <b>{tier.walls}</b> walls per N/S side</span>
                {nextLand ? (
                  <button
                    className="menu-btn small"
                    style={{ margin: 0, width: 'auto', padding: '3px 9px', fontSize: 11 }}
                    disabled={gold < nextLand.cost}
                    title={gold < nextLand.cost
                      ? `A ${nextLand.name} deed costs ${nextLand.cost} gold — you have ${gold}`
                      : `Push the fence out to ${nextLand.walls} walls per N/S side`}
                    onClick={buyLand}
                  >
                    Buy {nextLand.name} · {nextLand.cost}g
                  </button>
                ) : <span>the whole barony</span>}
              </div>
            </>
          );
        })()}
      </div>
    </>
  );
}
