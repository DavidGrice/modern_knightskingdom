'use client';
// Lettering drawn in the world: the grounds' boundary stones, the plots' stakes, a hauler's "+2 wood". drei's <Text>
// with no font of its own fetches one from cdn.jsdelivr.net and suspends until it has it, and Grounds had no Suspense
// around it. So wherever that host is blocked, down or offline the whole game sat on "Saddling up" for good (found
// 2026-12-24 in a container with no route to it). The font ships with the game now, and each label has a boundary of
// its own: lettering that will not load costs the lettering, never the game.
import { Suspense, type ComponentProps } from 'react';
import { Text } from '@react-three/drei';

/** Inter 600, the HUD's own face, Latin only (OFL-1.1, licence beside it). WOFF: troika's parser cannot read WOFF2 */
export const SIGN_FONT = '/fonts/inter-latin-600.woff';

export default function SignText(props: Omit<ComponentProps<typeof Text>, 'font'>) {
  return (
    <Suspense fallback={null}>
      <Text font={SIGN_FONT} {...props} />
    </Suspense>
  );
}
