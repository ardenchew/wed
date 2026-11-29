/**
 * The splash plays only between signing in and Home. Landing starts it (fading it in over the
 * form); AppRoutes keeps it up on Home until Home's data has loaded. They are two separate
 * elements, so both time the stamp's animation from this shared start and it never jumps.
 */
let startedAt: number | null = null;

export function startSignInSplash() {
  startedAt = performance.now();
  return startedAt;
}

/** When sign-in started the splash, or null when no sign-in is under way. */
export function signInSplashStartedAt() {
  return startedAt;
}

export function endSignInSplash() {
  startedAt = null;
}
