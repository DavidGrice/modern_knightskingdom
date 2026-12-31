'use client';
// Every part of the kit in every state it can be in, to look a style over (app/kit/page.tsx, only while developing). A part
// that is added to the kit is added here too.
import { useRef, useState, type CSSProperties } from 'react';
import type { Chart } from '@/game/atlas/chart';
import { MARKS, type MarkName } from '@/lib/marks';
import { percent } from '@/lib/math';
import Dressed from '@/skins/Dressed';
import Dial from '../../hud/map/Dial';
import { gaze } from '../../hud/map/gaze';
import MapSheet from '../../hud/map/MapSheet';
import type { RoundView } from '../../hud/map/round';
import Icon from '../icons/Icon';
import {
  ask, Asking, Banner, Bar, Button, Card, Field, Hold, KeyCap, Knob, Line, Notice, Part, Person, Reticle, Seg, Setting, Sheet, Slider, Slot, Steps, Swatch, Switch, Tabs, Tile,
} from '.';
import { VALLEY, VALLEY_MARKS, VALLEY_NAMES } from './valley';

const KINDS = [undefined, 'main', 'quiet', 'danger'] as const;
const TABS = [
  { id: 'goods', name: 'Goods', mark: 'sack' }, { id: 'craft', name: 'Craft', mark: 'hammer' }, { id: 'quests', name: 'Quests', mark: 'scroll' },
  { id: 'people', name: 'Roster', mark: 'people' }, { id: 'lore', name: 'Lore', mark: 'book' },
] as const;
const CALLINGS = [
  ['Squire', 'Starts with a sword', 'shield'], ['Woodsman', 'Starts with an axe', 'axe'], ['Quarryman', 'Starts with a pick', 'pick'],
  ['Farmhand', 'Starts with wheat', 'wheat'], ['Prentice', 'Starts at the forge', 'flame'], ['Marshal', 'Not yet earned', 'lock'],
] as const;
const DYES = ['#b40000', '#00169e', '#006c13', '#eac000', '#101010', '#d0d0d0', '#7a4d22'];
const BARS = ['vigour', 'stamina', 'renown'] as const;
const GOODS = [['wood', 236], ['stone', 128], ['iron', 14], ['herb', 7], ['gold', 912]] as const;
const WEAPONS = [['sword', 'Sword'], ['halberd', 'Halberd'], ['spear', 'Spear'], ['crossbow', 'Crossbow', 24], ['longbow', 'Longbow', 8]] as const;
const ROW = { display: 'flex', flexWrap: 'wrap', gap: '.875rem' } as const;
const STACK = { display: 'grid', justifyItems: 'start', gap: '1.125rem' } as const;
const THERE: RoundView = { land: VALLEY, reach: 80, x: 0, z: 26, youX: 0, youZ: 26, turn: -.3, looks: 0, marks: VALLEY_MARKS, hour: { bearing: 130, night: false } };
const ALL_OF_IT: Chart = { land: VALLEY, whole: { minX: -120, maxX: 120, minZ: -120, maxZ: 120 }, marks: VALLEY_MARKS, names: VALLEY_NAMES, you: { x: 0, z: 26, looks: .3 } };

