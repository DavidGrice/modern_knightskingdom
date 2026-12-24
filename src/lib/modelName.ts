/** What a model is called: the name of its file, without folder and ending ("/assets/props/creatures/l7339200.glb" is
 *  l7339200). The rig lab's data and the OBJ files go by the same names. */
export const modelName = (url: string): string => url.slice(url.lastIndexOf('/') + 1).replace(/\.glb$/i, '');
