// For the tests of what stands on the page itself: screens, windows, their parts. Such a file begins with the line
//
//   // @vitest-environment happy-dom
//
// which gives it a page to stand on, and its first import is this one, before anything of the game is loaded. The rest is
// @testing-library/react: a part is found the way a screen reader finds it, by what it is and what it is called.
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// There is no server behind this page: nothing that is asked for is there, unless a test answers for it itself.
globalThis.fetch = async () => new Response(null, { status: 404 });

afterEach(cleanup);
