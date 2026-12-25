export const meta = {
  name: 'shredder-release-gate-2',
  description: 'Independent release gate: is the candidate rc/2 (review fixes of both lanes) better than what is live, with nothing made worse?',
  phases: [{ title: 'Gate', detail: 'measure the candidate against the live trunk and try to refute "safe to ship"' }],
}

const S = '/tmp/claude-0/s/767637191183/scratchpad'
const T = S + '/tools'

const VERDICT = {
  type: 'object',
  properties: {
    ship: { type: 'boolean', description: 'true only if nothing a player notices is worse than on the trunk and the claimed fixes hold' },
    verdict: { type: 'string', description: 'One paragraph, plain' },
    claims: {
      type: 'array',
      description: 'One entry per claimed fix (B1, M1, M2, small fretting findings, G3, V2)',
      items: {
        type: 'object',
        properties: { id: { type: 'string' }, holds: { type: 'boolean' }, evidence: { type: 'string' } },
        required: ['id', 'holds', 'evidence'],
      },
    },
    regressions: {
      type: 'array',
      description: 'Anything worse than on the trunk, with numbers and picture paths; empty if none',
      items: {
        type: 'object',
        properties: { severity: { type: 'string', enum: ['blocker', 'major', 'minor', 'nit'] }, title: { type: 'string' }, evidence: { type: 'string' } },
        required: ['severity', 'title', 'evidence'],
      },
    },
    checks: {
      type: 'array',
      items: {
        type: 'object',
        properties: { name: { type: 'string' }, result: { type: 'string' }, passed: { type: 'boolean' } },
        required: ['name', 'result', 'passed'],
      },
    },
    sheets: { type: 'array', items: { type: 'string' }, description: 'Absolute paths of the contact sheets the orchestrator should look at before deploying, most telling first (at most 6)' },
    notChecked: { type: 'array', items: { type: 'string' } },
  },
  required: ['ship', 'verdict', 'claims', 'regressions', 'checks', 'sheets'],
}

const prompt = [
  'You are the independent release gate on the browser game "Shredder". Your job is to try to REFUTE the statement "the candidate is safe to ship". If you are unsure about something a player would notice, the answer is ship = false with the evidence.',
  'First read ' + T + '/COMMON.md and ' + T + '/brief_verify.md completely and follow them (you do not edit product code and do not commit). Your parameters: PORT = 5176, stage name = gate-2 (scratch directory ' + S + '/wf/gate-2). There is no track branch for you: in your worktree run `git checkout --detach rc/2` (local branch rc/2 = commit 4a04f67) and serve that. "Before" is the trunk, which is what is live: `git rev-parse trunk` = f559519; serve it from a second detached checkout on port 5276 as COMMON.md describes, and remove it when you finish. The pre-overhaul baseline on 5173 is not your reference.',
  'The candidate adds three commits to the trunk (`git log trunk..rc/2`, `git diff trunk rc/2`):\n- dda71cb (render): FrameGovernor.reset() keeps the descent\'s starting point, so a resize or tab return during the frame-cap trial no longer pins a capped device at lowered quality (finding G3).\n- b12c31f (render): ambient occlusion fades out near the camera, where its sampling disk is cut short: no halo round the picking hand in first person in the full tier (finding V2; plus A1 and Q3).\n- e3e9da1 (fretting hand, 7 files, about 800 lines): fingerings are worked out against the body at rest instead of the frame they are asked for in (finding B1: chords worked out while walking, running or jumping stayed wrong for the guitar); the choice of passing detours in chord changes (M1: fingers flicking 30-48 mm out); idle fingers (M2: idle middle finger 30-50 mm above the strings on D5, E5 High, G5 High); small findings (unread fields, barre sign, general fingering rule and its fallbacks).\nThe findings in full, with the reviewers\' reproduction steps: ' + S + '/wf/fret-1-review/RESULT.txt and ' + S + '/wf/render-review/RESULT.txt. The authors\' notes: ' + S + '/wf/fret-3/NOTES.md and ' + S + '/wf/render-4/NOTES.md. Treat every claim in the notes as unverified.',
  'What to establish, with your own runs (reuse the reviewers\' tools, they are parameterised by port or easy to adapt; copy them into your scratch directory instead of editing them in place):\n1. Each claimed fix holds. B1: the reviewer\'s real-game scenario ' + S + '/wf/fret-1-review/s2/runH.cjs (walk, change guitar, play F; rock jumps) and the simulated sweeps runG2.cjs on the pairs that failed on the trunk. M1: runC.cjs + sumC.cjs (rv4_page.js) in third and first person: share of moving fingers rising more than 30 mm, the worst cases. M2: the idle finger heights on D5, E5 (High), G5 (High). G3: the reviewer\'s reset sweep (' + S + '/wf/render-review/gov2/) against the candidate\'s FrameGovernor.ts and one run in the real loop. V2: the first-person hand crops in the full tier, candidate against trunk.\n2. Nothing regressed in the fretting hand. e3e9da1 changes what every fingering is worked out against, so every pose can differ. Run the full measurement ' + S + '/wf/fret-1-review/run_measure.cjs + summary.cjs for alex and maya (all guitars, both banks, third and first person) on the candidate and compare with the trunk results in ' + S + '/rc1/m_alex.json and m_maya.json: pads on the right string and fret, hand at its placement, arm reach, fallbacks to the idle hand or the root, vertices inside the guitar, finger against finger. Any chord that was fingered on the trunk and is not now, or sits visibly worse, is a regression. Add devon or chloe on two guitars and the bass as a spot check. Look at a ten-chord sheet per view yourself (alex + strat, maya + ibanez): does every chord still look like its diagram? Chord changes during play: no fingering search on a hit frame (' + S + '/wf/fret-2/frames.cjs), per-frame cost of the hand not higher than on the trunk.\n3. Nothing regressed in the picture. Three venues × four cameras, candidate against trunk from identical cameras (' + S + '/wf/render-review/views.cjs + stats.py): outside the intended ambient-occlusion change near the camera the pictures should match to noise; say where contact shadows changed (lead\'s shoes, drum riser, mic stand) and whether any view lost grounding. All three quality tiers once.\n4. The game still works: `npx tsc --noEmit`, `npm run build`, the logic test ' + S + '/rc1/logic_test.cjs (it targets port 5175: copy and point it at yours; 83 checks passed on the trunk), then the production build end to end with ' + S + '/rc1/prodcheck.cjs (serve dist with `npx vite preview` or any static server; usage `node prodcheck.cjs URL outDir`): boot, enter stage, chords in four cameras, club and festival, zero console errors.\n5. Anything else in the diff that could bite a player: read the whole diff once with that eye (first person uses PovViewmodel.ts, which the candidate touches; the bassist shares the hold code).',
  'Budget your time: about forty minutes. Every browser run goes through the semaphore, two other agents share this machine. Order the work so that the regression measurement (point 2) and the game-works checks (point 4) are certainly done; if time runs short, say what you did not check instead of guessing.',
  'Your final answer is the structured verdict. In `sheets` give the few contact sheets that show the result best; the orchestrator looks at them before deploying.',
].join('\n\n')

phase('Gate')
const v = await agent(prompt, { label: 'gate:rc2', phase: 'Gate', schema: VERDICT, isolation: 'worktree' })
log(v ? 'Gate: ship=' + v.ship + ', ' + v.regressions.length + ' regressions' : 'Gate delivered nothing')
return v
