// Mending what three draws everything with. Its shaders are put together from pieces (THREE.ShaderChunk), each time one is
// made: whoever mends a piece does so where his module is loaded, which is before anything is drawn.
import * as THREE from 'three';

/** In the piece `name` of three's shaders, has `is` stand where `was` does, the first time that comes up there. */
export function mendShader(name: keyof typeof THREE.ShaderChunk, was: string, is: string): void {
  const piece = THREE.ShaderChunk[name];
  if (piece.includes(is)) return; // it is mended (a module is loaded anew each time it is changed while the game is made)
  if (!piece.includes(was)) throw new Error(`three's "${name}" is no longer what is mended in it`);
  THREE.ShaderChunk[name] = piece.replace(was, () => is);
}
