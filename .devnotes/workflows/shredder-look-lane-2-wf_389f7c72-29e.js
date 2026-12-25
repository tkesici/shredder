export const meta = {
  name: 'shredder-look-lane-2',
  description: 'Independent review and fix of the stage rendering work, then the loading optimisation from the measured plan, reviewed and fixed',
  phases: [
    { title: 'Review render', detail: 'independent reviewer of the merged HDR pipeline, shadows and materials' },
    { title: 'Fix render', detail: 'fix confirmed findings, finish the closing checks' },
    { title: 'Loading', detail: 'fewer shader programs, staged reveal, thumbnails as images, network' },
    { title: 'Review loading', detail: 'independent reviewer re-measures everything' },
    { title: 'Fix loading', detail: 'fix confirmed findings' },
  ],
}

const S = '/tmp/claude-0/s/767637191183/scratchpad'
const T = S + '/tools'
const TRACK = 'look'

const REPORT = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: 'What was built and how it works, in plain prose' },
    commit: { type: 'string', description: 'Final commit id published on the track branch' },
    filesChanged: { type: 'array', items: { type: 'string' } },
    checks: {
      type: 'array',
      description: 'Every task, constraint and acceptance check of the brief with its measured result',
      items: {
        type: 'object',
        properties: { name: { type: 'string' }, result: { type: 'string' }, passed: { type: 'boolean' } },
        required: ['name', 'result', 'passed'],
      },
    },
    numbers: { type: 'string', description: 'Before/after table: programs, draw calls, triangles, frame ms per camera and tier, boot time, bytes' },
    evidence: { type: 'array', items: { type: 'string' }, description: 'Absolute paths of contact sheets and logs' },
    findingsHandled: { type: 'array', items: { type: 'string' }, description: 'Reviewer finding ids: fixed or rejected, with the reason' },
    knownIssues: { type: 'array', items: { type: 'string' } },
    ownerActions: { type: 'array', items: { type: 'string' }, description: 'Things only the owner can do (hosting settings, real-hardware measurements), stated exactly' },
    notesForNextStage: { type: 'string' },
  },
  required: ['summary', 'commit', 'checks', 'knownIssues'],
}

const FINDINGS = {
  type: 'object',
  properties: {
    verdict: { type: 'string', description: 'One paragraph: does the work meet its brief?' },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          severity: { type: 'string', enum: ['blocker', 'major', 'minor', 'nit'] },
          title: { type: 'string' },
          evidence: { type: 'string', description: 'file:line, numbers, image paths looked at, exact steps' },
          suggestedFix: { type: 'string' },
        },
        required: ['id', 'severity', 'title', 'evidence', 'suggestedFix'],
      },
    },
    verifiedOk: { type: 'array', items: { type: 'string' }, description: 'What was checked and found correct, with numbers' },
    suspectedUnverified: { type: 'array', items: { type: 'string' } },
  },
  required: ['verdict', 'findings', 'verifiedOk'],
}

const show = (x, fallback) => (x ? JSON.stringify(x, null, 1) : fallback)
const count = (v) => (v ? v.findings.length + ' findings (' + v.findings.filter((f) => f.severity === 'blocker' || f.severity === 'major').length + ' blocker/major)' : 'no report')

function implPrompt(role, stage, port, brief, extra) {
  return [
    'You are ' + role + ' on the browser game "Shredder".',
    'First read ' + T + '/COMMON.md completely and follow it. Then read your brief, ' + T + '/' + brief + ', completely and carry it out.',
    'Your parameters: TRACK = ' + TRACK + ' (branch wf/' + TRACK + '), PORT = ' + port + ', stage name = ' + stage + ' (scratch directory ' + S + '/wf/' + stage + ').',
    extra,
    'Work until the goal and the constraints of the brief are met, or until you can show with evidence why one cannot be met. Publish checkpoints to the track branch and keep NOTES.md current, as COMMON.md says. Your final answer is the structured report.',
  ].filter(Boolean).join('\n\n')
}

