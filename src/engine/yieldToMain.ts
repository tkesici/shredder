let backgroundChannel: MessageChannel | null = null;
const backgroundWaiters: Array<() => void> = [];

/**
 * Hands the thread back to the browser between slices of preparation work, so that a due frame,
 * input and timers can run. A zero timeout does that without waiting for the next vsync. In a
 * hidden tab there is nothing to draw and browsers hold timers back to one a second, which would
 * stretch a boot of a few hundred slices into minutes; a posted message is not held back, so a
 * page that loads in a background tab is ready when the player comes to it.
 */
export function yieldToMain(delayMs = 0): Promise<void> {
  if (delayMs > 0 || !document.hidden) return new Promise((resolve) => setTimeout(resolve, delayMs));
  if (backgroundChannel === null) {
    backgroundChannel = new MessageChannel();
    backgroundChannel.port1.onmessage = () => backgroundWaiters.shift()?.();
  }
  const channel = backgroundChannel;
  return new Promise((resolve) => {
    backgroundWaiters.push(resolve);
    channel.port2.postMessage(null);
  });
}
