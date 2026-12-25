'use client';
import { useAppStore } from '@/game/store/appStore';
import { Part, Sheet } from '../ui/kit';
import { useStackEscape } from './useStackEscape';

/** Every attribution here is kept word for word: the credit to the preservation project and the note on the owned original
 *  are not optional, and the licence of the typefaces asks for the last. */
export default function CreditsStack() {
  const pop = useAppStore((s) => s.pop);
  useStackEscape(pop);
  return (
    <Sheet title="Credits" onClose={pop}>
      <Part title="Knights' Kingdom — Modern" className="ui-prose">
        <p>
          A fan-made 3D remake adventure built with Next.js, React, Three.js and Node.js.
          You begin as a humble peasant and work your way to knighthood and beyond:
          chop, mine, smith, fish — and build a homestead into a castle.
        </p>
      </Part>
      <Part title="Original game" className="ui-prose">
        <p>
          LEGO Creator: Knights&apos; Kingdom (LEGO Media, 2000), built on the
          Superscape VRT 5.10 engine. All models, textures, palettes and sounds in this
          remake were extracted from an original copy of the game.
        </p>
      </Part>
      <Part title="Asset preservation" className="ui-prose">
        <p>
          Models, the global color palette, animations and the sound bank come from the
          Knights&apos; Kingdom decompilation &amp; modernization project — a reverse-engineering
          effort covering the LCA/VCA, DPAK, XVR, SPRT and SOUN formats.
        </p>
        <p>
          Special thanks to Richard Hill, an original developer of the game, who generously
          provided the Superscape SDK 5.71 documentation and VRT headers.
        </p>
      </Part>
      <Part title="Legal" className="ui-prose">
        <p>
          Superscape VRT © Superscape VR plc. LEGO® is a trademark of the LEGO Group, which
          does not sponsor, authorize, or endorse this project. This is a non-commercial fan
          preservation effort in the spirit of the LEGO Island community projects.
        </p>
      </Part>
      <Part title="Technology" className="ui-prose">
        <p>Next.js · React · Three.js · React Three Fiber · Zustand · Node.js</p>
        <p>
          The typefaces of the interface&apos;s styles come from the Fontsource project and are
          under the SIL Open Font License 1.1.
        </p>
      </Part>
    </Sheet>
  );
}
