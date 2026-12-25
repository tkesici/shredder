export const meta = {
  name: 'shredder-fret-lane-2',
  description: 'Independent review of the chord-fingering hand, then a true first-person view with a picking hand that plays what sounds, reviewed and fixed',
  phases: [
    { title: 'Review fingering', detail: 'independent reviewer of the merged fretting-hand work' },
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
    knownIssues: { type: 'array', items: { type: 'string' } },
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

// Stage 1 (fingering theory and the fretting-hand solver) is finished and merged: its author was cut off
// by the usage cap after writing its final notes, so the review starts from those notes instead of a report.
const v1 = await agent(
  reviewPrompt(
    'fret-1-review',
    5182,
    'brief_fret1.md',
    'It is the commit range f29fe67..582c325 (16 commits, `git diff f29fe67 582c325`), which is merged into the trunk you run (branch wf/' + TRACK + ').',
    '(1) What the player sees. Does every chord of both banks look like its standard chord diagram, on every guitar and every lead character, in third person and first person? Measure fingertip-to-target error, fret-space membership, skin contact height, penetration into neck, fretboard, strings and other fingers, and joint angles from skinned vertex positions with your own script. Look at close-ups. Check the barre (F), the crowded shapes (A, B7), the wide ones (G, C), high positions (power bank), the bass, the 12-string and the classical. Check chord changes (timing, lift, no popping) and the thumb. Judge the wrist and forearm too: does the hand look like a hand a guitarist would recognise, or like a solved constraint problem?\n(2) Engineering. Is the fingering theory right for shapes outside the curated table (unusual shapes, all open, all muted, high barres, the bass mapping)? Is the plumbing complete (free play, rhythm mode, single-string plucks, rock jump, bassist, guitar switch and character switch in the middle of a chord change)? Per-frame cost and allocations of the new posing code against the baseline on port 5173; cost and timing of the one-off solves (does a first-ever chord hitch a frame? is the prepare queue bounded?); memoisation and its invalidation; dead code left from the old shape index; behaviour when a target is unreachable; code quality against COMMON.md (the solver file is over two thousand lines: is it readable, are its constants named and justified?); scope discipline.',
    "The author delivered no report. Its claims are the last three sections of " + S + "/wf/fret-1/NOTES.md (from 'Successor 2, near-final state' on): read them and treat every claim as unverified. Its measuring scripts are in " + S + '/wf/fret-1/.'
  ),
  { label: 'review:fingering', phase: 'Review fingering', schema: FINDINGS, isolation: 'worktree' }
)
log('Fingering review: ' + count(v1))

const r3 = await agent(
  implPrompt(
    'fret-3',
    5184,
    'brief_fret2.md',
    'Findings of the independent reviewer of stage 1. Fix every one you can confirm, before the first-person work:\n\n' +
      show(v1, '(the reviewer delivered nothing; look for its notes in ' + S + '/wf/fret-1-review/NOTES.md, and otherwise check the stage-1 work yourself against ' + T + '/brief_fret1.md before building on it)')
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
    '(1) What the player sees in first person. Does it look like a real guitarist looking down at a strapped guitar (geometry, scale, arms connected to the body, strap, feet and floor, crowd when looking up)? Are the fretting fingers visibly on the right strings and frets for every open chord at the default gaze? Does the pick cross the strings that sound, and pluck the right single string? Scan gaze directions for near-plane cuts, holes in sleeves, head or hat clipping into view, shadow artefacts at close range, haze or bloom washing out the hands. Walking, running, jumping, switching camera modes mid-motion. All seven guitars, all four characters, all headwear, three venues, three quality tiers.\n(2) Engineering and regressions. Third person, launch screen and the band must look and behave as on the trunk apart from intended changes. Were the stage-1 review findings really fixed (re-measure a sample)? GitHub issue #4 (thigh against the guitar while walking and running: measure from skinned vertices for 4 characters × 7 guitars). Leaks over repeated camera-mode, guitar and character switches (renderer.info.memory, programs). Per-frame cost. Leftovers of the removed view model. Pointer lock, gaze limits, hidden tab. Edits to files of the other track. Code quality against COMMON.md; scope discipline.',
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