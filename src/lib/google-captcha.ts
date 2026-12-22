import { createHmac, timingSafeEqual } from 'node:crypto';

export const GOOGLE_CAPTCHA_TICKET_SECONDS = 600;
export const googleCaptchaCookie = (flowId: string) => `ga-google-${flowId}`;
export const pkceVerifierCookie = (name: string, flowId: string) => `${name}-flow-${flowId}-code-verifier`;

export function authFlowId(value: unknown): string | null {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(value) ? value : null;
}

interface GoogleFlow {
  flowId: string;
  destination: string;
  verifier: string;
}

function signature(secret: string, flow: GoogleFlow, expires: number) {
  return createHmac('sha256', secret)
    .update(JSON.stringify(['games-accounts-google-captcha-v1', flow.flowId, flow.destination, flow.verifier, expires]))
    .digest('base64url');
}

export function issueGoogleCaptchaTicket(secret: string, flow: GoogleFlow, now = Date.now()) {
  const expires = now + GOOGLE_CAPTCHA_TICKET_SECONDS * 1000;
  return `${expires}.${signature(secret, flow, expires)}`;
}

export function verifyGoogleCaptchaTicket(secret: string, flow: GoogleFlow, ticket: string, now = Date.now()) {
  if (!/^\d{13}\.[A-Za-z0-9_-]{43}$/.test(ticket)) return false;
  const [stamp, signed] = ticket.split('.');
  const expires = Number(stamp);
  if (expires <= now || expires > now + GOOGLE_CAPTCHA_TICKET_SECONDS * 1000) return false;
  return timingSafeEqual(Buffer.from(signed), Buffer.from(signature(secret, flow, expires)));
}
