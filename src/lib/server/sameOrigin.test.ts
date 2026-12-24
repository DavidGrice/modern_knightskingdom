import { describe, expect, it } from 'vitest';
import { sameOrigin } from './sameOrigin';

const post = (origin?: string) =>
  new Request('http://localhost:3102/api/save', { method: 'POST', headers: origin === undefined ? {} : { origin } });

describe('sameOrigin', () => {
  it('takes a POST from the game\'s own origin', () => {
    expect(sameOrigin(post('http://localhost:3102'))).toBe(true);
  });
  it('refuses one from another port or another subdomain of the same site', () => {
    expect(sameOrigin(post('http://localhost:3000'))).toBe(false);
    expect(sameOrigin(post('http://evil.localhost:3102'))).toBe(false);
  });
  it('refuses an Origin it cannot read, and "null" (a sandboxed or opaque origin)', () => {
    expect(sameOrigin(post('not a url'))).toBe(false);
    expect(sameOrigin(post('null'))).toBe(false);
  });
  // a production server says "localhost" in req.url whatever the page was opened as (`next start`, seen 2026-12-24)
  it('goes by the host the browser asked for, not by req.url', () => {
    const at = (host: string, origin: string, more = {}) =>
      sameOrigin(new Request('http://localhost:3000/api/save', { method: 'POST', headers: { host, origin, ...more } }));
    expect(at('192.168.1.5:3000', 'http://192.168.1.5:3000')).toBe(true);
    expect(at('192.168.1.5:3000', 'http://localhost:3000')).toBe(false);
    expect(at('127.0.0.1:3000', 'https://castle.example', { 'x-forwarded-host': 'castle.example' })).toBe(true);
    expect(at('127.0.0.1:3000', 'https://castle.example', { 'x-forwarded-host': 'castle.example:443, inner:3000' })).toBe(true);
    expect(at('127.0.0.1:3000', 'https://evil.example', { 'x-forwarded-host': 'castle.example' })).toBe(false);
  });
  it('lets a request with no Origin through to the route\'s own checks', () => {
    expect(sameOrigin(post())).toBe(true);
  });
});
