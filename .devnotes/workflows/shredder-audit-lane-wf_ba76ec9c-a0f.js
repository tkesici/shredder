export const meta = {
  name: 'shredder-audit-lane',
  description: 'Measured loading plan, then a read-only re-check of gameplay, audio and engine code with one adversarial verifier',
  phases: [
    { title: 'Loading plan', detail: 'boot timeline, shader program clustering, prioritised options' },
    { title: 'Find', detail: 'one auditor per area, one at a time' },
    { title: 'Verify', detail: 'adversarial verifier tries to refute every finding' },
  ],
}

const S = '/tmp/claude-0/s/767637191183/scratchpad'
const T = S + '/tools'

const FOUND = {
  type: 'object',
  properties: {
    filesRead: { type: 'array', items: { type: 'string' } },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          file: { type: 'string' },
          line: { type: 'integer' },
          severity: { type: 'string', enum: ['blocker', 'major', 'minor', 'nit'] },
          summary: { type: 'string' },
          scenario: { type: 'string', description: 'Concrete inputs or steps and the wrong outcome' },
          confirmedAtRuntime: { type: 'boolean' },
          howConfirmed: { type: 'string' },
          suggestedFix: { type: 'string' },
        },
        required: ['id', 'file', 'severity', 'summary', 'scenario', 'confirmedAtRuntime', 'suggestedFix'],
      },
    },
    checkedAndSound: { type: 'array', items: { type: 'string' }, description: 'Risky-looking things that were checked and are correct' },
  },
  required: ['filesRead', 'findings'],
}

const VERDICTS = {
  type: 'object',
  properties: {
    verdicts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          verdict: { type: 'string', enum: ['confirmed', 'refuted', 'unclear'] },
          reason: { type: 'string', description: 'What you read or ran, and what it showed' },
          severity: { type: 'string', enum: ['blocker', 'major', 'minor', 'nit'] },
          fix: { type: 'string', description: 'The fix you would make, corrected if the finder suggested a wrong one' },
        },
        required: ['id', 'verdict', 'reason'],
      },
    },
  },
  required: ['verdicts'],
}

const PLAN = {
  type: 'object',
  properties: {
    planFile: { type: 'string', description: 'Absolute path of the full written plan' },
    summary: { type: 'string' },
    timeline: { type: 'string', description: 'Boot timeline with numbers' },
    programs: { type: 'string', description: 'Shader program clusters and the unifications, with programs saved by each' },
    options: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          expectedSaving: { type: 'string' },
          risk: { type: 'string' },
          effort: { type: 'string' },
          where: { type: 'string', description: 'Files and functions' },
        },
        required: ['title', 'expectedSaving', 'risk', 'effort', 'where'],
      },
    },
    metrics: { type: 'string', description: 'How to prove an improvement without a real GPU' },
    openQuestions: { type: 'array', items: { type: 'string' } },
  },
  required: ['planFile', 'summary', 'options'],
}

const AREAS = [
  {
    key: 'gameplay',
    files:
      'src/game/GameController.ts, src/game/Songs.ts, src/theory/chords.ts, src/theory/tunings.ts, src/ui/RhythmHighway.ts, src/ui/GameHud.ts, src/ui/fatalError.ts, the UI wiring in src/main.ts (everything after the stage is created), index.html, src/style.css',
    focus:
      'scoring and judging (timing windows against the audio clock, combo, misses, end of song), song start/stop/restart/pause (settings drawer, hidden tab, focus loss), chart generation in Songs.ts (note times, lanes, labels, backing steps, durations), the note highway drawing (timing against the audio clock, resize, device pixel ratio), HUD state sync (does the screen ever lie about state?), keyboard handling (repeat, modifiers, both control schemes, non-QWERTY layouts, keys held while switching mode or losing focus), pointer lock, launch-screen controls, toasts, the settings drawer (focus, Escape, aria), narrow and touch screens',
  },
  {
    key: 'audio',
    files: 'src/audio/AudioEngine.ts, src/audio/EffectsRack.ts, src/audio/AmpPresets.ts, src/audio/BandAndCrowdAudio.ts, and every call into them from src/game/GameController.ts and src/main.ts',
    focus:
      'scheduling against AudioContext time, clicks and pops (envelopes, node start/stop), gain staging and clipping when many strings and the band sound together (render offline with OfflineAudioContext where possible and measure peaks and DC), tuning correctness (MIDI to frequency, chord voicings, the 12-string and bass), strum spread and direction, voices that never stop or pile up (node count over a minute of fast strumming), AudioContext autoplay rules (suspended context, resume on gesture, interrupted on mobile), pause and resume with the song, preset switching mid-note, crowd and band levels, CPU cost per note, behaviour when Web Audio is unavailable',
  },
  {
    key: 'engine',
    files:
      'src/engine/ConcertRenderer.ts, src/engine/FrameGovernor.ts, src/game/StageScene.ts (lifecycle, cameras, movement, input, resize, visibility, venue/guitar/character switching, dispose: not the look), src/game/AssetLoader.ts (downloads, retry, deferred assets, caching: not materials), the boot flow in src/main.ts, src/game/GuitarStrap.ts, src/game/GuitarDetail.ts (robustness of the measurements), vite.config.ts, package.json',
    focus:
      'the boot sequence and its failure paths (a download fails or stalls, the tab is hidden during boot, a deferred character or HDRI arrives after the player moved on or fails), WebGL context loss and restore, no WebGL2 at all, resize and device-pixel-ratio changes (moving between monitors, browser zoom), the frame governor (frame caps, hitches, returning from a hidden tab), two requestAnimationFrame loops and their ordering, movement and collision at stage edges, camera modes, switching venue/guitar/character rapidly or during a transition, leaks across switches (geometries, textures, render targets, skeletons, listeners), dispose completeness, the incremental warm-up (can anything still compile or upload on first use?), numerical robustness of the guitar measurements and the strap fit (degenerate input, NaN)',
  },
]

