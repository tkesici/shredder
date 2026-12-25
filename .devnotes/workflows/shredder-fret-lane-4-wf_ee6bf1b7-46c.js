export const meta = {
  name: 'shredder-fret-lane-4',
  description: 'Finish the independent review of the fretting hand that is live, then rebuild first person on the real body with a picking hand that plays what sounds; reviewed and fixed',
  phases: [
    { title: 'Review fingering', detail: 'continue the interrupted review on the live trunk' },
    { title: 'First person', detail: 'fix review findings, true first-person view, picking hand' },
    { title: 'Review first person', detail: 'independent reviewer' },
    { title: 'Fix', detail: 'fix confirmed findings and re-run acceptance' },
  ],
}

const S = '/tmp/claude-0/s/767637191183/scratchpad'
const T = S + '/tools'
const TRACK = 'fret'

const REPORT = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: 'What was built and how it works, in plain prose' },
    commit: { type: 'string', description: 'Final commit id published on the track branch' },
    filesChanged: { type: 'array', items: { type: 'string' } },
    checks: {
      type: 'array',
      description: 'Every acceptance check of the brief with its measured result',
      items: {
        type: 'object',
        properties: { name: { type: 'string' }, result: { type: 'string' }, passed: { type: 'boolean' } },
        required: ['name', 'result', 'passed'],
      },
    },
    evidence: { type: 'array', items: { type: 'string' }, description: 'Absolute paths of contact sheets and logs' },
    findingsHandled: { type: 'array', items: { type: 'string' }, description: 'Reviewer finding ids: fixed or rejected, with the reason' },
    knownIssues: { type: 'array', items: { type: 'string' }, description: 'What a player could still notice, most visible first' },
    safeToShip: { type: 'string', description: 'Honest judgement: is the track better than what is live in every respect a player notices? If not, where not.' },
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
  'fingers of one chord run into each other: more than 1 mm in 187/560 third-person and 148/560 first-person poses, up to about 8.7 mm (A and B7 between middle and ring finger; Em index against thumb for devon and maya); needs a new placement strategy, planned as a later stage',
  'a fingering search costs one frame 13-22 ms on this machine; searches ahead of need are at least 120 ms apart and never on a hit frame, but a chord played before its turn is worked out on the frame of its first hit',
  'first person looking fully down: the view model stops rising 0.5-5 degrees earlier than before; maya on the bass shows about 25 px of sleeve hem at the bottom edge',
  'bass: F falls back to its root in both views, F5/F#5/G5 too for chloe, devon and maya in third person; the G5 (High) fingertip sits 1.5-2 mm inside the string ridge of the bass mesh',
  'thumb base inside the headstock in rare poses (chloe/classical/A, 7.9 mm): the neck model ends at the nut',
  'the wrist is at the 60 degree stop of the search in 343/560 third-person and 295/560 first-person poses',
  'maya: coarse palm triangles cut the edge of the neck at power chords (dense samples up to 9 mm inside, vertices within 1.7 mm)',
  'idle index finger in Em touches or nearly touches the open high E for maya and devon on some guitars',
  'the search is chaotic: inputs differing by 3e-5 rad can move a solved wrist by 10-36 mm for 2-4 of 20 fingerings, so single poses differ between runs',
].map((x) => '- ' + x).join('\n')

