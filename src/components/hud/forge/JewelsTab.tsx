'use client';
// The jewels one has: what each of them does in a weapon, and two alike cut into a finer one.
import type { CSSProperties } from 'react';
import { Button, Part, Setting } from '@/components/ui/kit';
import { INTO_ONE, finerThan } from '@/game/crafting/forge';
import { CUTS, OF_CUT, OF_STONE, STONES, jewelItem, jewelName, type Jewel } from '@/game/crafting/jewels';
import { STONE_WORDS } from '@/game/crafting/words';
import { useGameStore } from '@/game/store/gameStore';

export default function JewelsTab() {
  const has = useGameStore((s) => s.inventory), here = useGameStore((s) => s.nearStations.includes('forge')), { recut } = useGameStore.getState();
  const many = (jewel: Jewel) => has[jewelItem(jewel)] ?? 0;
  return (
    <>
      <p className="fo-says">
        Jewels lie in the ground of the Jewel Deeps. How many a weapon has room for goes by its drawing and by its metal. Two flawed ones of a kind make a clear one, and two clear ones a perfect one.
        {!here && ' But you are not at a forge.'}
      </p>
      <div className="fo-stones">
        {STONES.map((stone) => (
          <Part key={stone} title={<span className="fo-named"><i className="ui-swatch" style={{ '--c': OF_STONE[stone].colour } as CSSProperties} />{OF_STONE[stone].name}</span>}>
            <p className="fo-says">{STONE_WORDS[stone]}</p>
            {CUTS.map((cut) => {
              const jewel = { stone, cut }, finer = finerThan(cut);
              return (
                <Setting key={cut} name={jewelName(jewel)} hint={`You have ${many(jewel) || 'none'}`}>
                  {finer && <Button aria-label={`Cut two into one ${jewelName({ stone, cut: finer }).toLowerCase()}`} disabled={!here || many(jewel) < INTO_ONE} onClick={() => recut(jewel)}>Cut two into one {OF_CUT[finer].toLowerCase()}</Button>}
                </Setting>
              );
            })}
          </Part>
        ))}
      </div>
    </>
  );
}
