import type * as THREE from 'three';

/**
 * Milestones of a page load, in the order a first visit passes them. Each is also a
 * `performance.mark` named `shredder:<phase>`, so browser tooling shows them on its timeline.
 */
export type BootPhase =
  /** The game's script starts running: HTML, CSS and both script chunks are down and parsed. */
  | 'script-start'
  /** Every file the first screen needs has arrived. */
  | 'first-screen-downloaded'
  /** Those files are parsed, rigged and measured. */
  | 'first-screen-prepared'
  /** The stage scene exists. */
  | 'stage-built'
  /** Every shader program of the first screen has been handed to the driver. */
  | 'programs-created'
  /** The driver reports them linked and textures are uploaded. */
  | 'programs-linked'
  /** Everything has been drawn once off-view. */
  | 'first-screen-warm'
  /** The launch screen is shown. */
  | 'reveal'
  /** The stage can be entered with the current selection without preparing anything more. */
  | 'enter-ready'
  /** Nothing is left to prepare in the background. */
  | 'background-idle'
  /** The player stands on the stage. */
  | 'stage-entered';

const MARK_PREFIX = 'shredder:';
const BYTES_PER_MB = 1e6;

interface PhaseRecord {
  phase: BootPhase;
  atMs: number;
  programs: number;
}

/**
 * Times the boot. Marking is always on and costs nothing; with `?boot=1` in the address the
 * marks are shown as a table over the launch screen and in the console, together with what a
 * timing means nothing without: the graphics driver, whether it links shaders off the main thread,
 * how many programs existed at each milestone, how much was downloaded and the longest stretch the
 * page did not respond. Nothing is sent or stored anywhere.
 */
class BootReport {
  private readonly enabled = new URLSearchParams(window.location.search).get('boot') === '1';
  private readonly records: PhaseRecord[] = [];
  private renderer: THREE.WebGLRenderer | null = null;
  private parallelCompile = false;
  private panel: HTMLPreElement | null = null;
  private longestTaskMs = 0;
  private longestTaskBeforeRevealMs = 0;
  private transferAtReveal = '';

  constructor() {
    if (!this.enabled || typeof PerformanceObserver === 'undefined') return;
    if (!PerformanceObserver.supportedEntryTypes?.includes('longtask')) return;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) this.longestTaskMs = Math.max(this.longestTaskMs, entry.duration);
    }).observe({ type: 'longtask', buffered: true });
  }

  /** The renderer whose program count and driver the report describes. */
  public attachRenderer(renderer: THREE.WebGLRenderer): void {
    this.renderer = renderer;
    this.parallelCompile = renderer.extensions.has('KHR_parallel_shader_compile');
  }

  /** Records that a milestone was reached; a milestone reached again (a second visit to the stage) keeps its first time. */
  public mark(phase: BootPhase): void {
    if (this.records.some((record) => record.phase === phase)) return;
    performance.mark(MARK_PREFIX + phase);
    this.records.push({ phase, atMs: performance.now(), programs: this.renderer?.info.programs?.length ?? 0 });
    if (!this.enabled) return;
    if (phase === 'reveal') {
      this.longestTaskBeforeRevealMs = this.longestTaskMs;
      this.transferAtReveal = this.describeTransfer();
    }
    if (this.records.some((record) => record.phase === 'reveal')) this.show();
  }

  private describeTransfer(): string {
    const entries = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')];
    let bytes = 0;
    for (const entry of entries) bytes += (entry as PerformanceResourceTiming).transferSize || 0;
    return `${(bytes / BYTES_PER_MB).toFixed(2)} MB in ${entries.length} requests`;
  }

  private describeDriver(): string {
    const gl = this.renderer?.getContext();
    if (!gl) return 'unknown';
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  }

  private show(): void {
    const lines = [
      'Shredder boot report (first visit = fresh profile)',
      `driver: ${this.describeDriver()}`,
      `shaders linked off the main thread: ${this.parallelCompile ? 'yes' : 'no'}`,
      '',
      'milestone                     ms     +ms  programs',
    ];
    let previousMs = 0;
    for (const record of this.records) {
      const at = Math.round(record.atMs);
      lines.push(
        `${record.phase.padEnd(26)}${String(at).padStart(6)}${String(at - Math.round(previousMs)).padStart(8)}${String(record.programs).padStart(10)}`
      );
      previousMs = record.atMs;
    }
    lines.push(
      '',
      `downloaded before reveal: ${this.transferAtReveal} (0 MB = served from cache)`,
      `longest unresponsive stretch before reveal: ${Math.round(this.longestTaskBeforeRevealMs)} ms, so far: ${Math.round(this.longestTaskMs)} ms`
    );

    if (!this.panel) {
      this.panel = document.createElement('pre');
      this.panel.id = 'bootReport';
      this.panel.style.cssText =
        'position:fixed;left:12px;top:76px;z-index:70;margin:0;padding:10px 12px;border-radius:8px;' +
        'background:rgba(0,0,0,0.82);color:#e4e4e7;font:11px/1.45 ui-monospace,Menlo,Consolas,monospace;' +
        'white-space:pre;user-select:text;pointer-events:auto;max-width:calc(100vw - 24px);overflow:auto';
      document.body.appendChild(this.panel);
    }
    this.panel.textContent = lines.join('\n');
    console.info(lines.join('\n'));
  }
}

export const bootReport = new BootReport();