/** What one sees over the world while one plays, over something like a world. */
function Playing() {
  const [inHand, setInHand] = useState<string>('Sword');
  return (
    <div
      style={{
        position: 'relative', gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: 'auto 1fr 20.625rem', gap: '1.25rem', padding: '2.5rem 1.25rem', overflow: 'hidden',
        background: 'linear-gradient(#6fa9d4, #d3e6ea 48%, #7ba052 48%, #44692b)',
      }}
    >
      <div style={{ ...STACK, alignContent: 'end' }}>
        <ul className="ui-plate ui-goods">{GOODS.map(([mark, many]) => <li key={mark}><Icon name={mark} /><b>{many}</b></li>)}</ul>
        <Person picture={<Icon name="helm" size="100%" />} name="Rowan" what="Squire, level 12">
          <Bar of="vigour" value={.8}>8/10</Bar>
          <Bar of="stamina" value={.6} thin />
          <Bar of="renown" value={.35} thin />
        </Person>
        <Person picture={<Icon name="skull" size="100%" />} name="Sir Bartholomew the Red" what="Paladin, level 128"><Bar of="vigour" value={.14}>3/21</Bar></Person>
      </div>
      <div style={{ ...STACK, justifyItems: 'center', alignContent: 'space-between' }}>
        <Banner title="Raiders on the road">From the north and the east, 24 s</Banner>
        <Banner title="Raise the banner" share={.4}>54 s, the plot at 80%</Banner>
        <div style={ROW}>
          <div className="ui-tag">
            <span className="who"><Icon name="skull" /><b>Bandit</b><small>18 m</small></span>
            <Bar of="vigour" value={.6} thin label="Vigour" />
          </div>
          <div className="ui-tag"><span className="who"><Icon name="shield" /><b>King Leo</b><small>4 m</small></span><small>Friendly</small></div>
        </div>
        <div style={{ ...ROW, alignItems: 'center' }}>
          <Reticle /><Reticle foe drawn={.7} />
          <p className="ui-chip"><kbd className="ui-key">E</kbd>Speak with King Leo</p>
          <p className="ui-chip"><small>Hold</small><Hold share={.6}>E</Hold>Chop the tree</p>
          <p className="ui-chip"><small>Hold</small><Hold share={.3}>Enter</Hold><span>Claim the King’s Approach<small className="under">For your kingdom, here where you stand</small></span></p>
        </div>
        <p className="ui-said"><b>King Leo</b>A fine day for it. The gate stands open to you, and so does the hall.</p>
        <p className="ui-over">{inHand}<br /><small>The third blow in a row knocks them down</small></p>
        <div className="ui-belt" role="group" aria-label="Weapons and tools">
          {WEAPONS.map(([mark, name, many], i) => <Slot key={name} mark={mark} name={name} many={many} cap={String(i + 1)} on={inHand === name} onPress={i < 2 ? () => setInHand(name) : undefined} />)}
          <Slot small mark="axe" name="Axe" on /><Slot small mark="pick" name="Pickaxe" /><Slot small mark="rod" name="Fishing rod" />
        </div>
        <div style={{ ...ROW, alignItems: 'center', '--knob': '4rem' } as CSSProperties}>
          <div className="ui-stick" style={{ width: '6.5rem', height: '6.5rem' }}><i /></div><div className="ui-stick runs" style={{ width: '6.5rem', height: '6.5rem' }}><i /></div>
          <Knob does="main" mark="axe" word="Act" what="Chop the tree" /><Knob small does="block" mark="shield" word="Guard" />
        </div>
      </div>
      <div style={{ ...STACK, justifyItems: 'stretch', alignContent: 'start' }}>
        <Card title="A roof for the night">
          <Steps steps={[{ id: 'wood', words: 'Gather wood', have: 20, need: 20 }, { id: 'walls', words: 'Raise walls of stone round the great hall', have: 3, need: 8 }]} />
        </Card>
        <div style={ROW}><p className="ui-chip small"><Icon name="shield" />Patrol</p><p className="ui-chip small"><Icon name="warn" />Not saved, trying again</p></div>
        <Notice mark="wood">You have gathered 3 wood</Notice>
        <Notice gold mark="star">Woodcutting has reached level 5</Notice>
        <Notice>The gate stands open, and the road to the river lies before you.</Notice>
        <div className="ui-where" style={{ justifySelf: 'end', marginTop: '1.25rem' }}>
          <p className="ui-plate ui-place"><b>{"The King’s\nApproach"}</b><span>Day 12, 10:20</span></p>
          <Dial label="Map" view={() => THERE} />
        </div>
      </div>
      <div className="ui-hurt" style={{ '--hurt': .35 } as CSSProperties} />
    </div>
  );
}

/** A window that one thing fills: the large map, with all that lies over it. */
function Filled() {
  const [look] = useState(() => gaze(null)), chart = useRef(ALL_OF_IT);
  return (
    <div style={{ gridColumn: '1 / -1', display: 'grid', height: '44rem' }}>
      <Sheet title="Map" filled className="map-sheet" onClose={() => {}} foot={TABS.map(({ id, name, mark }) => <Button key={id} brief mark={mark}>{name}</Button>)}>
        <MapSheet chart={chart} look={look} name="The King’s Approach" date="Day 12, 10:20" />
      </Sheet>
    </div>
  );
}

