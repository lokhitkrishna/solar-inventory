/**
 * Google sign-in for the mobile app.
 *
 * The native Google module only exists in a development/preview/production
 * build, not in Expo Go. We load it lazily so the app still runs in Expo Go;
 * there the Google button is simply hidden.
 */
type GoogleModule = typeof import('@react-native-google-signin/google-signin');

const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() ?? '';

let cached: GoogleModule | null | undefined;
let configured = false;

function loadModule(): GoogleModule | null {
  if (cached !== undefined) return cached;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cached = require('@react-native-google-signin/google-signin') as GoogleModule;
  } catch {
    cached = null;
  }
  return cached;
}

export function isGoogleSignInAvailable(): boolean {
  return WEB_CLIENT_ID.length > 0 && loadModule() !== null;
}

export class GoogleSignInCancelled extends Error {
  constructor() {
    super('Google sign-in was cancelled');
  }
}

/** Opens the Google account picker and returns a Google ID token. */
export async function getGoogleIdToken(): Promise<string> {
  const mod = loadModule();
  if (!mod || !WEB_CLIENT_ID) {
    throw new Error('Google sign-in is not available in this build.');
  }
  const { GoogleSignin, isErrorWithCode, statusCodes } = mod;
  if (!configured) {
    GoogleSignin.configure({ webClientId: WEB_CLIENT_ID });
    configured = true;
  }
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    // Always show the account picker so staff can choose the right account.
    await GoogleSignin.signOut().catch(() => null);
    const res = await GoogleSignin.signIn();
    if (res.type !== 'success') throw new GoogleSignInCancelled();
    if (!res.data.idToken) throw new Error('Google did not return an ID token.');
    return res.data.idToken;
  } catch (err) {
    if (err instanceof GoogleSignInCancelled) throw err;
    if (isErrorWithCode(err)) {
      if (err.code === statusCodes.SIGN_IN_CANCELLED || err.code === statusCodes.IN_PROGRESS) {
        throw new GoogleSignInCancelled();
      }
      if (err.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new Error('Google Play Services is not available on this phone.', { cause: err });
      }
    }
    throw err;
  }
}

/** Clears the Google session on the phone (used on logout). Never throws. */
export async function signOutGoogle(): Promise<void> {
  const mod = loadModule();
  if (!mod || !configured) return;
  await mod.GoogleSignin.signOut().catch(() => null);
}
