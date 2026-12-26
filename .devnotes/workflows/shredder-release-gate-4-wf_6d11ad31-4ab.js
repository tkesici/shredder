export const meta = {
  name: 'shredder-release-gate-4',
  description: 'Independent release gate: is the candidate rc/4 (first person through the lead guitarist own eyes, picking hand, thigh fix) safe to ship over what is live?',
  phases: [{ title: 'Gate', detail: 'two independent agents: first person as a player meets it, and regressions everywhere else' }],
}

const S = '/tmp/claude-0/s/767637191183/scratchpad'
const T = S + '/tools'

const VERDICT = {
  type: 'object',
  properties: {
    ship: { type: 'boolean', description: 'true only if nothing in your scope is broken or clearly worse than on the trunk; a deliberate change of feel is not a defect, a broken or ugly picture is' },
    verdict: { type: 'string', description: 'One paragraph, plain' },
    defects: {
      type: 'array',
      description: 'Anything broken or worse than on the trunk, with numbers, exact steps and picture paths; empty if none',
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
    sheets: { type: 'array', items: { type: 'string' }, description: 'Absolute paths of the contact sheets the orchestrator should look at before deploying, most telling first (at most 5)' },
    notChecked: { type: 'array', items: { type: 'string' } },
  },
  required: ['ship', 'verdict', 'defects', 'checks', 'sheets'],
}

const COMMONS = (port, stage) => [
  'You are an independent release gate on the browser game "Shredder". Your job is to try to REFUTE the statement "the candidate is safe to ship". If something a player would meet is broken, the answer is ship = false with the evidence.',
  'First read ' + T + '/COMMON.md and ' + T + '/brief_verify.md completely and follow them (you do not edit product code and do not commit). Your parameters: PORT = ' + port + ', stage name = ' + stage + ' (scratch directory ' + S + '/wf/' + stage + '). There is no track branch for you: in your worktree run `git checkout --detach rc/4` (local branch rc/4 = commit 9e1096f) and serve that. "Before" is the trunk, which is what is live: `git rev-parse trunk` = fa1ec34; when you need it, serve it from a second detached checkout on PORT+100 as COMMON.md describes, and remove it when you finish.',
  'The candidate (`git log trunk..rc/4`, `git diff trunk rc/4`; nine files) replaces the first-person view. On the trunk first person is a separate flat arms-and-guitar view model fixed to the camera (PovViewmodel.ts, now deleted). On the candidate the camera sits at the eyes of the lead guitarist\'s real body: the strapped guitar is held up a little, the gaze rests 40-54 degrees down on the guitar with both hands in view (vertical FOV 76, near plane 0.02 m), the fretting hand is the third-person one, a new picking hand (PickStroke.ts) crosses the strings that sound and plucks single strings, headwear is tipped out of view, the freeplay hint line is hidden in first person, and the thigh no longer enters the guitar while walking (GitHub issue #4). That the view now opens looking down at the guitar instead of level at the arena is the intended design (the owner asked for a first-person view that really looks like playing); do not report that as a defect. The author\'s and the reviewer\'s notes, tools and pictures: ' + S + '/wf/fret-3/, ' + S + '/wf/fret-3-review/, ' + S + '/wf/fret-5/ (NOTES.md in each; the fix stage\'s report lists what it left open: bass framing, sight angle 22-27 degrees on five pairs, wrist flexion, 12 bass chords on the root finger). Treat every claim as unverified. Known and accepted, do not report again unless worse than described: those open items, and finger-against-finger overlap of a few millimetres in some chords.',
  'Every browser run goes through the semaphore; another gate agent shares this machine, and the semaphore starves a second waiter, so run your browser jobs as one serial chain with a short pause between jobs. The game runs at a few frames per second here with dt clamped: after a camera change wait for the 0.3 s stance blend in game time (step frames), not wall time. Budget: about forty-five minutes. If time runs short, say what you did not check instead of guessing.',
].join('\n\n')

const FIRST = COMMONS(5178, 'gate-4a') + '\n\n' + [
  'YOUR SCOPE: first person as a player meets it, through the real page with real input (keyboard, mouse movement under pointer lock or its test hook, the HUD buttons), not only through direct calls.',
  '1. Enter the stage with the default character and guitar, switch to first person with the V key and with the HUD camera button. Play each of the ten open chords and three power chords with the real keys, strum with Space, pluck strings 1-6 with the digit keys. For each: is the fretting hand on the neck with fingers on strings, does the pick visibly cross or touch the strings, is anything cut by the near plane, is any body part, hair, headwear or strap in front of the eyes, does any mesh have holes seen from the eyes (inside of the head, neck stump, sleeve ends)? Look at the pictures yourself.',
  '2. Mouse look over the whole range (straight down, the resting gaze, level, up, left and right as far as it goes): does anything of the own body appear that should not (inside of the torso, the head from inside), are the limits sensible, does the picture ever flip or jump? Walking (WASD), sprinting, the rock jump (Enter) and turning while playing in first person. Switching camera modes in every order, mid-strum and mid-walk: any frame with the guitar or arms in a wrong place after the switch (look at the first frames after each switch and after the blend)?',
  '3. All four characters × the seven guitars at the resting gaze with one open chord and one strum each (28 pictures on sheets): both hands in view on the six-string guitars, hands on the instrument, no clipping. Headwear variants and the shades toggle once each. Three venues and the three quality tiers once each: lighting on the arms and guitar plausible, own shadow sensible, no shadow acne or halo on the near surfaces, no haze or bloom washing out the hands.',
  '4. Rhythm mode in first person: start a song, is the note highway and the HUD readable and not covered by the guitar or hands; does the fretting hand follow the song\'s chords. Guitar change by scroll or HUD while in first person; a change in the middle of a chord change. Hidden tab and return. Window resize, and a narrow window (480 px wide).',
  '5. Frame cost of first person against the trunk\'s first person, same venue and tier, standing and walking, builds alternated in one browser; draw calls; programs; any shader compile on the first switch to first person after boot (it must have been warmed up: wrap linkProgram/compileShader and count during the switch); the cost of the first frame after the switch.',
].join('\n') + '\n\nYour final answer is the structured verdict.'

const REST = COMMONS(5179, 'gate-4b') + '\n\n' + [
  'YOUR SCOPE: everything except the look of first person: that nothing else regressed.',
  '1. Third person, Front and Arena cameras and the launch screen (both preview modes, all characters and guitars once) against the trunk from identical cameras with the light palette pinned: the candidate changes the hold code, the picking arm, the pick\'s rest position and the thigh test for every view, so compare the lead closely (fretting hand on ten open chords, picking hand at rest and mid-strum, guitar position standing, walking and running, strap). Any difference must be an intended one; say which you see. The bassist shares the hold code: compare him too.',
  '2. Re-measure with the fix stage\'s tools (copy them; ' + S + '/wf/fret-5/ and the patched reviewer tools in ' + S + '/wf/gate-2/t/): fretting pads on strings and frets in third person for two characters on three guitars and the bass, chords shown as the idle hand or the root finger against the trunk; pick meets the sounding strings in third person; thigh against guitar walking and running for the four characters on three guitars (issue #4: must be 0 or better than the trunk everywhere, and the guitar must not hang visibly further from the body than on the trunk: measure the gap between guitar back and torso and compare).',
  '3. The game works: `npx tsc --noEmit`, `npm run build`, the logic test ' + S + '/rc1/logic_test.cjs (it targets port 5175: copy and point it at yours; 83 checks passed on the trunk; if a check fails only because it relied on the old view model, say exactly which and why), the production build end to end with ' + S + '/rc1/prodcheck.cjs (`node prodcheck.cjs URL outDir` against `npx vite preview`): zero console errors. Audio still triggers per strum and pluck with the right notes (the hit now carries the plucked string index: check GameController and the audio path for a changed call signature that a caller missed).',
  '4. Memory and leaks: twenty camera switches, three rounds of all guitars and characters, three venue switches: renderer.info geometries, textures, programs flat; dispose without error. Per-frame cost of GuitaristCharacter.update and of a whole frame in third person against the trunk, builds alternated. Boot time, two alternated pairs.',
  '5. Read the whole diff once for anything that could bite a player or the next developer: leftovers of the removed view model, dev hooks not behind import.meta.env.DEV, edits in files of the render track (StageScene.ts camera constants, GameHud.ts), dead code, magic numbers without a name on a player-visible quantity.',
].join('\n') + '\n\nYour final answer is the structured verdict.'

phase('Gate')
const [a, b] = await parallel([
  () => agent(FIRST, { label: 'gate:first-person', phase: 'Gate', schema: VERDICT, isolation: 'worktree' }),
  () => agent(REST, { label: 'gate:regressions', phase: 'Gate', schema: VERDICT, isolation: 'worktree' }),
])
log('Gate 4: first person ' + (a ? 'ship=' + a.ship + ' (' + a.defects.length + ' defects)' : 'no report') + '; regressions ' + (b ? 'ship=' + b.ship + ' (' + b.defects.length + ' defects)' : 'no report'))
return { firstPerson: a, regressions: b }