function reviewPrompt(stage, port, brief, range, lens, authorClaims) {
  return [
    'You are an independent reviewer on the browser game "Shredder".',
    'First read ' + T + '/COMMON.md and ' + T + '/brief_verify.md completely and follow them. The work under review implements the brief ' + T + '/' + brief + ' (read it completely). ' + range,
    'Your parameters: TRACK = ' + TRACK + ', PORT = ' + port + ', stage name = ' + stage + ' (scratch directory ' + S + '/wf/' + stage + '). You do not edit product code and do not commit.',
    'Cover both lenses:\n' + lens,
    authorClaims,
    'Your final answer is the structured findings.',
  ].join('\n\n')
}

// --- Render: finished and merged; its author was cut off by the usage cap during the closing checks --------
const RENDER = 'brief_render.md'
const UNFINISHED =
  'The author was cut off during its closing steps and delivered no report. Its claims and numbers are in ' + S + '/wf/render-1/NOTES.md; its last pictures and measurements are ' + S + '/wf/render-1/out/final_*.jpg and perf_final_*.txt. Not done according to its own list: a regression run with quality-tier switching (programs linked on first use, memory), the main-thread cost of procedural texture generation at boot, a numbers table per tier, and a clean-up pass over the full diff.'

const v1 = await agent(
  reviewPrompt(
    'render-review',
    5192,
    RENDER,
    'It is the commit range f29fe67..99e04bf (8 commits, `git diff f29fe67 99e04bf`), which is merged into the trunk you run (branch wf/' + TRACK + ').',
    '(1) What the player sees. Compare before (port 5173) and after from identical cameras: three venues × TPS, POV, Front, Arena, the launch screen in both preview modes, the boot spinner at several progress values, the guitar thumbnails. Is it actually more real (grounded objects, readable materials with depth, crisp believable shadows of the performers and their guitars, believable light), or only darker, blurrier or more saturated? The owner asked for textures and shadows that are "very realistic and 3D": say plainly where the picture still looks flat or synthetic and what would change that most. Is anything overdone (bloom, haze, vignette, grain, the follow-spot glare seen from the stage) or does it hide gameplay (the note highway and HUD must stay readable; the fretboard must stay readable in first person)? Hunt artefacts: shadow acne, peter-panning, shimmering shadow edges while the character moves, AO halos, banding in haze, beams drawn over nearer objects, flicker between frames, seams in tiled textures, wrong colour space, blank frames on venue switch. Check each quality tier and a narrow window.\n(2) Engineering. Quality tiers and the frame governor: drive it with synthetic frame times (vsync-capped at 30, 50, 60 and 144 Hz; GPU-bound; CPU-bound; one hitch) and check it neither degrades capped machines nor oscillates, and that the minimal tier costs no more than the baseline pipeline (measure both on software GL with the same script). Load: count shader programs before and after, and prove nothing compiles on first use during play (wrap gl.createProgram, gl.linkProgram and gl.compileShader from an init script and log any call after the launch screen is shown, through entering the stage and switching camera, venue, guitar and quality tier). Boot time and long tasks against the baseline. Added bytes in public/. Memory over ten venue switches and window resizes. Boot spinner and thumbnails on the shared canvas. Fallback when float render targets are missing. Dispose paths, per-frame allocations, code quality against COMMON.md, scope discipline.',
    UNFINISHED + ' Treat every claim as unverified.'
  ),
  { label: 'review:render', phase: 'Review render', schema: FINDINGS, isolation: 'worktree' }
)
log('Render review: ' + count(v1))

const r3 = await agent(
  implPrompt(
    'a rendering engineer',
    'render-3',
    5194,
    RENDER,
    'The brief has already been implemented and is merged into the trunk (commit range f29fe67..99e04bf). You are its closing stage. ' +
      UNFINISHED +
      ' Fix every finding below that you can confirm and reject the others with a reason; where the reviewer says the picture still looks flat or synthetic, make the improvement that changes it most within the constraints of the brief. Then do the closing steps the author did not reach, re-run the checks of the brief (numbers table included) and report the results honestly. Do not redesign what works.\n\nFindings of the independent reviewer:\n\n' +
      show(v1, '(the reviewer delivered nothing; look for its notes in ' + S + '/wf/render-review/NOTES.md, and otherwise review the work yourself against the brief)')
  ),
  { label: 'fix:render', phase: 'Fix render', schema: REPORT, isolation: 'worktree' }
)
log('Render fix: ' + (r3 ? r3.commit + ' — ' + r3.knownIssues.length + ' known issues' : 'no report'))

