// TEMPORARY (2026-12-03): development-only log of which gaze cameras are mounted, to find the "fatal Camera
// error" on the tablet. Remove once found.
let live = 0;

export function cameraMounted(name: string): () => void {
  live += 1;
  if (__DEV__) console.log(`[gaze-debug] ${name} camera mounted; live cameras: ${live}`);
  return () => {
    live -= 1;
    if (__DEV__) console.log(`[gaze-debug] ${name} camera unmounted; live cameras: ${live}`);
  };
}

export const cameraEvents = (name: string) => ({
  onStarted: () => __DEV__ && console.log(`[gaze-debug] ${name} started`),
  onStopped: () => __DEV__ && console.log(`[gaze-debug] ${name} stopped`),
  onInterruptionStarted: (reason: unknown) => __DEV__ && console.log(`[gaze-debug] ${name} interrupted: ${String(reason)}`),
});
