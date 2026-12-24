// F-08b · the beacon's POST (app/api/save/route.ts) is a CORS-simple request: a plain form or a no-cors fetch can send
// one with no preflight, and a page on another port or subdomain of the same site carries the player's session cookie
// (SameSite=Lax), so it could post a save over theirs. A browser always sends Origin with a POST — sendBeacon too — so
// the save is taken only from the game's own origin. A request with no Origin is no browser's; PUT's own checks
// (signed in, size, a readable save) still stand for it.
//
// The game's own host is the one the browser asked for — the Host header, or the one a proxy in front passes on — never
// `req.url`'s: a production server puts "localhost" there whatever the page was opened as, and so refused the closing
// save of everyone who had opened it by its address or its domain. No page can set either header on another site's.
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (origin === null) return true;
  const asked = (req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? '').split(',')[0].trim();
  try {
    const from = new URL(origin);
    // read as an address of the same scheme, so ":443" said or left out is the same host
    return from.host === new URL(asked ? `${from.protocol}//${asked}` : req.url).host;
  } catch {
    return false;
  }
}
