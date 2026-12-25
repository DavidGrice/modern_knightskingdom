// What the page has to know of the styles before anything else of the game has come over the line: app/layout.tsx puts both
// of these into its head, so that the first thing one sees is in the colours of the player's own style.
import { DEFAULT_SKIN, SKINS } from './rows';

/** Each style's ground, and the words on it: `--ground` and `--on-ground`. */
export const GROUNDS = SKINS.map(({ id, ground, ink }) => `[data-skin='${id}']{--ground:${ground};--on-ground:${ink}}`).join('');

/** Says on <html> which style it is, before the page is first painted: the one in the address (trial.ts) or the one of the
 *  settings (game/store/appStore.ts). Plain words for any browser, and no harm if the storage is barred. */
export const NAME_THE_SKIN = `(function(){
  var known=${JSON.stringify(SKINS.map(({ id }) => id))},chosen;
  try{chosen=JSON.parse(localStorage.getItem('kk_settings')||'{}').uiTheme}catch(e){}
  var asked=new URLSearchParams(location.search).get('style');
  document.documentElement.dataset.skin=known.includes(asked)?asked:known.includes(chosen)?chosen:'${DEFAULT_SKIN}';
})()`;
