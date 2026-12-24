// CLN-02 · the unit-test layer for pure logic: `npm run test:unit`. Since wave 63.1 (FEATURE_PLAN.md F-07, OD-11) it
// is a step of CI's required "Typecheck & build" job (.github/workflows/ci.yml), so a failing test blocks the merge.
// Tests live next to the module they cover as *.test.ts.
//
// `vite` is pinned to ^7 in package.json on purpose: vite 8 bundles with rolldown, whose freshly downloaded
// unsigned native binary this development machine's Windows Application Control policy blocks (ERR_DLOPEN_FAILED).
// vite 7's esbuild + rollup binaries load fine. Revisit when that policy or rolldown's signing changes.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      // the same `@/*` → `src/*` alias tsconfig.json declares
      '@': here('./src'),
      // The build of it that the browser gets. Node would take the other, which has a three of its own: a colour that a
      // component made was no colour to the renderer then, and the other way about.
      '@react-three/fiber': here('./node_modules/@react-three/fiber/dist/react-three-fiber.esm.js'),
    },
  },
  // A test may load a component (*.tsx) to call it as a plain function. tsconfig.json says `jsx: preserve`, which
  // leaves the JSX for Next to finish; here it is compiled the way Next does it, with the automatic runtime.
  esbuild: { jsx: 'automatic' },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    server: { deps: { inline: ['@react-three/fiber'] } }, // (or Node would be asked to read that build as the other)
    // Wave 67 · some tests walk a whole grid of cases on purpose (pricing.test.ts, inventorySlice.test.ts's "never
    // pays"): 1.5 s alone, but 3.9 and 5.4 s in the full suite run in parallel on a loaded machine, past vitest's 5 s
    // default, so CI's required job could fail a merge at random. A test that really hangs still fails, at 30 s.
    testTimeout: 30_000,
  },
});
