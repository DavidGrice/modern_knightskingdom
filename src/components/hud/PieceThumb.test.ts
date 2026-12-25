// A piece of the catalogue in small: its picture, or the sign that stands for it.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BUILDABLE_BY_ID } from '@/game/data/buildables';
import PieceThumb from './PieceThumb';

const drawn = (type: string, more = {}) => renderToStaticMarkup(createElement(PieceThumb, { type, ...more }));

describe("a piece's picture", () => {
  it('is the one it has', () => {
    expect(drawn('mc006', { className: 'option', alt: 'Low Wall' })).toContain(`<img class="option" src="${BUILDABLE_BY_ID.mc006.thumb}" alt="Low Wall" draggable="false"/>`);
    expect(drawn('mc006')).toContain(`<img src="${BUILDABLE_BY_ID.mc006.thumb}" alt="" draggable="false"/>`);
  });

  it('is its sign, where it has none', () => {
    for (const type of ['gate', 'gatehouse', 'campfire']) {
      expect(BUILDABLE_BY_ID[type].thumb).toBeUndefined();
      const markup = drawn(type, { className: 'option' });
      expect(markup).toContain('<div class="option b-ico">');
      expect(markup).not.toContain('<img');
    }
    expect(drawn('campfire')).toContain('<div class="b-ico">');
  });
});
