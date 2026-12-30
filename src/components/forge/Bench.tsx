'use client';
// Every weapon one can make, seen from all sides, and what the rules say of it (app/bench/page.tsx, only while developing).
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Color, type Group } from 'three';
import { ELEMENTS, OF_ELEMENT, takesElement, type Element } from '@/game/crafting/elements';
import { seatsIn, PLANS, standard, type Design } from '@/game/crafting/designs';
import { CUTS, jewelItem, JEWELS, OF_CUT, OF_STONE, STONES, type Jewel } from '@/game/crafting/jewels';
import { GRIPS, METALS, OF_GRIP, OF_METAL } from '@/game/crafting/materials';
import { changes, describe } from '@/game/crafting/words';
import { FIGHTS, worthOf } from '@/game/crafting/worth';
import { MELEE_TIER_ORDER } from '@/game/data/melee';
import { WEAPON_SLOTS } from '@/game/data/weapons';
import { clockLabel, daylight, worldEnv } from '@/game/env';
import { calm } from '@/lib/calm';
import { capital } from '@/lib/words';
import { UNIT } from '@/lib/scale';
import Dressed from '@/skins/Dressed';
import Wrought from '../character/gear/Wrought';
import Lights from '../world/Lights';
import { Bar, Line, Part, Seg, Setting, Sheet, Slider } from '../ui/kit';

/** how high the middle of each kind is over the hand that holds it, how far off one sees all of it (metres), and how far it
 *  leans to be seen from above (a crossbow lies flat) */
const FRAME: Readonly<Record<Design['kind'], { middle: number; far: number; leans?: number }>> = {
  sword: { middle: 13 * UNIT, far: 4.2 },
  halberd: { middle: 19 * UNIT, far: 6.4 },
  spear: { middle: 15 * UNIT, far: 5.2 },
  crossbow: { middle: 4 * UNIT, far: 3, leans: 0.9 },
  longbow: { middle: 4 * UNIT, far: 4.6 },
};
const NONE = 'none';

/** What stands on the bench: one turning, or one of each metal side by side. */
function Turning({ designs, turn, apart }: { designs: readonly Design[]; turn: number | null; apart: number }) {
  const row = useRef<Group>(null);
  useFrame((_, dt) => {
    for (const each of row.current!.children) {
      each.rotation.y = turn ?? each.rotation.y + (calm() ? 0 : dt * 0.6);
    }
  });
  return (
    <group ref={row}>
      {designs.map((design, i) => (
        <group key={i} position={[(i - (designs.length - 1) / 2) * apart, 0, 0]}>
          <group rotation-x={FRAME[design.kind].leans ?? 0}><group position-y={-FRAME[design.kind].middle}><Wrought design={design} /></group></group>
        </group>
      ))}
    </group>
  );
}

/** The light is the game's own, of the hour it is there (0 to 1: the day). */
function Stage({ designs, turn, hour, height }: { designs: readonly Design[]; turn: number | null; hour: number; height: string }) {
  const { far } = FRAME[designs[0].kind];
  worldEnv.time = hour;
  const { lamp, air, from } = daylight();
  return (
    <div style={{ height }}>
      <Canvas dpr={[1, 2]} key={`${far} ${designs.length}`} camera={{ fov: 30, position: [0, 0, far], near: 0.1, far: 30 }}>
        <color attach="background" args={[new Color(...air).multiplyScalar(0.12)]} />
        <hemisphereLight color={new Color(...air)} groundColor={new Color(...air).multiplyScalar(0.8)} intensity={1} />
        <directionalLight color={new Color(...lamp)} intensity={1} position={from} />
        {designs.length === 1 && <Lights />}
        <Turning designs={designs} turn={turn} apart={designs.length > 1 ? 0.27 * far : 0} />
      </Canvas>
    </div>
  );
}

const named = <T extends string>(ids: readonly T[], name: (id: T) => string) => ids.map((id) => ({ id, name: name(id) }));
const Row = ({ children }: { children: ReactNode }) => <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2.5rem', alignItems: 'start', padding: '2.5rem' }}>{children}</div>;

/** the page's address may say what to begin with: /bench?kind=halberd&plan=crested&metal=star&grip=oak&jewels=ruby_clear,emerald_perfect&element=flame&turn=0.8 */
function asked(): { design: Design; turn: number | null } {
  const of = new URLSearchParams(window.location.search);
  const one = <T extends string>(name: string, among: readonly T[], or: T) => among.find((id) => id === of.get(name)) ?? or;
  const kind = one('kind', WEAPON_SLOTS, 'sword'), plan = one('plan', MELEE_TIER_ORDER, 'base');
  return {
    design: { ...standard(kind, plan), element: takesElement(kind) ? ELEMENTS.find((id) => id === of.get('element')) : undefined, metal: one('metal', METALS, PLANS[plan].metal), grip: one('grip', GRIPS, 'plain'), jewels: (of.get('jewels') ?? '').split(',').flatMap((id) => JEWELS.filter((jewel) => jewelItem(jewel) === id)) },
    turn: of.has('turn') ? Number(of.get('turn')) : null,
  };
}

