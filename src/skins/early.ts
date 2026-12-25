// What the page has to know of the interface before anything else of the game has come over the line: app/layout.tsx puts both
// of these into its head, so that the first thing one sees is in the colours of the player's own style, and in their size.
import { DEFAULT_SKIN, SKINS } from './rows';

/** Each style's ground, and the words on it: `--ground` and `--on-ground`. */
export const GROUNDS = SKINS.map(({ id, ground, ink }) => `[data-skin='${id}']{--ground:${ground};--on-ground:${ink}}`).join('');

/** Says on <html> how the interface is dressed, before the page is first painted: in which style (the one in the address:
 *  worn.ts, or else the one of the settings: game/store/appStore.ts), with words how large, and whether in strong contrast,
 *  which is as the system asks for it until it has been set in the game. From then on that is Dressed.tsx's business. Plain
 *  words for any browser, and no harm if the storage is barred. */
export const DRESS_THE_PAGE = `(function(){
  var page=document.documentElement,known=${JSON.stringify(SKINS.map(({ id }) => id))},chosen={};
  try{chosen=JSON.parse(localStorage.getItem('kk_settings'))||{}}catch(e){}
  var asked=new URLSearchParams(location.search).get('style');
  page.dataset.skin=known.includes(asked)?asked:known.includes(chosen.uiTheme)?chosen.uiTheme:'${DEFAULT_SKIN}';
  if(chosen.wordSize>0)page.style.setProperty('--ui-size',chosen.wordSize);
  if(chosen.strongContrast===undefined?matchMedia('(prefers-contrast: more)').matches:chosen.strongContrast)page.dataset.contrast='more';
})()`;
