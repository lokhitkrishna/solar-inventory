import { OAuth2Client } from 'google-auth-library';
import { env } from '../config/env';

export interface GoogleIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
}

let client: OAuth2Client | null = null;

/**
 * Verifies a Google ID token (signature, expiry, issuer, audience) and returns
 * the identity it carries, or null if the token is not valid for this app.
 */
export async function verifyGoogleIdToken(idToken: string): Promise<GoogleIdentity | null> {
  if (!env.GOOGLE_CLIENT_ID) return null;
  client ??= new OAuth2Client();
  try {
    const ticket = await client.verifyIdToken({ idToken, audience: env.GOOGLE_CLIENT_ID });
    const payload = ticket.getPayload();
    if (!payload?.sub || !payload.email) return null;
    return {
      sub: payload.sub,
      email: payload.email,
      emailVerified: payload.email_verified === true,
    };
  } catch {
    return null;
  }
}
