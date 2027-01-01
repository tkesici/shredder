/**
 * The launch screen's crew pass: the player's name on the card, the ticket that carries it, and the
 * size the whole laminate is drawn at. Picks (guitar, look, venue) are wired in main.ts.
 */

const NAME_STORAGE_KEY = 'shredder.playerName';
const NAME_MAX_LENGTH = 14;

/** Natural size of the laminate and its lanyard (CSS pixels), before it is scaled to the window. */
const RIG_WIDTH_PX = 568;
const RIG_HEIGHT_PX = 830;
const MIN_SCALE = 0.55;
const MAX_SCALE = 1.25;
/** The lead guitarist's body reaches this far left of the window's centre, as a share of its height. */
const GUITARIST_HALF_WIDTH_OF_HEIGHT = 0.14;

export interface LaunchCard {
  /** The name on the pass, trimmed; empty while none has been typed. */
  readonly playerName: string;
  /** True when a name is on the pass; otherwise points the player at the field and returns false. */
  requireName(): boolean;
  /** Called once the launch screen shows: puts the caret in the field when it is still empty. */
  revealed(): void;
  /** Called as the stage is entered. */
  entered(): void;
  /** While the stage is being readied for entry the name cannot change. */
  setLocked(locked: boolean): void;
  /** True when this wheel event scrolls the pass (it is taller than the window and under the pointer). */
  scrollsWheel(e: WheelEvent): boolean;
}

function cleanName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX_LENGTH);
}

function readStoredName(): string {
  try {
    return cleanName(localStorage.getItem(NAME_STORAGE_KEY) ?? '');
  } catch {
    return '';
  }
}

function storeName(name: string): void {
  try {
    if (name) localStorage.setItem(NAME_STORAGE_KEY, name);
    else localStorage.removeItem(NAME_STORAGE_KEY);
  } catch {
    // Storage can be unavailable (private modes, blocked cookies); the name then lasts this visit
  }
}

/**
 * How large the laminate is drawn: as tall as the window allows, and on wide windows no wider than
 * keeps it clear of the guitarist in the middle of the stage.
 */
function fitScale(width: number, height: number): number {
  const byHeight = height / RIG_HEIGHT_PX;
  const byWidth = (width - 16) / (RIG_WIDTH_PX + 22);
  const clearOfGuitarist = Math.max(0.72, (width / 2 - GUITARIST_HALF_WIDTH_OF_HEIGHT * height - 10) / RIG_WIDTH_PX);
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.min(byHeight, byWidth, clearOfGuitarist)));
}

export function setupLaunchCard(): LaunchCard {
  const screen = document.getElementById('launchScreen') as HTMLDivElement;
  const input = document.getElementById('playerName') as HTMLInputElement;
  const head = document.getElementById('lcHead') as HTMLDivElement;
  const monogram = document.getElementById('lcMonogram') as HTMLDivElement;
  const ticketName = document.getElementById('ticketName') as HTMLSpanElement;
  const enterButton = document.getElementById('btnEnterStage') as HTMLButtonElement;
  const scroller = document.getElementById('lcScroller') as HTMLDivElement;

  const ticketFallback = ticketName.textContent ?? '';
  let playerName = readStoredName();
  input.maxLength = NAME_MAX_LENGTH;
  input.value = playerName;

  const showName = (): void => {
    monogram.textContent = playerName ? Array.from(playerName)[0].toLocaleUpperCase() : '';
    monogram.classList.toggle('is-empty', !playerName);
    ticketName.textContent = playerName || ticketFallback;
  };
  showName();

  input.addEventListener('input', () => {
    playerName = cleanName(input.value);
    head.classList.remove('needs-name');
    input.removeAttribute('aria-invalid');
    showName();
    storeName(playerName);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      enterButton.click();
    }
  });
  // What was typed with stray spaces is shown as it will be used
  input.addEventListener('blur', () => {
    if (input.value !== playerName) input.value = playerName;
  });

  const fit = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    screen.style.setProperty('--lc-s', fitScale(w, h).toFixed(3));
    // On tall, narrow screens the pass hangs low, so the player's head and shoulders stay in view above it
    screen.classList.toggle('lc-portrait', w < h * 0.8);
  };
  fit();
  window.addEventListener('resize', fit, { passive: true });

  const finePointer = window.matchMedia('(pointer: fine)');

  return {
    get playerName() {
      return playerName;
    },
    requireName(): boolean {
      if (playerName) return true;
      // Restart the nudge when it is asked for again
      head.classList.remove('needs-name');
      void head.offsetWidth;
      head.classList.add('needs-name');
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return false;
    },
    revealed(): void {
      // On touch screens the caret would open the keyboard over the card before anything was asked
      if (!playerName && finePointer.matches) input.focus({ preventScroll: true });
    },
    entered(): void {
      input.blur();
      window.removeEventListener('resize', fit);
    },
    setLocked(locked: boolean): void {
      input.readOnly = locked;
    },
    scrollsWheel(e: WheelEvent): boolean {
      const target = e.target as Element | null;
      return scroller.scrollHeight > scroller.clientHeight + 1 && !!target?.closest('#lcScroller');
    },
  };
}
