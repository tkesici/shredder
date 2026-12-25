export const meta = {
  name: 'shredder-look-lane-4',
  description: 'Finish the independent review of the render pipeline that is live and fix what it finds, then the loading optimisation from the measured plan; reviewed and fixed',
  phases: [
    { title: 'Review render', detail: 'continue the interrupted review on the live trunk' },
    { title: 'Fix render', detail: 'fix what the review still finds' },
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
    knownIssues: { type: 'array', items: { type: 'string' }, description: 'What a player could still notice, most visible first' },
    safeToShip: { type: 'string', description: 'Honest judgement: is the track better than what is live in every respect a player notices? If not, where not.' },
    ownerActions: { type: 'array', items: { type: 'string' }, description: 'Things only the owner can do (hosting settings, real-hardware measurements), stated exactly' },
    notesForNextStage: { type: 'string' },
  },
  required: ['summary', 'commit', 'checks', 'knownIssues', 'safeToShip'],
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

const KNOWN_OPEN = [
  'coloured pools on the deck are much subtler from the stage side (third and first person) than before the overhaul: they are real lights now, vivid toward the lamps and diffuse from behind; the festival deck reads grey-brown there',
  'haze lifts the darkest tones (median luma 1.5-2.4 times the baseline); it reads as haze in a lit room rather than deep black',
  'first person in the minimal tier costs 2-7 % more frame time than the baseline on software GL; the full and reduced tiers 8-23 % more, by design; nothing measured on a real GPU',
  'while the lead walks both shadow maps are redrawn every frame (219-222 draw calls in the minimal tier in third person against 159 standing and 188 on the baseline)',
  'the contact patch and ambient occlusion under the mic stand tripod form a dark triangle heavier than a real stand leaves, in close views',
  'frame-capped devices: in the first 5 seconds the picture steps down in resolution and spends about a second in the minimal tier before returning to full quality for good',
  'governor: a setting whose next step up lies within about 1 % of the refresh interval is retried every 20-50 s',
  'boot is about 11 % slower than the baseline on this machine (18.7 s against 16.8 s; 83 against 75 shader programs at launch): the loading stage after you handles it',
  'first-person arms and guitar cast no shadow (the view model of the other track, about to be replaced)',
].map((x) => '- ' + x).join('\n')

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

// --- Render: live; its review was interrupted and a release-fix stage ran in between ----------------------------
const RENDER = 'brief_render.md'
const v1 = await agent(
  reviewPrompt(
    'render-review',
    5192,
    RENDER,
    'It is the render work as it stands on the trunk, which is live: the range f29fe67..99e04bf plus the release fixes 4f5c44c..744c919 (`git log f29fe67..wf/' + TRACK + ' -- src/engine src/game/StageLighting.ts src/game/StageTextures.ts src/game/ArenaBuilder.ts src/game/DrumKitBuilder.ts src/main.ts`).',
    '(1) What the player sees. Compare the baseline (port 5173) and the trunk from identical cameras. The owner asked for textures and shadows that are "very realistic and 3D": say plainly, view by view, where the picture still looks flat or synthetic and which single change would move it most (name the material, light or effect; cheap ones first). Judge the trade-offs listed as known below with your own eyes, above all the two views the game is played in (third and first person): floor colour, black depth, the follow-spot glare. Then what the review had not reached: the launch screen in both preview modes, the boot spinner at several progress values, the guitar thumbnails; each quality tier and a narrow window (480 px); artefact hunting in motion (shimmering shadow edges while the lead walks, peter-panning, beams over nearer objects, flicker between frames, seams in tiled textures, blank frames on venue switch); the note highway and HUD readability in rhythm mode over the new picture.\n(2) Engineering. Not yet covered: the fallback when float render targets or their multisampling are missing (stub the extensions from an init script and look at the picture); memory over ten venue switches and window resizes; dispose paths (leftover programs, render targets, shadow maps after teardown); per-frame allocations in the render path; resize and device-pixel-ratio change in each tier; the governor against the real loop (not only its simulation) when the tab is hidden and shown again; code quality against COMMON.md; scope discipline.',
    'You continue a review that was interrupted about 50 minutes in. Your predecessor left its confirmed findings, its tools and its pictures in ' + S + '/wf/render-review/ (read NOTES.md first; do not redo what it records: governor simulation, frame cost, program count, lazy compiles and boot are done). After it stopped, a release-fix stage fixed its findings F1-F5, G1 and G2 (' + S + '/wf/render-3/NOTES.md), and the orchestrator compared the result with the baseline (' + S + '/rc1/sheet_hall.jpg, sheet_cf.jpg). Spot-check independently that those fixes hold, then spend your time on what the review had not reached. Treat every claim in the notes as unverified.\n\nKnown and still open in what is live. Do not report these again unless you find one worse than described, or have a concrete cheap fix:\n' + KNOWN_OPEN
  ),
  { label: 'review:render', phase: 'Review render', schema: FINDINGS, isolation: 'worktree' }
)
log('Render review: ' + count(v1))

let r3 = null
if (!v1 || v1.findings.length) {
  r3 = await agent(
    implPrompt(
      'a rendering engineer',
      'render-4',
      5195,
      RENDER,
      'The brief has already been implemented and is live (see "Where the code stands" in COMMON.md; notes in ' + S + '/wf/render-1/NOTES.md and ' + S + '/wf/render-3/NOTES.md). You are its closing stage: fix every finding below that you can confirm and reject the others with a reason; where the reviewer says the picture still looks flat or synthetic, make the changes that move it most within the constraints of the brief, cheapest first, and show each with a before/after from identical cameras. Do not redesign what works, add no shader programs, and leave boot time and loading to the stage after you. Re-run the checks of the brief that your changes touch and report honestly. This stage was interrupted and you continue it from the track branch: G3 and V2 are published there (read the stage NOTES.md first). Order of the rest: P1 (coloured pools on the deck in third person) and V1 (follow-spot flare, tower under the festival lamp) first, because they show in the two views the game is played in; then W1 and MEM if each takes under about twenty minutes; then the closing sheets, publish and finish. List what you leave (M1, M2, M3, Q1, Q2, H1, unless one is trivial) under known issues with what it would take: the loading stage after you matters more to the owner than this tail.\n\nFindings of the independent reviewer:\n\n' +
        show(v1, '(the reviewer delivered nothing; look for its notes in ' + S + '/wf/render-review/NOTES.md, and otherwise review the work yourself against the brief)') +
        '\n\nKnown and still open in what is live:\n' + KNOWN_OPEN
    ),
    { label: 'fix:render', phase: 'Fix render', schema: REPORT, isolation: 'worktree' }
  )
  log('Render fix: ' + (r3 ? r3.commit + ' — ' + r3.knownIssues.length + ' known issues' : 'no report'))
} else {
  log('No render findings: skipping the fix stage')
}

// --- Loading (same branch, after the render fixes) ------------------------------------------------------------
const LOAD = 'brief_load.md'
const l1 = await agent(
  implPrompt(
    'a performance engineer',
    'load-1',
    5196,
    LOAD,
    'Report of the render stage that ran before you on this branch, for orientation (its pipeline is what you warm up and stage):\n\n' +
      show(r3, '(none: the render review found nothing to fix, or its fix stage delivered no report; read ' + S + '/wf/render-3/NOTES.md, and ' + S + '/wf/render-4/NOTES.md if it exists)')
  ),
  { label: 'implement:loading', phase: 'Loading', schema: REPORT, isolation: 'worktree' }
)
log('Loading stage: ' + (l1 ? l1.commit + ' — ' + l1.knownIssues.length + ' known issues' : 'no report'))

const lv = await agent(
  reviewPrompt(
    'load-review',
    5197,
    LOAD,
    'It is the loading work on branch wf/' + TRACK + ': `git log $(cat ' + S + '/wf/TRUNK.txt)..wf/' + TRACK + '` shows this round of the track; any first commits there that close the render stage are reviewed already, the loading work follows them.',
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