export default function Bench() {
  const first = useMemo(asked, []);
  const [chosen, setChosen] = useState<Omit<Design, 'jewels'>>(first.design);
  const [seats, setSeats] = useState<readonly (Jewel | null)[]>(() => [...first.design.jewels, null, null, null].slice(0, 3));
  const [turn, setTurn] = useState(first.turn);
  const [hour, setHour] = useState(0.42);
  const design: Design = { ...chosen, element: takesElement(chosen.kind) ? chosen.element : undefined, jewels: seats.slice(0, seatsIn(chosen)).filter((jewel) => jewel !== null) };
  const plain = standard(design.kind, 'base');
  const set = (one: Partial<Design>) => setChosen({ ...chosen, ...one });
  const { name, made, does } = describe(design);
  const worth = worthOf(design), least = worthOf(plain);
  return (
    <Dressed>
      <div className="ui-screen" style={{ overflow: 'auto', background: 'var(--cover)' }}>
        <Row>
          <Sheet title="The bench">
            <Part title="What to make">
              <Seg label="Weapon" options={named(WEAPON_SLOTS, capital)} value={design.kind} onPick={(kind) => set({ kind })} />
              <Seg label="Drawing" options={named(MELEE_TIER_ORDER, (plan) => PLANS[plan].drawing)} value={design.plan} onPick={(plan) => set({ plan })} />
              <Seg label="Metal" options={named(METALS, (metal) => OF_METAL[metal].name)} value={design.metal} onPick={(metal) => set({ metal })} />
              <p>{OF_METAL[design.metal].says}</p>
              <Seg label="Grip" options={named(GRIPS, (grip) => OF_GRIP[grip].name)} value={design.grip} onPick={(grip) => set({ grip })} />
              <p>{OF_GRIP[design.grip].says}</p>
              {seats.slice(0, seatsIn(design)).map((jewel, i) => {
                const put = (into: Jewel | null) => setSeats(seats.map((was, n) => (n === i ? into : was)));
                return (
                  <Setting key={i} name={`Jewel ${i + 1}`}>
                    <Seg
                      options={named([NONE, ...STONES], (id) => (id === NONE ? 'None' : OF_STONE[id as Jewel['stone']].name))}
                      value={jewel?.stone ?? NONE}
                      onPick={(id) => put(id === NONE ? null : { stone: id as Jewel['stone'], cut: jewel?.cut ?? 'clear' })}
                    />
                    {jewel && <Seg label="Cut" options={named(CUTS, (cut) => OF_CUT[cut])} value={jewel.cut} onPick={(cut) => put({ ...jewel, cut })} />}
                  </Setting>
                );
              })}
              {takesElement(design.kind) && <Seg label="Element" options={named([NONE, ...ELEMENTS], (id) => (id === NONE ? 'None' : OF_ELEMENT[id as Element].name))} value={design.element ?? NONE} onPick={(id) => set({ element: id === NONE ? undefined : id as Element })} />}
              {design.element && <p>{OF_ELEMENT[design.element].says}</p>}
            </Part>
          </Sheet>
          <Sheet title={name}>
            <Stage designs={[design]} turn={turn} hour={hour} height="26rem" />
            <Setting name="Turned"><Slider min={0} max={6.28} step={0.01} value={turn ?? 0} onChange={setTurn} say={(at) => `${Math.round((at * 180) / Math.PI)}°`} /></Setting>
            <Setting name="Hour"><Slider min={0} max={0.99} step={0.01} value={hour} onChange={setHour} say={clockLabel} /></Setting>
            <Part title="What it is"><p>{made}</p>{does.map((line) => <p key={line}>{line}</p>)}</Part>
            <Part title="Beside the plain one">
              <ul className="ui-list">
                {changes(plain, design).map(({ name: of, from, to, better }) => <Line key={of} name={of} words={`${better ? 'Better' : 'Worse'}: ${from} to ${to}`} />)}
              </ul>
              {FIGHTS.map((fight) => <Bar key={fight} of="renown" value={worth[fight] / least[fight] / 2.6}>{fight} {(worth[fight] / least[fight]).toFixed(2)}</Bar>)}
            </Part>
          </Sheet>
        </Row>
        <div style={{ padding: '0 2.5rem 2.5rem' }}>
          <Sheet title={`One of each metal, ${GRIPS.map((grip) => OF_GRIP[grip].name.toLowerCase()).join(', ')}`}>
            {GRIPS.map((grip) => <Stage key={grip} designs={METALS.map((metal) => ({ ...design, metal, grip }))} turn={turn} hour={hour} height="20rem" />)}
          </Sheet>
        </div>
      </div>
    </Dressed>
  );
}