// --- Loading (builds on the fixed render pipeline, same branch) --------------------------------------------
const LOAD = 'brief_load.md'
const l1 = await agent(
  implPrompt(
    'a performance engineer',
    'load-1',
    5196,
    LOAD,
    'Final report of the render stage that ran before you on this branch, for orientation (its pipeline is what you warm up and stage):\n\n' +
      show(r3, '(no report was delivered; read ' + S + '/wf/render-3/NOTES.md and ' + S + '/wf/render-1/NOTES.md)')
  ),
  { label: 'implement:loading', phase: 'Loading', schema: REPORT, isolation: 'worktree' }
)
log('Loading stage: ' + (l1 ? l1.commit + ' — ' + l1.knownIssues.length + ' known issues' : 'no report'))

const lv = await agent(
  reviewPrompt(
    'load-review',
    5197,
    LOAD,
    'It is the loading work on branch wf/' + TRACK + ': `git log $(cat ' + S + '/wf/TRUNK.txt)..wf/' + TRACK + '` shows this round of the track; the first commits there close the render stage (already reviewed), the loading work follows them.',
    '(1) What the player experiences. A first visit from a fresh browser profile: first paint, spinner, reveal, how the thumbnails look, entering the stage. Nothing blank, nothing popping in, no dead button. Click Enter Stage the moment it appears; pick each guitar, character and venue quickly and in the middle of another load; switch while a busy state shows; abort deferred requests (route interception) once and repeatedly; hide the tab during boot; a 10 Mbit/s and a 1.5 Mbit/s connection through CDP. Then compare looks with the trunk before this work and with the baseline from identical cameras: three venues × four cameras, launch screen in both preview modes, thumbnails, boot spinner. Any material unification must be invisible: look at before/after close-ups of every class that was unified.\n(2) Engineering. Re-measure every acceptance number of the brief with your own scripts: programs linked before the reveal and in total, zero links or compiles in a frame of play (wrap the gl calls), bytes on the wire before the reveal (and no file downloaded twice: preload mismatches show as duplicate requests), texture memory, draws per launch frame, reveal time A/B against the trunk with alternated production builds, time to a playable stage for an immediate click, long tasks. Races in the staging code: Enter early, selection changed mid-load, double clicks, dispose during a load, a late arrival for a selection that is no longer current. Memory over repeated switches. The boot readout (`?boot=1`). Generated assets: reproducible, credited where needed, dev-only tooling behind import.meta.env.DEV. Edits to files of the other track. Code quality against COMMON.md; scope discipline.',
    "The author's report follows. Treat every claim in it as unverified.\n\n" + show(l1, '(no report was delivered; read ' + S + '/wf/load-1/NOTES.md and the diff yourself)')
  ),
  { label: 'review:loading', phase: 'Review loading', schema: FINDINGS, isolation: 'worktree' }
)
log('Loading review: ' + count(lv))

let l3 = null
if (!lv || lv.findings.length || !l1) {
  l3 = await agent(
    implPrompt(
      'a performance engineer',
      'load-3',
      5198,
      LOAD,
      'The brief has already been implemented on the track branch. You are its closing stage: fix every finding below that you can confirm, reject the others with a reason, then re-run the acceptance measurements of the brief and report the results honestly. Do not redesign what works.\n\nReport of the author:\n\n' +
        show(l1, '(no report was delivered; read ' + S + '/wf/load-1/NOTES.md)') +
        '\n\nFindings of the independent reviewer:\n\n' +
        show(lv, '(the reviewer delivered nothing; look for its notes in ' + S + '/wf/load-review/NOTES.md, and otherwise review the work yourself against the brief)')
    ),
    { label: 'fix:loading', phase: 'Fix loading', schema: REPORT, isolation: 'worktree' }
  )
} else {
  log('No loading findings: skipping the fix stage')
}

return { track: TRACK, renderReview: v1, renderFix: r3, loading: l1, loadingReview: lv, loadingFix: l3 }