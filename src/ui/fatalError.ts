function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * Replaces the loading screen with a readable message when the game cannot start, instead of
 * leaving the player in front of a loader that never finishes.
 */
export function showFatalError(detail: string): void {
  const overlay = document.getElementById('fatalError');
  const detailEl = document.getElementById('fatalErrorDetail');
  if (!overlay || !detailEl) return;
  detailEl.textContent = detail;
  overlay.classList.remove('hidden');
  document.getElementById('btnFatalReload')?.addEventListener('click', () => window.location.reload(), { once: true });
}

/** Rejection handler for the startup promise: logs the error and explains it to the player. */
export function reportBootFailure(err: unknown): void {
  console.error('Shredder failed to start:', err);
  showFatalError(
    hasWebGL()
      ? 'Something went wrong while loading the stage. Check your connection and reload the page.'
      : 'This browser or device has no WebGL support, or hardware acceleration is turned off. Enable it or try another browser.'
  );
}