export default function Gallery() {
  const [tab, setTab] = useState<string>('goods');
  const [prompt, setPrompt] = useState<string>('keys');
  const [music, setMusic] = useState(.6);
  const [on, setOn] = useState(true);
  const [waits, setWaits] = useState('Interact');
  const [calling, setCalling] = useState<string>('Squire');
  const [dye, setDye] = useState(DYES[0]);
  const [limb, setLimb] = useState('Arms');
  return (
    <Dressed>
      <div className="ui-screen" style={{ overflow: 'auto', background: 'var(--cover)' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', alignItems: 'start', gap: '2.5rem', padding: '2.5rem' }}>
          <Sheet
            title="Satchel"
            tabs={<Tabs label="Parts of the satchel" tabs={TABS} on={tab} onPick={setTab} />}
            page={TABS.find(({ id }) => id === tab)!.name}
            onClose={() => {}}
            foot={<><Button brief mark="back">Put it back</Button><Button kind="main" className="last">Keep it</Button></>}
          >
            <Part title="What one presses">
              <div style={{ display: 'grid', gap: '.875rem' }}>
                <div style={ROW}>{KINDS.map((kind, i) => <Button key={i} kind={kind}>{kind ?? 'plain'}</Button>)}</div>
                <div style={ROW}>{KINDS.map((kind, i) => <Button key={i} kind={kind} mark="hammer">Forge</Button>)}</div>
                <div style={ROW}>{KINDS.map((kind, i) => <Button key={i} kind={kind} mark="lock" disabled>Locked</Button>)}</div>
                <Button kind="main" mark="keep" large wide><span>Return to the realm<small className="under">Sir Rowan, day 12</small></span></Button>
                <Button mark="scroll" large wide>Restore lost session <small className="last">day 11</small></Button>
              </div>
            </Part>
            <Part title="What one sets">
              <Setting name="Prompts" hint="Which keys or buttons the game names">
                <Seg options={[{ id: 'keys', name: 'Keyboard' }, { id: 'pad', name: 'Gamepad' }]} value={prompt} onPick={setPrompt} />
              </Setting>
              <Setting name="Music"><Slider value={music} min={0} max={1} step={.05} onChange={setMusic} say={percent} /></Setting>
              <Setting name="Subtitles" hint="Words under whoever speaks"><Switch on={on} onChange={setOn} /></Setting>
              <Setting name="Silence"><Switch on={!on} onChange={(silent) => setOn(!silent)} /></Setting>
              {['Jump', 'Interact'].map((name, i) => (
                <Setting key={name} name={name}><KeyCap on={waits === name} onPress={() => setWaits(waits === name ? '' : name)}>{waits === name ? 'Press a key' : ['Space', 'E'][i]}</KeyCap></Setting>
              ))}
              <Setting name="Forget everything"><Button kind="danger" onClick={() => ask({ title: 'Forget it all?', words: 'It cannot be brought back.', yes: 'Forget it', danger: true })}>Forget</Button></Setting>
              <p className="ui-note">A note: press <kbd className="ui-key">E</kbd> or <kbd className="ui-key">Shift</kbd> near a thing to use it.</p>
            </Part>
          </Sheet>
          <Sheet title="Knights">
            <Part title="Their calling">
              <div className="ui-tiles">
                {CALLINGS.map(([name, words, mark]) => (
                  <Tile key={name} on={calling === name} disabled={mark === 'lock'} onClick={() => setCalling(name)}>
                    <Icon name={mark} size="2rem" /><b>{name}</b><small>{words}</small>
                  </Tile>
                ))}
              </div>
            </Part>
            <Part title="Their colors">
              <Seg label="What to color" options={['Arms', 'Hands', 'Legs'].map((name, i) => ({ id: name, name, colour: DYES[i + 1] }))} value={limb} onPick={setLimb} />
              <div className="ui-swatches" style={{ marginTop: '.875rem' }}>{DYES.map((colour) => <Swatch key={colour} colour={colour} name={colour} on={dye === colour} onPick={() => setDye(colour)} />)}</div>
            </Part>
            <Part title="How they are">
              <div style={{ display: 'grid', gap: '.875rem' }}>
                {BARS.map((of, i) => <Bar key={of} of={of} value={.72 - i * .18}>{72 - i * 18}</Bar>)}
                {BARS.map((of, i) => <Bar key={of} of={of} value={.72 - i * .18} thin />)}
              </div>
            </Part>
            <Part title="What they have done">
              <ul className="ui-list">
                <Line mark="axe" name="Trees" words="12 more for the next badge" much="1,088" share={.7} />
                <Line mark="hours" name="Time in the realm" much="27 h 26 min" />
                <Line name="Crypts" words="None cleared yet" />
              </ul>
            </Part>
            <Part title="Marks" className="ui-prose">
              <div style={{ ...ROW, marginBottom: '.875rem', fontSize: '1.5rem' }}>
                {(Object.keys(MARKS) as MarkName[]).map((name) => <Icon key={name} name={name} />)}
              </div>
              <p>Words in a page: {'a master’s work — “well made”, at 3 · 4 × 2 studs…'}</p>
            </Part>
          </Sheet>
          <Card title="Sir Rowan">
            <div style={{ display: 'grid', gap: '.875rem' }}>
              <p>Squire of the Lion, day 12</p>
              <Bar of="renown" value={.4} />
              <Tabs label="Who" tabs={TABS.slice(0, 2)} on={tab} onPick={setTab} />
              <Field label="Name" placeholder="Rowan" />
              <Field label="Secret word" type="password" defaultValue="castle" />
              <small>Kept in this browser only.</small>
            </div>
          </Card>
          <Playing />
          <Filled />
        </div>
      </div>
      <Asking />
    </Dressed>
  );
}
