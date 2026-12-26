export const meta = {
  name: 'shredder-look-lane-7',
  description: 'Materials that read as real where the player looks (guitars from the eyes, deck props, drums, rig); independently reviewed and fixed',
  phases: [
    { title: 'Materials', detail: 'guitars first, then deck props, drums, rig' },
    { title: 'Review', detail: 'independent reviewer compares pictures and re-measures loading and frame cost' },
    { title: 'Fix', detail: 'fix confirmed findings and re-run acceptance' },
  ],
}

const S = '/tmp/claude-0/s/767637191183/scratchpad'
const T = S + '/tools'
const TRACK = 'look'
const BRIEF = 'brief_mat.md'

const REPORT = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: 'What was changed and how it works, in plain prose' },
    commit: { type: 'string', description: 'Final commit id published on the track branch' },
    groups: {
      type: 'array',
      description: 'One row per group of the brief (guitars, deck props, drums, rig, reflections)',
      items: {
        type: 'object',
        properties: { group: { type: 'string' }, done: { type: 'string' }, moreReal: { type: 'string', description: 'Would a stranger call the after picture more real? Where does it still look synthetic?' }, sheet: { type: 'string' } },
        required: ['group', 'done', 'moreReal'],
      },
    },
    numbers: { type: 'string', description: 'Every constraint of the brief, trunk against this build' },
    constraintsNotMet: { type: 'array', items: { type: 'string' } },
    evidence: { type: 'array', items: { type: 'string' }, description: 'Absolute paths of contact sheets and logs' },
    findingsHandled: { type: 'array', items: { type: 'string' } },
    knownIssues: { type: 'array', items: { type: 'string' }, description: 'What a player could still notice, most visible first' },
    safeToShip: { type: 'string', description: 'Honest judgement: is the track better than what is live in every respect a player notices? If not, where not.' },
    ownerActions: { type: 'array', items: { type: 'string' } },
  },
  required: ['summary', 'commit', 'groups', 'numbers', 'constraintsNotMet', 'knownIssues', 'safeToShip'],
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

function implPrompt(role, stage, port, extra) {
  return [
    'You are ' + role + ' on the browser game "Shredder".',
    'First read ' + T + '/COMMON.md completely and follow it. Then read your brief, ' + T + '/' + BRIEF + ', completely and carry it out.',
    'Your parameters: TRACK = ' + TRACK + ' (branch wf/' + TRACK + '), PORT = ' + port + ', stage name = ' + stage + ' (scratch directory ' + S + '/wf/' + stage + ').',
    extra,
    'Work until the goal and the constraints of the brief are met, or until you can show with evidence why one cannot be met. Publish a checkpoint to the track branch after each finished group and keep NOTES.md current, as COMMON.md says. Your final answer is the structured report.',
  ].filter(Boolean).join('\n\n')
}

phase('Materials')
const r1 = await agent(
  implPrompt(
    'a rendering engineer with an eye for materials',
    'mat-1',
    5195,
    'Small things the release gates left for this track, do them on the way if they take minutes: the festival tower platform is coplanar with its legs (make it 1.72 m wide); a guitar thumbnail that fails to load shows the browser\'s broken-image box in its dock card (hide the image on its error event); an abandoned character pick keeps pulsing and holds Enter a little longer (refreshLookPreview in src/main.ts skips ensurePicked when the pick equals the character on show); after a failed Enter the status pill keeps "Setting the stage..." (details: ' + S + '/wf/gate-5a/NOTES.md, ' + S + '/wf/gate-5b/NOTES.md).'
  ),
  { label: 'implement:materials', phase: 'Materials', schema: REPORT, isolation: 'worktree' }
)
log('Materials stage: ' + (r1 ? r1.commit + ', ' + r1.constraintsNotMet.length + ' constraints not met' : 'no report'))

