'use client';
// J51 · The castle you laid out, standing where you laid it.
//
// The foundation is a stone plate with nine named sockets on it. An empty
// socket shows a low marker course — the outline of what could stand there —
// and reads its name when you look at it. A socket with a piece staked out
// is a building site as any other (ConstructionSite.tsx), and a finished piece
// is simply the piece, drawn at once with all others of its kind; a gatehouse
// with its portcullis up or down.
//
// Wave 67 (G-36) · KeepAssembly became SiteAssembly: it draws one socket site
// (game/sites/sites.ts) by its id — the home keep is site 'keep' — laid out
// to its layout and turned by the site's own rot.
//
// Wave 68 (G-05) · a piece battered down lies in ruins on its socket, built
// back to 0: that is a site as well, of its broken form where the lab charts
// one (a crenellated run's ruined mold), rising again as it is rebuilt.
//
// G-15b · and an outlaw band's stronghold at its destination (SitesHere): in
// absolute coordinates like Cedric's camp, beside DestinationScope's group,
// standing on its destination's ground at the height measured there (its
// site's y). Its layout is bare: no plate is laid under it and no course
// marks a socket left empty (its gate's gap, at 3) — it is nobody's to build
// on but the band's.
import { Suspense, useMemo } from 'react';
import * as THREE from 'three';
import { useTexture } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useGameStore } from '@/game/store/gameStore';
import { useAppStore } from '@/game/store/appStore';
import { MARKED_OUT } from '@/game/data/builds';
import { KEEP_PART_BY_ID } from '@/game/data/keep';
import { RUBBLE } from '@/game/data/landBuilds';
import { KEEP_SITE_ID, SITE_LAYOUTS, siteById, siteGate, siteSockets, sitesIn, type SocketSite } from '@/game/sites/sites';
import { groupBy } from '@/lib/groupBy';
import { buildableForLabAsset, labAssetId } from '@/game/data/buildables';
import { labDamagedForm } from '@/game/data/labCapabilities';
import ConstructionSite from './ConstructionSite';
import { InstancedPiece } from './InstancedProps';
import { Gate } from './MovingPieces';
import { Laid } from './Piece';

/** the same trodden stone the road uses — this is a courtyard, not a lawn */
const PLATE_TEX = '/assets/textures/ground/spr177_128x128.png';
/** how high it lies on the ground (metres) */
const PLATE_AT = 0.05;

function Foundation({ size }: { size: number }) {
  const tex = useTexture(PLATE_TEX);
  const { gl } = useThree();
  // Requested 2026-07-31: a real Options setting (Settings.anisotropy,
  // default 8) instead of a bare literal — see HomeMeadowWater.tsx for the same
  // change against its own hardcoded sites.
  const anisotropy = Math.min(useAppStore((s) => s.settings.anisotropy), gl.capabilities.getMaxAnisotropy());
  useMemo(() => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(size / 4, size / 4);
    tex.anisotropy = anisotropy;
  }, [tex, anisotropy, size]);
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={PLATE_AT} receiveShadow>
      <planeGeometry args={[size, size]} />
      <meshStandardMaterial map={tex} roughness={0.98} metalness={0} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** the piece that one of `type` lies in ruins as: its mold's broken phase at 0 HP where the lab charts one, else itself */
function ruinOf(type: string): string {
  const ruined = labDamagedForm(labAssetId(type), 0);
  return (ruined && buildableForLabAsset(ruined)) || type;
}

/** what stands finished on `site`, but for its gates, which open: of each kind all at once, as Buildings.tsx has it */
function Finished({ site }: { site: SocketSite }) {
  const kinds = useMemo(() => {
    const standing = siteSockets(site).flatMap(({ id, x, z, yaw }) => {
      const part = KEEP_PART_BY_ID[site.parts[id] ?? ''];
      return part && !part.gate && (site.built[id] ?? 0) >= 1 ? [{ piece: part.piece, x, z, yaw, scale: 1 }] : [];
    });
    return [...groupBy(standing, ({ piece }) => piece)];
  }, [site]);
  return kinds.map(([type, nodes]) => (
    <group key={type} name={type}>
      <Suspense fallback={null}><InstancedPiece type={type} nodes={nodes} hit frustumCulled /></Suspense>
    </group>
  ));
}

