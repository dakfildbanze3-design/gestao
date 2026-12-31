import crypto from 'node:crypto';

export const ADMIN_PIN_COOKIE = 'gn_admin_pin_session';
const GLOBAL_PIN_KEY = '__gnAdminPinSecret';

function getPinSigningSecret(): string {
  if (process.env.ADMIN_PIN_SECRET) {
    return process.env.ADMIN_PIN_SECRET;
  }
  const g = globalThis as unknown as Record<string, string | undefined>;
  if (!g[GLOBAL_PIN_KEY]) {
    g[GLOBAL_PIN_KEY] = crypto.randomBytes(32).toString('base64url');
  }
  return g[GLOBAL_PIN_KEY]!;
}

export function createPinSessionToken(email: string): string {
  const expiry = Date.now() + 2 * 60 * 60 * 1000; // 2 hours
  const payload = `${email.trim().toLowerCase()}:${expiry}`;
  const sig = crypto.createHmac('sha256', getPinSigningSecret()).update(payload).digest('base64url');
  return Buffer.from(`${payload}:${sig}`).toString('base64url');
}

export function verifyPinSessionToken(token: string | undefined, expectedEmail: string): boolean {
  if (!token || !expectedEmail) return false;
  try {
    const decoded = Buffer.from(token, 'base64url').toString('utf8');
    const parts = decoded.split(':');
    if (parts.length !== 3) return false;
    const [email, expiryStr, sig] = parts;
    if (email !== expectedEmail.trim().toLowerCase()) return false;
    const expiry = Number(expiryStr);
    if (!Number.isFinite(expiry) || Date.now() > expiry) return false;

    const payload = `${email}:${expiryStr}`;
    const expectedSig = crypto.createHmac('sha256', getPinSigningSecret()).update(payload).digest('base64url');
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig));
  } catch {
    return false;
  }
}
