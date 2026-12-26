/** How often a failed preparation is tried in all before it is given up. */
const MAX_ATTEMPTS = 3;
/** Pause before a retry, multiplied by the number of failures so far. */
const RETRY_DELAY_MS = 2000;

interface Entry {
  key: string;
  run: () => Promise<void>;
  /** Asked for by the player, as opposed to prepared ahead on speculation. */
  urgent: boolean;
  failures: number;
  done: Promise<void>;
  resolve: () => void;
  reject: (reason: unknown) => void;
}

/**
 * Prepares what was not needed for the first screen (the audience, other guitars, characters and
 * venues), one item at a time so that two never compete for the GPU.
 *
 * An item is either prepared ahead, in the order it was queued, or asked for by the player, which
 * moves it to the front. Preparing ahead can be stopped for good, which is done when the stage is
 * entered: from then on only what the player asks for is prepared, behind a busy state, and no
 * frame of play pays for something nobody chose. A failed item is retried a few times with a
 * pause in which the others carry on; after that its promise rejects and asking again starts over.
 */
export class StagePreparation {
  private readonly ready = new Set<string>();
  private readonly entries = new Map<string, Entry>();
  private readonly queue: Entry[] = [];
  private current: Entry | null = null;
  /** Settles when the attempt in progress ends, whichever way. */
  private currentAttempt: Promise<void> = Promise.resolve();
  private aheadStopped = false;

  /** `onBusyChange` hears when preparation starts and when nothing is left to do. */
  constructor(private readonly onBusyChange: (busy: boolean) => void) {}

  /** Records that an item needs no preparation: it was part of the first screen. */
  public markReady(key: string): void {
    this.ready.add(key);
  }

  public isReady(key: string): boolean {
    return this.ready.has(key);
  }

  /**
   * Asks for an item to be prepared by `run` and resolves once it is ready. Asking again while it
   * is queued or in progress returns the same promise; `urgent` then still moves it to the front.
   */
  public request(key: string, run: () => Promise<void>, urgent: boolean): Promise<void> {
    if (this.ready.has(key)) return Promise.resolve();
    let entry = this.entries.get(key);
    if (!entry) {
      let resolve!: () => void;
      let reject!: (reason: unknown) => void;
      const done = new Promise<void>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      // Whoever queued an item ahead does not wait for it, and its failure must not go unhandled
      done.catch(() => undefined);
      entry = { key, run, urgent, failures: 0, done, resolve, reject };
      this.entries.set(key, entry);
      this.queue.push(entry);
    }
    if (urgent) {
      // Also for the item in progress: its retries depend on somebody waiting for it
      entry.urgent = true;
      const at = this.queue.indexOf(entry);
      // The item in progress and one that is waiting out a retry pause are not in the queue; the
      // latter rejoins at the front by itself
      if (at > 0) {
        this.queue.splice(at, 1);
        this.queue.unshift(entry);
      }
    }
    this.pump();
    return entry.done;
  }

  /**
   * Withdraws the player's interest in an item they asked for, because they picked something else
   * in its place. It no longer holds up what they want now: it goes behind everything asked for,
   * or, once preparing ahead has stopped, is dropped unless it is in progress, and its promise rejects.
   */
  public release(key: string): void {
    const entry = this.entries.get(key);
    if (!entry || !entry.urgent) return;
    entry.urgent = false;
    const at = this.queue.indexOf(entry);
    if (at < 0) return;
    this.queue.splice(at, 1);
    if (this.aheadStopped) {
      this.drop(entry);
      return;
    }
    let behind = this.queue.findIndex((queued) => !queued.urgent);
    if (behind < 0) behind = this.queue.length;
    this.queue.splice(behind, 0, entry);
  }

  /**
   * Stops preparing ahead for good and resolves when the item in progress, if any, has finished,
   * so that the caller can be sure nothing is compiling behind what it does next.
   */
  public async stopPreparingAhead(): Promise<void> {
    this.aheadStopped = true;
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const entry = this.queue[i];
      if (entry.urgent) continue;
      this.queue.splice(i, 1);
      this.drop(entry);
    }
    // The queue moves on before this continues, so an urgent item may have taken the place of the one
    // waited for. No task boundary lies in between: a frame of the launch screen drawn there would be
    // the last thing a player who is waiting for the stage needs.
    while (this.current !== null) await this.currentAttempt;
  }

  /** Whether nothing is being prepared and nothing is waiting to be. */
  public get idle(): boolean {
    return this.current === null && this.queue.length === 0;
  }

  /** Forgets an item nobody is waiting for; asking for it again starts it afresh. */
  private drop(entry: Entry): void {
    this.entries.delete(entry.key);
    entry.reject(new Error(`${entry.key} is prepared on demand from now on`));
  }

  private pump(): void {
    if (this.current !== null) return;
    const entry = this.queue.shift();
    if (!entry) {
      this.onBusyChange(false);
      return;
    }
    this.current = entry;
    this.onBusyChange(true);
    this.currentAttempt = entry.run().then(
      () => {
        this.ready.add(entry.key);
        this.entries.delete(entry.key);
        this.current = null;
        entry.resolve();
        this.pump();
      },
      (err: unknown) => {
        this.current = null;
        entry.failures++;
        if (entry.failures >= MAX_ATTEMPTS || (this.aheadStopped && !entry.urgent)) {
          this.entries.delete(entry.key);
          entry.reject(err);
        } else {
          setTimeout(() => {
            if (entry.urgent) {
              this.queue.unshift(entry);
            } else if (this.aheadStopped) {
              this.entries.delete(entry.key);
              entry.reject(err);
            } else {
              this.queue.push(entry);
            }
            this.pump();
          }, RETRY_DELAY_MS * entry.failures);
        }
        this.pump();
      }
    );
  }
}
