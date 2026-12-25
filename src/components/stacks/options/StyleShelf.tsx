'use client';
import { useEffect, useRef, useState } from 'react';
import { loadSkin } from '@/skins/load';
import type { SKINS } from '@/skins/rows';
import { doorShape } from '@/skins/view';
import { useWorn, wear } from '@/skins/worn';
import { paintCover } from '../../door/Cover';
import { Tile } from '../../ui/kit';

type Style = (typeof SKINS)[number];

/** a cover in small: as a window of this shape has it, with so many dots to a unit */
const { view: VIEW } = doorShape(1600, 900, 16), DOTS = .3;

/** Styles to pick from, each with its own cover on it and its name in its own letters. */
export default function StyleShelf({ styles }: { styles: readonly Style[] }) {
  return <div className="ui-tiles opt-styles">{styles.map((style) => <StyleTile key={style.id} {...style} />)}</div>;
}

function StyleTile({ id, name, blurb }: Style) {
  const worn = useWorn();
  const picture = useRef<HTMLCanvasElement>(null);
  const [lost, setLost] = useState(false);
  useEffect(() => {
    if (lost) return; // (it is asked for again when it is pressed)
    let here = true;
    loadSkin(id).then(
      (skin) => { if (here) paintCover(picture.current!, skin, VIEW, DOTS); },
      () => { if (here) setLost(true); },
    );
    return () => { here = false; };
  }, [id, lost]);
  return (
    <Tile on={id === worn} onClick={() => void wear(id).then((there) => setLost(!there))}>
      <canvas ref={picture} data-skin={id} aria-hidden="true" />
      <b data-skin={id}>{name}</b>
      <small>{lost ? 'It could not be fetched. Press to try again.' : blurb}</small>
    </Tile>
  );
}
