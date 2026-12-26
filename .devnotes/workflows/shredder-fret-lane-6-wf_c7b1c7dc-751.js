export const meta = {
  name: 'shredder-fret-lane-6',
  description: 'Polish what a player still notices in the hands and in first person (framing, fingers running into each other, chord changes, search cost); independently reviewed and fixed',
  phases: [
    { title: 'Polish', detail: 'work the list of brief_fret3.md off, most visible first' },
    { title: 'Review', detail: 'independent reviewer re-measures and looks' },
    { title: 'Fix', detail: 'fix confirmed findings and re-run acceptance' },
  ],
}

const S = '/tmp/claude-0/s/767637191183/scratchpad'
const T = S + '/tools'
const TRACK = 'fret'
const BRIEF = 'brief_fret3.md'

const REPORT = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: 'What was changed and how it works, in plain prose' },
    commit: { type: 'string', description: 'Final commit id published on the track branch' },
    items: {
      type: 'array',
      description: 'One row per item of the brief',
      items: {
        type: 'object',
        properties: { item: { type: 'string' }, status: { type: 'string', enum: ['done', 'partly', 'not done'] }, before: { type: 'string' }, after: { type: 'string' }, picture: { type: 'string' } },
        required: ['item', 'status', 'before', 'after'],
      },
    },
    movedTheWrongWay: { type: 'array', items: { type: 'string' }, description: 'Every measured number that got worse than on the trunk, with both values' },
    evidence: { type: 'array', items: { type: 'string' }, description: 'Absolute paths of contact sheets and logs' },
    findingsHandled: { type: 'array', items: { type: 'string' } },
    knownIssues: { type: 'array', items: { type: 'string' }, description: 'What a player could still notice, most visible first' },
    safeToShip: { type: 'string', description: 'Honest judgement: is the track better than what is live in every respect a player notices? If not, where not.' },
  },
  required: ['summary', 'commit', 'items', 'movedTheWrongWay', 'knownIssues', 'safeToShip'],
}

const FINDINGS = {
  type: 'object',
  properties: {
    verdict: { type: 'string', description: 'One paragraph: does the work meet its brief, and is it safe to ship over the trunk?' },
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

function implPrompt(stage, port, extra) {
  return [
    'You are an engineer on the browser game "Shredder".',
    'First read ' + T + '/COMMON.md completely and follow it. Then read your brief, ' + T + '/' + BRIEF + ', completely and carry it out.',
    'Your parameters: TRACK = ' + TRACK + ' (branch wf/' + TRACK + '), PORT = ' + port + ', stage name = ' + stage + ' (scratch directory ' + S + '/wf/' + stage + ').',
    extra,
    'Work until the list is worked off, or until you can show with evidence why an item cannot be done. Publish a checkpoint to the track branch after each finished item and keep NOTES.md current, as COMMON.md says. Your final answer is the structured report.',
  ].filter(Boolean).join('\n\n')
}

phase('Polish')
const r1 = await agent(implPrompt('fret-6', 5184, ''), { label: 'implement:polish', phase: 'Polish', schema: REPORT, isolation: 'worktree' })
log('Polish stage: ' + (r1 ? r1.commit + ', ' + r1.items.filter((i) => i.status === 'done').length + '/' + r1.items.length + ' items done' : 'no report'))

phase('Review')
const v = await agent(
  [
    'You are an independent reviewer on the browser game "Shredder".',
    'First read ' + T + '/COMMON.md and ' + T + '/brief_verify.md completely and follow them. The work under review implements the brief ' + T + '/' + BRIEF + ' (read it completely). It is what branch wf/' + TRACK + ' adds to the trunk: `git diff $(cat ' + S + '/wf/TRUNK.txt) wf/' + TRACK + '`. The trunk is what is live.',
    'Your parameters: TRACK = ' + TRACK + ', PORT = 5185, stage name = fret-6-review (scratch directory ' + S + '/wf/fret-6-review). You do not edit product code and do not commit.',
    'Cover both lenses:\n(1) What the player sees. For every item the author calls done or partly done: is it really better than on the trunk, in pictures you take yourself from identical cameras and through the real page (first person at the six window sizes, the bass for four characters, rhythm mode in first person with a song running, the crowded chords A, B7, E, Em, Am square on and from the eyes for four characters on two guitars, the three worst chord changes frame by frame)? Does any chord no longer read as its standard diagram? Did anything else a player sees get worse: third person, launch screen, the bassist, walking and running, the pick meeting the strings, the thigh against the guitar.\n(2) Engineering and regressions. Re-measure with your own runs: pads on strings and frets and fingers against each other in both views (4 characters x 7 guitars x 20 chords), the pick matrix, chord changes (rise, skin below string tops), idle fingers, searches on frames of play and the time a frame of play spends in the search, cost per frame against the trunk with alternated builds, leaks over camera, guitar and character switches, tsc, build, the logic test (83 checks), the production build end to end (' + S + '/rc1/prodcheck.cjs). If the search was time-sliced: can a half-finished search ever be shown, survive a guitar or character change, or starve? Code quality against COMMON.md; scope discipline; edits in files of the other track.',
    "The author's report follows. Treat every claim in it as unverified.\n\n" + show(r1, '(no report was delivered; read ' + S + '/wf/fret-6/NOTES.md and the diff yourself)'),
    'Your final answer is the structured findings.',
  ].join('\n\n'),
  { label: 'review:polish', phase: 'Review', schema: FINDINGS, isolation: 'worktree' }
)
log('Review: ' + (v ? v.findings.length + ' findings (' + v.findings.filter((f) => f.severity === 'blocker' || f.severity === 'major').length + ' blocker/major)' : 'no report'))

phase('Fix')
let r3 = null
if (!v || v.findings.length || !r1) {
  r3 = await agent(
    implPrompt(
      'fret-7',
      5187,
      'The brief has already been implemented on the track branch. You are the closing stage: fix every finding below that you can confirm, reject the others with a reason, then re-run the acceptance measurements of the brief and report honestly. Do not redesign what works. If an item of the polish stage made something a player sees worse and cannot be repaired in this stage, take that item out again rather than ship it.\n\nReport of the author:\n\n' +
        show(r1, '(no report was delivered; read ' + S + '/wf/fret-6/NOTES.md)') +
        '\n\nFindings of the independent reviewer:\n\n' +
        show(v, '(the reviewer delivered nothing; look for its notes in ' + S + '/wf/fret-6-review/NOTES.md, and otherwise review the work yourself against the brief)')
    ),
    { label: 'fix:polish', phase: 'Fix', schema: REPORT, isolation: 'worktree' }
  )
} else {
  log('No findings: skipping the fix stage')
}

return { track: TRACK, polish: r1, review: v, fix: r3 }