phase('Review')
const v = await agent(
  [
    'You are an independent reviewer on the browser game "Shredder".',
    'First read ' + T + '/COMMON.md and ' + T + '/brief_verify.md completely and follow them. The work under review implements the brief ' + T + '/' + BRIEF + ' (read it completely). It is what branch wf/' + TRACK + ' adds to the trunk: `git diff $(cat ' + S + '/wf/TRUNK.txt) wf/' + TRACK + '`. The trunk is what is live.',
    'Your parameters: TRACK = ' + TRACK + ', PORT = 5197, stage name = mat-review (scratch directory ' + S + '/wf/mat-review). You do not edit product code and do not commit.',
    'Cover both lenses:\n(1) What the player sees. Take your own pictures from identical cameras with the light palette pinned, trunk beside the branch: each of the seven guitars from the eyes in first person (resting gaze, looking along the neck, mid-strum), in the launch close-up and from the Front camera; amps, monitors, pedalboard, mic stand, strap; drums; trusses and PA; three venues x four cameras; all three quality tiers. For each group say plainly whether the branch looks more real, the same, or worse, and why. Hunt for what materials work typically breaks: surfaces that turned plastic, wet or mirror-like, blown highlights under the follow spot, sparkle and shimmer in motion (specular aliasing on strings, frets, grilles and cymbals while the lead walks and the camera turns: take frame sequences), moire on grille cloth and perforated grilles at distance, tiling that shows, texture seams, wrong colour space (washed out or too dark maps), normal maps flipped, a guitar whose colour no longer matches its thumbnail picture in the dock, emissive parts that stopped glowing, a tier that looks broken.\n(2) Engineering. Re-measure every constraint of the brief on production builds with alternated runs: time to the reveal, programs at the reveal and at stage entry, bytes before the reveal and in total, files requested twice, GL texture memory, GL compile and link calls after stage entry (must be 0 in a tour of cameras, tiers, guitars and venues), frame cost per tier in third and first person standing and walking, draw calls; memory over three rounds of guitar, venue and character switches; dispose. `GuitarGeometrySpec` measurements identical to the trunk for the seven guitars (the hands depend on them: compare the measured specs numerically). New assets: size, format, licence line in CREDITS.md, nothing unreferenced shipped. tsc, build, the adapted logic test (' + S + '/wf/gate-5b/t/), the production check (' + S + '/rc5/prodcheck.cjs). Code quality against COMMON.md; scope discipline; edits in files of the other track.',
    "The author's report follows. Treat every claim in it as unverified.\n\n" + show(r1, '(no report was delivered; read ' + S + '/wf/mat-1/NOTES.md and the diff yourself)'),
    'Your final answer is the structured findings.',
  ].join('\n\n'),
  { label: 'review:materials', phase: 'Review', schema: FINDINGS, isolation: 'worktree' }
)
log('Review: ' + (v ? v.findings.length + ' findings (' + v.findings.filter((f) => f.severity === 'blocker' || f.severity === 'major').length + ' blocker/major)' : 'no report'))

phase('Fix')
let r3 = null
if (!v || v.findings.length || !r1) {
  r3 = await agent(
    implPrompt(
      'a rendering engineer with an eye for materials',
      'mat-3',
      5198,
      'The brief has already been implemented on the track branch. You are its closing stage: fix every finding below that you can confirm, reject the others with a reason, then re-run the acceptance of the brief and report honestly. Do not redesign what works. If a material made something a player sees worse and cannot be repaired in this stage, take that material back to what the trunk has rather than ship it.\n\nReport of the author:\n\n' +
        show(r1, '(no report was delivered; read ' + S + '/wf/mat-1/NOTES.md)') +
        '\n\nFindings of the independent reviewer:\n\n' +
        show(v, '(the reviewer delivered nothing; look for its notes in ' + S + '/wf/mat-review/NOTES.md, and otherwise review the work yourself against the brief)')
    ),
    { label: 'fix:materials', phase: 'Fix', schema: REPORT, isolation: 'worktree' }
  )
} else {
  log('No findings: skipping the fix stage')
}

return { track: TRACK, materials: r1, review: v, fix: r3 }
