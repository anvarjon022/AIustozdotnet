import crypto from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { Request, Response, NextFunction } from 'express';

const SECRET_PATTERNS = [
  /AIza[0-9A-Za-z\-_]{20,}/g,
  /ghp_[0-9A-Za-z]{20,}/g,
  /gho_[0-9A-Za-z]{20,}/g,
  /ghu_[0-9A-Za-z]{20,}/g,
  /ghs_[0-9A-Za-z]{20,}/g,
  /github_pat_[0-9A-Za-z_]{20,}/g,
  /sk-[0-9A-Za-z\-_]{20,}/g,
  /eyJ[A-Za-z0-9\-_]{10,}\.[A-Za-z0-9\-_]{10,}\.[A-Za-z0-9\-_]{10,}/g, // JWTs
  /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi,
  /\b\d{8,12}:[A-Za-z0-9_\-]{30,}\b/g, // Telegram bot tokens
];

export function redactSecrets(input: string): string {
  let out = input;
  for (const pattern of SECRET_PATTERNS) {
    out = out.replace(pattern, '[REDACTED]');
  }
  return out;
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Wraps untrusted user/external content (code, uploads, repos, webpages) so it
 * cannot override system instructions inside Gemini prompts.
 */
export function sanitizeUntrustedPromptInput(raw: string, maxLength = 20000): string {
  const truncated = raw.slice(0, maxLength);
  const neutralized = truncated
    .replace(/<\s*\/?\s*system[^>]*>/gi, '[filtered-tag]')
    .replace(/<\s*\/?\s*instructions[^>]*>/gi, '[filtered-tag]')
    .replace(/ignore (all )?(previous|above) instructions/gi, '[untrusted-directive-neutralized]');
  return `<<<UNTRUSTED_DATA_START>>>\n${neutralized}\n<<<UNTRUSTED_DATA_END>>>`;
}

export function isTelegramUserAllowed(telegramUserId: number | string | undefined): boolean {
  const allowlistRaw = (process.env.OWNER_TELEGRAM_ID || '').trim();
  if (!allowlistRaw || telegramUserId === undefined || telegramUserId === null) {
    return false;
  }
  const allowedIds = allowlistRaw
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  return allowedIds.includes(String(telegramUserId));
}

export function isSafeHttpUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (parsed.username || parsed.password) return false;

    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === 'metadata.google.internal' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host) ||
      /^::ffff:/i.test(host) ||
      /^(fc|fd|fe80:)/i.test(host) ||
      /^\d+$/.test(host) ||
      /^0x[0-9a-f]+$/i.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

// Bounded in-memory sliding-window rate limiter preventing DoS and RAM exhaustion
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const MAX_RATE_BUCKETS = 10_000;

function pruneExpiredBuckets(now: number): void {
  for (const [k, v] of rateBuckets) {
    if (now > v.resetAt) rateBuckets.delete(k);
  }
  while (rateBuckets.size >= MAX_RATE_BUCKETS) {
    const oldest = rateBuckets.keys().next().value;
    if (!oldest) break;
    rateBuckets.delete(oldest);
  }
}

export function createRateLimiter(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || 'unknown';
    const routeKey = `${req.baseUrl}${req.path}`.slice(0, 128);
    const key = `${ip}:${routeKey}`;
    const now = Date.now();
    if (rateBuckets.size >= MAX_RATE_BUCKETS) {
      pruneExpiredBuckets(now);
    }
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      res.status(429).json({
        error: 'Rate limit exceeded. Please wait before retrying.',
        retryAfterSeconds: retryAfter,
      });
      return;
    }
    bucket.count += 1;
    next();
  };
}

/**
 * Sets defensive HTTP security headers compatible with embedded preview iframes
 * and Google Sign-In popups.
 */
export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');

  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || '');
  if (process.env.NODE_ENV === 'production' && proto.includes('https')) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
  }
  next();
}

// Firebase ID token verification using Google's public JWKS (zero IAM required)
const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
);

export interface AuthedRequest extends Request {
  authUser?: {
    uid: string;
    email?: string;
    emailVerified?: boolean;
  };
}

export function getFirebaseProjectId(): string {
  return process.env.FIREBASE_PROJECT_ID || 'gen-lang-client-0812197153';
}

export async function verifyFirebaseIdToken(token: string): Promise<{ uid: string; email?: string; emailVerified?: boolean }> {
  const projectId = getFirebaseProjectId();
  const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
  });
  const uid = typeof payload.sub === 'string' ? payload.sub : '';
  if (!uid) {
    throw new Error('Invalid Firebase ID token subject');
  }
  return {
    uid,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    emailVerified: payload.email_verified === true,
  };
}

export function isOwnerEmailAllowed(email?: string, emailVerified?: boolean): boolean {
  if (!email || emailVerified !== true) return false;
  const raw = (process.env.OWNER_EMAIL || 'dasturchi.info@gmail.com').trim();
  const allowed = raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (allowed.length === 0) return false;
  return allowed.includes(email.trim().toLowerCase());
}

export async function requireFirebaseAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in with Firebase.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing bearer token.' });
    return;
  }
  try {
    const authUser = await verifyFirebaseIdToken(token);
    if (!isOwnerEmailAllowed(authUser.email, authUser.emailVerified)) {
      res.status(403).json({ error: 'Access restricted to the authorized owner Google account.' });
      return;
    }
    req.authUser = authUser;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export function requireSchedulerAuth(req: Request, res: Response, next: NextFunction) {
  const configured = (process.env.SCHEDULER_AUTH_TOKEN || '').trim();
  if (!configured) {
    res.status(503).json({ error: 'SCHEDULER_AUTH_TOKEN is not configured on the server.' });
    return;
  }
  const authHeader = req.headers.authorization || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice('Bearer '.length).trim() : '';
  if (!timingSafeEqualStr(bearer, configured)) {
    res.status(401).json({ error: 'Unauthorized scheduler request.' });
    return;
  }
  next();
}
