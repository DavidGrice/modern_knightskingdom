'use client';
// Canvas minimap (top-right): player arrow, resources, buildings, pond, NPC
// and the build region. A key (M, unless rebound) toggles between compact and large.
// Phase 23: instance-aware — every destination is its OWN map, about its own
// middle at its own scale (minimapLand.ts), with its own landmarks. Of a wide one the
// compact map shows what lies round the player, the large one all of it. The homestead
// frame (pond/build region/nodes/merchant) never bleeds onto another realm.
import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '@/game/store/gameStore';
import { useAppStore } from '@/game/store/appStore';
import { pressed } from '@/game/hotkeys';
import { BUILD_REGION } from '@/game/data/buildables';
import { BATTLE_DOME, CEDRIC_CAMP, CEDRIC_WORLD, KEEP_INTERIOR, POND, STORM_WORLD } from '@/game/data/world';
import { isOpenWorld, WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { GUILD_BY_WORLD } from '@/game/data/guilds';
import { courtHere, isNpcPresent } from '@/game/data/npcs';
import { MERCHANT_SPOT, merchantPresent } from '@/game/data/trade';
import { worldEnv } from '@/game/env';
import { playerState } from '../fps/PlayerController';
import { foesIn } from '@/game/combat';
import { buildingsIn } from '@/game/byWorld';
import { villagerAt } from '@/game/villagerMobs';
import { raidPlan } from '@/game/directors/state';
import { HOME_X, HOME_Z, livesIn } from '@/game/data/villagers';
import { sceneryIn } from '@/game/scenery';
import { buildingsOf, mapLand, mapView } from './minimapLand';
import { useTouchPlay } from './TouchControls';

export default function Minimap() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Options picks the size the map starts at, the key changes it for the time being
  const [wantLarge, setWantLarge] = useState(() => useAppStore.getState().settings.minimapDefaultSize === 'large');
  // the on-screen buttons stand where the large one would (hud.css)
  const touchPlay = useTouchPlay();
  const large = wantLarge && !touchPlay;
  const colorblind = useAppStore((s) => s.settings.colorblindMode);
  const colorblindRef = useRef(colorblind);
  colorblindRef.current = colorblind;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = useGameStore.getState();
      if (pressed(e, 'minimap') && !st.paused && !st.buildMode) setWantLarge((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const size = large ? 380 : 170;

  useEffect(() => {
    let raf = 0;
    let last = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (now - last < 180) return; // ~5 fps is plenty
      last = now;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      const S = canvas.width;
      const st = useGameStore.getState();
      const dest = st.destination ? WORLD_DESTINATION_BY_ID[st.destination] : null;
      // the land under everything else, and the square of the world the map shows of it
      const land = mapLand(dest), { picture } = land;
      const { x: cx, z: cz, half } = mapView(land, playerState, large);
      const k = S / (half * 2); // world meters -> px
      const px = (x: number) => (x - cx + half) * k;
      const pz = (z: number) => (z - cz + half) * k;

      ctx.clearRect(0, 0, S, S);
      // ground — visiting realms read colder than the home meadow
      ctx.fillStyle = dest ? 'rgba(34, 40, 32, 0.9)' : 'rgba(30, 48, 24, 0.88)';
      ctx.beginPath();
      ctx.roundRect(0, 0, S, S, 10);
      ctx.fill();
      if (picture) {
        const to = picture.width / (land.half * 2); // world meters -> its points
        ctx.drawImage(picture, (cx - half - land.x + land.half) * to, (cz - half - land.z + land.half) * to, half * 2 * to, half * 2 * to, 0, 0, S, S);
      }

      const cb = colorblindRef.current;
      if (!dest) {
        // homestead dressing only ever draws on the homestead's own map
        ctx.strokeStyle = 'rgba(232, 193, 65, 0.6)';
        ctx.lineWidth = 1;
        ctx.strokeRect(
          px(BUILD_REGION.minX), pz(BUILD_REGION.minZ),
          (BUILD_REGION.maxX - BUILD_REGION.minX) * k,
          (BUILD_REGION.maxZ - BUILD_REGION.minZ) * k,
        );
        ctx.fillStyle = '#2d6bb0';
        ctx.beginPath();
        ctx.arc(px(POND.x), pz(POND.z), POND.radius * k, 0, Math.PI * 2);
        ctx.fill();
        // Wave 12 · the player's own waterways, in the pond's own blue — a
        // moat you cannot see on the map is a moat you will walk into. Read
        // from the store copy rather than the leaf module because this whole
        // draw already runs off one `getState()`.
        for (const w of st.waterworks) {
          ctx.fillRect(px(w.x - w.halfX), pz(w.z - w.halfZ), w.halfX * 2 * k, w.halfZ * 2 * k);
        }
        // resources — colorblind palette swaps green/green-ish pairs (tree vs
        // herb) for tones that stay distinct under deuteranopia/protanopia
        for (const n of st.nodes) {
          if (n.respawnAt) continue;
          if (n.kind === 'tree') ctx.fillStyle = cb ? '#009E73' : '#3f9a3f';
          else if (n.kind === 'fishing') ctx.fillStyle = '#7fd4ff';
          else if (n.kind === 'herb') ctx.fillStyle = cb ? '#F0E442' : '#a8e05f';
          else ctx.fillStyle = n.variant === 'iron' ? '#c97434' : '#9a9aa0';
          ctx.beginPath();
          ctx.arc(px(n.x), pz(n.z), n.kind === 'tree' ? 2.2 : 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // how far the player can walk: an open world as far as it goes, any other as far as this circle
        if (!isOpenWorld(dest.id)) {
          ctx.strokeStyle = 'rgba(232, 193, 65, 0.35)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(px(dest.origin.x), pz(dest.origin.z), dest.radius * k, 0, Math.PI * 2);
          ctx.stroke();
        }
        // …plus its own landmarks: its castle, with the walls and bridges there are
        ctx.fillStyle = '#a3a49c';
        for (const { x, z, turn, wide, deep } of buildingsOf(sceneryIn(dest.id))) {
          ctx.save();
          ctx.translate(px(x), pz(z));
          ctx.rotate(-turn);
          ctx.fillRect((-wide / 2) * k, (-deep / 2) * k, wide * k, deep * k);
          ctx.restore();
        }
        if (st.destination === STORM_WORLD) {
          ctx.strokeStyle = '#dfe4f0';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(px(BATTLE_DOME.x), pz(BATTLE_DOME.z), Math.max(3, BATTLE_DOME.radius * k), 0, Math.PI * 2);
          ctx.stroke();
        }
        if (st.destination === CEDRIC_WORLD) {
          ctx.fillStyle = '#a02318';
          ctx.save();
          ctx.translate(px(CEDRIC_CAMP.x), pz(CEDRIC_CAMP.z));
          ctx.rotate(Math.PI / 4);
          ctx.fillRect(-3, -3, 6, 6);
          ctx.restore();
        }
        const guild = GUILD_BY_WORLD[st.destination ?? ''];
        if (guild) {
          ctx.strokeStyle = '#e8c141';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(px(guild.hall.x), pz(guild.hall.z), 4.5, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      // buildings — this realm's own only (instance-separation doctrine: a
      // remote claimed plot's structures belong to that map, not this one)
      ctx.fillStyle = '#d8b878';
      for (const b of buildingsIn(st.buildings, st.destination)) ctx.fillRect(px(b.x) - 2, pz(b.z) - 2, 4, 4);
      // enemies — colorblind mode uses vermillion + a square marker so they
      // stay shape-distinct from the (also reddish-to-some-eyes) NPC dots
      for (const e of foesIn(st.destination)) {
        if (e.mob.state === 'dying') continue;
        ctx.fillStyle = cb ? '#D55E00' : '#e04434';
        if (cb) {
          ctx.fillRect(px(e.mob.x) - 3, pz(e.mob.z) - 3, 6, 6);
        } else {
          ctx.beginPath();
          ctx.arc(px(e.mob.x), pz(e.mob.z), 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // NPCs of the current place only — instance residents (Phase 20) live
      // a thousand units away and would just smear dots off the map edge
      ctx.fillStyle = '#e8c141';
      // (G-12a · courtHere: the court moved to a challenge ground while it runs there included)
      for (const n of courtHere(st)) {
        // Wave 53 (E5) · this loop never checked isNpcRevealed at all — a
        // pre-existing, adjacent gap noticed while wiring court hours in
        // (an un-revealed NPC's dot would already draw). isNpcPresent folds
        // both checks into the one line, same pattern this file's own
        // merchant icon below already established for a time-gated dot.
        if (!isNpcPresent(n, st.completedQuests, worldEnv.time)) continue;
        ctx.beginPath();
        ctx.arc(px(n.x), pz(n.z), 3, 0, Math.PI * 2);
        ctx.fill();
      }
      // your people who live here
      ctx.fillStyle = '#8fc9e8';
      for (const v of st.villagers) {
        const m = livesIn(v) === st.destination ? villagerAt(v) : null;
        if (!m) continue;
        ctx.beginPath();
        ctx.arc(px(m.x), pz(m.z), 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      // traveling merchant (diamond, daylight only — a homestead visitor)
      if (!dest && merchantPresent(worldEnv.time)) {
        ctx.fillStyle = cb ? '#F0E442' : '#7fd48a';
        ctx.save();
        ctx.translate(px(MERCHANT_SPOT.x), pz(MERCHANT_SPOT.z));
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-2.6, -2.6, 5.2, 5.2);
        ctx.restore();
      }
      // the keep's great hall (once a Grand Keep has been raised at HOME —
      // a keep built on some remote claimed plot doesn't light this up)
      if (!dest && st.buildings.some((b) => b.type === 'keep' && (b.world ?? null) === null)) {
        ctx.strokeStyle = '#e8c141';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px(KEEP_INTERIOR.x), pz(KEEP_INTERIOR.z), 4, 0, Math.PI * 2);
        ctx.stroke();
      }
      // G-04 · a raid coming or on: an amber arrow out on each of its sides (the directors' raidPlan), pointing in at
      // home the way the raiders come — at a fixed share of the map from home, so it reads at either size
      if (!dest && raidPlan.sides.length) {
        for (const b of raidPlan.sides) {
          ctx.save();
          ctx.translate(px(HOME_X) + Math.cos(b) * S * 0.36, pz(HOME_Z) + Math.sin(b) * S * 0.36);
          ctx.rotate(b - Math.PI / 2); // its tip, drawn up the canvas, turned toward home
          ctx.fillStyle = '#ffa526';
          ctx.strokeStyle = 'rgba(20, 12, 4, 0.9)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(0, -9);
          ctx.lineTo(7, 4);
          ctx.lineTo(0, 1);
          ctx.lineTo(-7, 4);
          ctx.closePath();
          ctx.stroke();
          ctx.fill();
          ctx.restore();
        }
      }
      // player arrow (yaw 0 faces -Z = up on the map)
      ctx.save();
      ctx.translate(px(playerState.x), pz(playerState.z));
      ctx.rotate(-playerState.yaw);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(4, 5);
      ctx.lineTo(-4, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      // north marker
      ctx.fillStyle = 'rgba(232, 217, 176, 0.9)';
      ctx.font = 'bold 11px Georgia';
      ctx.fillText('N', S / 2 - 4, 13);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [large]);

  // the frame carries the lane treatment (HANDOFF §7.5: one minimap shape
  // per lane); the canvas just fills it
  return (
    <div className={`kk-minimap-frame kk-glass ${large ? 'large' : ''}`}>
      <canvas
        ref={canvasRef}
        width={size}
        height={size}
        style={{ width: '100%', height: '100%', display: 'block' }}
      />
    </div>
  );
}
