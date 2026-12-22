// Google and Apple in the iPhone app (stage 3; src/server/app-sign-in.js,
// apple.js). The app asks the player in the phone's own way: Google in the
// phone's browser, Apple in Apple's sheet (ios/Insight/SignIn.swift). What
// it brings back, the server trades for the session or for the link, and the
// page starts anew with how it went, as it does after Google in a browser
// (app.js, /?google=…, here also /?apple=…).

import { request } from './api.js';
import { nativeSignIn } from './native-app.js';
import { referralCode } from './referral-invite.js';

const PATHS = { google: '/api/auth/app/google', apple: '/api/auth/apple' };

// `kind`: 'google' or 'apple'; `link`: to the account in use. A player who
// closes the browser or the sheet stays where they were.
export async function signInNatively(kind, { link = false } = {}) {
  const ref = referralCode();
  const brought = (await nativeSignIn(kind, ref ? { ref } : {})) ?? { result: 'failed' };
  if (brought.result === 'cancelled') return;
  const { result } = brought.result ? brought : await request('POST', PATHS[kind], { ...brought, link, ...(ref && { ref }) });
  location.replace(`/?${kind}=${encodeURIComponent(result)}`);
}
