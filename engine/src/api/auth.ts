import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import { AppError } from '../infrastructure/errors.ts';

export const COOKIE = 'pa_session';
export const COOKIE_SECONDS = 30 * 24 * 60 * 60;
/** The only principal in this version. Sessions store it, so more can be added later. */
export const OWNER_ID = 'owner';

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];
const digest = (value: string) => createHash('sha256').update(value).digest();
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

/** Authenticates the owner by access token, either as a bearer token or through a signed cookie. */
export class Authenticator {
  private readonly token: string;

  constructor(token: string) {
    this.token = token;
  }

  isToken(candidate: string): boolean {
    return same(candidate, this.token);
  }

  /** A stateless cookie. Changing ACCESS_TOKEN invalidates all of them. */
  issueCookie(now = Date.now()): string {
    const expires = String(now + COOKIE_SECONDS * 1000);
    return `${expires}.${this.sign(expires)}`;
  }

  /** Returns the principal or throws 401/403. */
  authenticate(request: FastifyRequest): string {
    const header = request.headers.authorization;
    if (header?.startsWith('Bearer ') && this.isToken(header.slice(7))) return OWNER_ID;
    if (!this.isCookieValid(request.cookies[COOKIE])) {
      throw new AppError(401, 'unauthorized', 'Sign in first.');
    }
    // SameSite=Strict already blocks cross-site requests; this also covers sibling subdomains.
    if (!SAFE_METHODS.includes(request.method) && !isSameOrigin(request)) {
      throw new AppError(403, 'forbidden_origin', 'Request from another origin.');
    }
    return OWNER_ID;
  }

  private isCookieValid(cookie: string | undefined): boolean {
    const [expires = '', signature = ''] = (cookie ?? '').split('.');
    return (
      /^\d+$/.test(expires) && Number(expires) > Date.now() && same(signature, this.sign(expires))
    );
  }

  private sign(expires: string): string {
    return createHmac('sha256', this.token).update(`cookie:${expires}`).digest('base64url');
  }
}

function isSameOrigin(request: FastifyRequest): boolean {
  const { origin, host } = request.headers;
  return origin !== undefined && URL.parse(origin)?.host === host;
}