export default function SiteAssembly({ siteId }: { siteId: string }) {
  const keep = useGameStore((s) => s.keep);
  const sites = useGameStore((s) => s.sites);
  const destination = useGameStore((s) => s.destination);
  const buildings = useGameStore((s) => s.buildings);
  const openBuildingMenu = useGameStore((s) => s.openBuildingMenu);
  // read from the two store fields, not through a selector: siteById sees the
  // keep as a new object each call
  const site = useMemo(() => siteById({ keep, sites }, siteId), [keep, sites, siteId]);
  if (!site || site.world !== (destination ?? null)) return null;

  return (
    <group
      // Wave 31 · keep.y (was hardcoded 0 — see gameStore.ts's foundKeep for
      // where it's now actually threaded through). Always 0 in practice
      // today (see KeepState.y's own doc), real infrastructure regardless.
      position={[site.x, site.y ?? 0, site.z]}
      rotation-y={site.rot ?? 0}
      // L72's click-to-open-menu, extended to the foundation itself — the
      // keep's own PlacedBuilding (game/store/gameStore.ts's foundKeep) is
      // deliberately not rendered by Buildings.tsx (SiteAssembly already
      // owns every visual here), so it needs its own click handler to reach
      // the same "Move the foundation" action BuildingWindow offers it.
      // Only the home keep has a PlacedBuilding to move.
      onClick={site.id !== KEEP_SITE_ID ? undefined : (e: any) => {
        const st = useGameStore.getState();
        if (!st.buildMode || st.buildSelection || st.movingBuilding) return;
        const b = buildings.find((x) => x.type === 'keep');
        if (!b) return;
        e.stopPropagation();
        openBuildingMenu(b.id);
      }}
    >
      {!SITE_LAYOUTS[site.layout].bare && (
        <Suspense fallback={null}>
          <Foundation size={SITE_LAYOUTS[site.layout].size} />
        </Suspense>
      )}
      <Finished site={site} />
      {siteSockets(site).map((sock) => {
        const partId = site.parts[sock.id];
        const part = partId ? KEEP_PART_BY_ID[partId] : null;
        const built = site.built[sock.id] ?? 0;
        if (!part) {
          if (SITE_LAYOUTS[site.layout].bare) return null;
          // an empty socket: a low course of stone marking out the place, so
          // the shape of the castle-to-be is legible from the first day
          return (
            <group key={sock.id} position={[sock.x, PLATE_AT, sock.z]} rotation-y={sock.yaw}>
              <Suspense fallback={null}><Laid build={MARKED_OUT[sock.kind]} /></Suspense>
            </group>
          );
        }
        return (built < 1 || part.gate) && (
          <group key={sock.id} position={[sock.x, 0, sock.z]} rotation-y={sock.yaw}>
            <Suspense fallback={null}>
              {/* (a band's walls are nobody's to build: what has been battered down there is no plan of anything) */}
              {built < 1 && site.ruined?.[sock.id] && SITE_LAYOUTS[site.layout].bare ? <Laid build={RUBBLE[sock.kind]} /> : built < 1
                ? <ConstructionSite type={site.ruined?.[sock.id] ? ruinOf(part.piece) : part.piece} progress={built} ground={site.y ?? 0} />
                : <Gate type={part.piece} open={siteGate(site, sock.id) === 'open'} />}
            </Suspense>
          </group>
        );
      })}
    </group>
  );
}

/** G-15b · every socket site but the home keep standing where the player is: an outlaw band's stronghold */
export function SitesHere() {
  const keep = useGameStore((s) => s.keep);
  const sites = useGameStore((s) => s.sites);
  const destination = useGameStore((s) => s.destination);
  if (!destination) return null;
  return (
    <>
      {sitesIn({ keep, sites }, destination).map((s) => <SiteAssembly key={s.id} siteId={s.id} />)}
    </>
  );
}
