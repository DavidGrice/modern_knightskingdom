/** What a model is called: the name of its file, without folder and ending ("/assets/props/creatures/l7339200.glb" is
 *  l7339200). The rig lab's data and the OBJ files go by the same names. One that is cut out of another is called by both:
 *  "/assets/props/buildings/oc6098-2.glb#gate" is oc6098-2#gate, the gate in the front of a castle (movingParts.ts). */
export const modelName = (url: string): string => url.slice(url.lastIndexOf('/') + 1).replace(/\.glb(?=#|$)/i, '');

/** the files that the game has under another name than the original's */
const COPIES: Readonly<Record<string, string>> = { cannon: 'c3_cannon' };

/** What the original calls the model `name`. The tables of what is in its models (tools/model-parts.py) go by that. */
export const originalName = (name: string): string => COPIES[name] ?? name;