function implPrompt(stage, port, brief, extra) {
  return [
    'You are an engineer on the browser game "Shredder".',
    'First read ' + T + '/COMMON.md completely and follow it. Then read your brief, ' + T + '/' + brief + ', completely and carry it out.',
    'Your parameters: TRACK = ' + TRACK + ' (branch wf/' + TRACK + '), PORT = ' + port + ', stage name = ' + stage + ' (scratch directory ' + S + '/wf/' + stage + ').',
    extra,
    'Work until the acceptance criteria of the brief are met, or until you can show with evidence why one cannot be met. Publish checkpoints to the track branch and keep NOTES.md current, as COMMON.md says. Your final answer is the structured report.',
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

const v1 = await agent(
  reviewPrompt(
    'fret-1-review',
    5182,
    'brief_fret1.md',
    'It is the fretting-hand work as it stands on the trunk, which is live: the range f29fe67..582c325 plus the release fixes 4eec138, 561ca79 and e54a6cb (`git log f29fe67..wf/' + TRACK + ' -- src/theory src/game/FrettingHand.ts src/game/FretboardGeometry.ts src/engine/HumanIK.ts src/game/GuitarHoldPose.ts src/game/GuitaristCharacter.ts src/game/PovViewmodel.ts src/game/GameController.ts`).',
    '(1) What the player sees. Does every chord of both banks look like its standard chord diagram, on every guitar and every lead character, in third person and first person? Check the barre (F), the crowded shapes (A, B7), the wide ones (G, C), high positions (power bank), the bass, the 12-string and the classical; chord changes (timing, lift, no popping, changes in quick succession, a change interrupted by another); the thumb; the hand while walking, running and jumping; the bassist. Judge the wrist and forearm: does the hand look like a hand a guitarist would recognise?\n(2) Engineering. Is the fingering theory right for shapes outside the curated table (unusual shapes, all open, all muted, high barres, the bass mapping)? Is the plumbing complete (free play, rhythm mode, single-string plucks, rock jump, bassist, guitar switch and character switch in the middle of a chord change)? Memoisation and its invalidation; the scheduling of searches (can a search still land on a frame of play? is the queue bounded? what happens on rapid guitar switches?); behaviour when a target is unreachable; dead code left from the old shape index; per-frame allocations; code quality against COMMON.md (the solver file is about 2400 lines: is it readable, are its constants named and justified, what should be split out?); scope discipline.',
    'You continue a review that was interrupted about 50 minutes in. Your predecessor left its confirmed findings, its measuring tools and its data in ' + S + '/wf/fret-1-review/ (read NOTES.md first; do not redo what it records). After it stopped, a release-fix stage fixed its blocker and several other findings (' + S + '/wf/fret-2/NOTES.md), and the orchestrator re-ran your predecessor\'s measurement on the trunk for alex and maya in both views (' + S + '/rc1/m_alex.json, m_maya.json; summarise with summary.cjs). Spot-check independently that those fixes hold, then spend your time on what the review had not reached. Treat every claim in the notes as unverified.\n\nKnown and still open in what is live. Do not report these again unless you find one worse than described:\n' + KNOWN_OPEN
  ),
  { label: 'review:fingering', phase: 'Review fingering', schema: FINDINGS, isolation: 'worktree' }
)
log('Fingering review: ' + count(v1))

const r3 = await agent(
  implPrompt(
    'fret-3',
    5184,
    'brief_fret2.md',
    'Findings of the independent reviewer of the fretting-hand work. Fix every one you can confirm, before the first-person work:\n\n' +
      show(v1, '(the reviewer delivered nothing; look for its notes in ' + S + '/wf/fret-1-review/NOTES.md, and otherwise check the work yourself against ' + T + '/brief_fret1.md before building on it)') +
      '\n\nKnown and still open in what is live (see your brief for which of these are yours):\n' + KNOWN_OPEN
  ),
  { label: 'implement:first-person', phase: 'First person', schema: REPORT, isolation: 'worktree' }
)
log('First-person stage: ' + (r3 ? r3.commit + ' — ' + r3.knownIssues.length + ' known issues' : 'no report'))

const v3 = await agent(
  reviewPrompt(
    'fret-3-review',
    5185,
    'brief_fret2.md',
    'It is what branch wf/' + TRACK + ' adds to the trunk: `git diff $(cat ' + S + '/wf/TRUNK.txt) wf/' + TRACK + '`.',
    '(1) What the player sees in first person. Does it look like a real guitarist looking down at a strapped guitar (geometry, scale, arms connected to the body, strap, feet and floor, crowd when looking up)? Are the fretting fingers visibly on the right strings and frets for every open chord at the default gaze? Does the pick cross the strings that sound, and pluck the right single string? Scan gaze directions for near-plane cuts, holes in sleeves, head or hat clipping into view, shadow artefacts at close range, haze or bloom washing out the hands. Walking, running, jumping, switching camera modes mid-motion. All seven guitars, all four characters, all headwear, three venues, three quality tiers.\n(2) Engineering and regressions. Third person, launch screen and the band must look and behave as on the trunk apart from intended changes. Were the earlier review findings really fixed (re-measure a sample)? GitHub issue #4 (thigh against the guitar while walking and running: measure from skinned vertices for 4 characters × 7 guitars). Leaks over repeated camera-mode, guitar and character switches (renderer.info.memory, programs). Per-frame cost, and frames that carry a fingering search. Leftovers of the removed view model. Pointer lock, gaze limits, hidden tab. Edits to files of the other track. Code quality against COMMON.md; scope discipline.',
    "The author's report follows. Treat every claim in it as unverified.\n\n" + show(r3, '(no report was delivered; read ' + S + '/wf/fret-3/NOTES.md and the diff yourself)')
  ),
  { label: 'review:first-person', phase: 'Review first person', schema: FINDINGS, isolation: 'worktree' }
)
log('First-person review: ' + count(v3))

let r5 = null
if (!v3 || v3.findings.length || !r3) {
  r5 = await agent(
    implPrompt(
      'fret-5',
      5187,
      'brief_fret2.md',
      'The brief has already been implemented on the track branch (also read ' + T + '/brief_fret1.md, the stage before it). You are the closing stage: fix every finding below that you can confirm, reject the others with a reason, then re-run the acceptance checks of both briefs and report the results honestly. Do not redesign what works.\n\nReport of the first-person author:\n\n' +
        show(r3, '(no report was delivered; read ' + S + '/wf/fret-3/NOTES.md)') +
        '\n\nFindings of the independent reviewer:\n\n' +
        show(v3, '(the reviewer delivered nothing; look for its notes in ' + S + '/wf/fret-3-review/NOTES.md, and otherwise review the work yourself against both briefs)')
    ),
    { label: 'fix:first-person', phase: 'Fix', schema: REPORT, isolation: 'worktree' }
  )
} else {
  log('No findings on the first-person stage: skipping the fix stage')
}

return { track: TRACK, fingeringReview: v1, firstPerson: r3, firstPersonReview: v3, fix: r5 }