function findPrompt(area) {
  return [
    'You are auditing the browser game "Shredder".',
    'First read ' + T + '/COMMON.md and ' + T + '/brief_audit.md completely and follow them.',
    'Your stage name is audit-' + area.key + ' (scratch directory ' + S + '/wf/audit-' + area.key + '). You work read-only in /home/user/shredder; the baseline dev server is on port 5173.',
    'Your area: ' + area.files + '.',
    'Look especially at: ' + area.focus + '.',
    'Write your findings to ' + S + '/wf/audit-' + area.key + '/FINDINGS.md as you confirm them (it is your NOTES.md). Your final answer is the structured findings.',
  ].join('\n\n')
}

phase('Loading plan')
const plan = await agent(
  [
    'You are a performance engineer on the browser game "Shredder".',
    'First read ' + T + '/COMMON.md completely and follow it. Then read your brief, ' + T + '/brief_loadaudit.md, completely and carry it out.',
    'Your stage name is loadaudit (scratch directory ' + S + '/wf/loadaudit). You work read-only in /home/user/shredder.',
    'Write the complete plan, with all tables, to ' + S + '/wf/loadaudit/PLAN.md, section by section as you finish each: a later agent implements from that file. Your final answer is the structured summary of it.',
  ].join('\n\n'),
  { label: 'loading-plan', phase: 'Loading plan', schema: PLAN }
)
log('Loading plan: ' + (plan ? plan.options.length + ' options, written to ' + plan.planFile : 'no report'))

// One area at a time: other lanes are running implementation agents on the same machine.
const found = []
for (const area of AREAS) {
  const f = await agent(findPrompt(area), { label: 'find:' + area.key, phase: 'Find', schema: FOUND })
  found.push({ area: area.key, found: f })
  log('Audit ' + area.key + ': ' + (f ? f.findings.length + ' findings' : 'no report'))
}

const all = found.flatMap((r) => ((r.found && r.found.findings) || []).map((f) => Object.assign({ area: r.area }, f)))
let verdicts = null
if (all.length) {
  verdicts = await agent(
    [
      'You are verifying an audit of the browser game "Shredder". Three auditors reported the findings below. Your job is to try to refute each one: read the code it cites (and its callers), and reproduce it at runtime where a short script can. A finding survives only if you can state the failing scenario yourself and it holds. Answer "refuted" when the scenario cannot happen and "unclear" when you could not decide; do not confirm out of politeness.',
      'First read ' + T + '/COMMON.md and ' + T + '/brief_audit.md completely and follow them (read-only in /home/user/shredder, baseline dev server on port 5173, browser runs through the semaphore).',
      'Your stage name is audit-verify (scratch directory ' + S + '/wf/audit-verify). Record verdicts in ' + S + '/wf/audit-verify/NOTES.md as you reach them.',
      'Findings to verify:\n\n' + JSON.stringify(all, null, 1),
      'Your final answer is one verdict per finding id.',
    ].join('\n\n'),
    { label: 'verify:audit', phase: 'Verify', schema: VERDICTS }
  )
}

const byId = new Map(((verdicts && verdicts.verdicts) || []).map((v) => [v.id, v]))
const judged = all.map((f) => {
  const v = byId.get(f.id)
  return Object.assign({}, f, { verdict: v ? v.verdict : 'unverified', verifierReason: v ? v.reason : '', verifierFix: v ? v.fix : '', verifierSeverity: v ? v.severity : undefined })
})
log(
  'Audit verdicts: ' +
    judged.filter((f) => f.verdict === 'confirmed').length + ' confirmed, ' +
    judged.filter((f) => f.verdict === 'refuted').length + ' refuted, ' +
    judged.filter((f) => f.verdict === 'unclear' || f.verdict === 'unverified').length + ' open'
)

return {
  loadingPlan: plan,
  confirmed: judged.filter((f) => f.verdict === 'confirmed'),
  open: judged.filter((f) => f.verdict === 'unclear' || f.verdict === 'unverified'),
  refuted: judged.filter((f) => f.verdict === 'refuted').map((f) => ({ id: f.id, area: f.area, summary: f.summary, reason: f.verifierReason })),
  checkedAndSound: found.flatMap((r) => (r.found && r.found.checkedAndSound) || []),
}
