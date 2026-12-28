'use client';
// Every part of the kit in every state it can be in, to look a style over (app/kit/page.tsx, only while developing). A part
// that is added to the kit is added here too.
import { useState } from 'react';
import { percent } from '@/lib/math';
import Dressed from '@/skins/Dressed';
import Icon from '../icons/Icon';
import { MARKS, type MarkName } from '../icons/marks';
import { ask, Asking, Bar, Button, Card, Field, KeyCap, Line, Part, Seg, Setting, Sheet, Slider, Swatch, Switch, Tabs, Tile } from '.';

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
const ROW = { display: 'flex', flexWrap: 'wrap', gap: '.875rem' } as const;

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
        </div>
      </div>
      <Asking />
    </Dressed>
  );
}
