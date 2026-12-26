export const meta = {
  name: 'shredder-release-gate-5',
  description: 'Independent release gate: is the candidate rc/5 (loading: staged reveal, background preparation, fewer programs, picture thumbnails) safe to ship over what is live?',
  phases: [{ title: 'Gate', detail: 'two independent agents: loading as a player meets it, and regressions everywhere else' }],
}

const S = '/tmp/claude-0/s/767637191183/scratchpad'
const T = S + '/tools'

const VERDICT = {
  type: 'object',
  properties: {
    ship: { type: 'boolean', description: 'true only if nothing in your scope is broken or clearly worse than on the trunk; a disclosed trade-off is not a defect, a broken, stuck or ugly state is' },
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
  'You are an independent release gate on the browser game "Shredder". Your job is to try to REFUTE the statement "the candidate is safe to ship". If something a player would meet is broken or stuck, the answer is ship = false with the evidence.',
  'First read ' + T + '/COMMON.md and ' + T + '/brief_verify.md completely and follow them (you do not edit product code and do not commit). Your parameters: PORT = ' + port + ', stage name = ' + stage + ' (scratch directory ' + S + '/wf/' + stage + '). There is no track branch for you: in your worktree run `git checkout --detach rc/5` (local branch rc/5 = commit bcb6266) and build or serve that. "Before" is the trunk, which is what is live: `git rev-parse trunk` = 9e1096f; when you need it, use a second detached checkout as COMMON.md describes and remove it when you finish.',
  'The candidate (`git log trunk..rc/5`, `git diff trunk rc/5`; 30 files) changes how the game loads; the brief it implements is ' + T + '/brief_load.md. In short: the launch screen is revealed as soon as a first scene (selected guitar, lead, band, stage dressing, one environment map) is warm; everything else (crowd, the other guitars, venues, characters) is prepared behind the launch screen by a serial queue (StagePreparation) in likely-pick order; a pick jumps the queue and shows a busy state; Enter is gated with "Setting the stage..." until the crowd is ready; a pick that cannot be loaded is reported in a notice and the selection falls back; after every warm batch the renderer waits for a GPU fence; materials that differed only by accident share programs (MaterialClasses: neutral 1x1 textures, instance colours); the seven live guitar thumbnails became WebP pictures (public/thumbs, made through a dev-only route /?thumbs); environment maps are 512x256; teeth and tongues that were never shown are removed from the characters; a `?boot=1` readout exists. Disclosed trade-offs, do not report them as defects unless worse than described: the thumbnails no longer spin; Enter clicked at the reveal waits about 3 s; a first pick of something not prepared yet shows a busy state (tens of seconds on this software-GL machine); an item whose preparation has started cannot be aborted. The author\'s, reviewer\'s and fix stage\'s notes and tools: ' + S + '/wf/load-1/, ' + S + '/wf/load-review/, ' + S + '/wf/load-3/ (NOTES.md in each). Treat every claim as unverified.',
  'Every browser run goes through the semaphore; other agents share this machine, and the semaphore starves a second waiter, so run your browser jobs as ONE serial chain with a pause of a few seconds between jobs, and stop every chain and server you started before you finish. Budget: about fifty minutes. If time runs short, say what you did not check instead of guessing.',
].join('\n\n')

const PLAYER = COMMONS(5178, 'gate-5a') + '\n\n' + [
  'YOUR SCOPE: loading and selection as a player meets them, on PRODUCTION builds (`npm run build`, served statically) of candidate and trunk, through the real page with real clicks and keys.',
  '1. A first visit from a fresh browser profile: what is on screen at each moment from navigation to a playable stage (take a picture every second on both builds): nothing blank after first paint, no flash of unstyled or half-built content, the spinner, the reveal, the dock with its picture thumbnails (are they sharp at device pixel ratio 1 and 2, do they match the guitars they stand for, is the selected card marked), the "Setting the stage..." pill, Enter. Then a second visit from the warm cache.',
  '2. Try to break the staging. Click Enter the instant it appears, double-click it, press it with the keyboard. Pick each guitar, each character (with headwear and shades), each venue quickly, one after another, and in the middle of another load; pick A then B then A; pick during the Enter wait; pick on the stage through the HUD and with the scroll wheel while a load is busy; switch camera modes and play chords while something loads. After every scenario: does the stage show exactly what the launch screen and HUD say (guitar model, sound preset label, venue, character), is any control stuck in the busy state, is any notice left on screen, are there console or page errors? A stage that disagrees with the selection, a stuck busy state or a dead Enter button is a blocker.',
  '3. Failing network: abort or fail the request of one guitar, one venue map, one character and the crowd (route interception), once and three times in a row; go offline after the reveal; a 404 for a thumbnail. Is the player told, does the selection fall back to something that is on screen, can they retry, can they still enter and play? Slow network through CDP (10 Mbit/s and 1.5 Mbit/s): the order things appear in, and that the scripts are not starved.',
  '4. The tab hidden during boot and shown again; hidden during a background load; a window resize during boot; a narrow window (480 px). The boot readout `?boot=1`: does it show and does it leave the game usable.',
  '5. Looks: launch screen in both preview modes and the dock, candidate against trunk side by side; characters close up with the mouth region (teeth and tongues were removed: is any mouth open, any hole visible in any animation of lead, band or crowd?); chrome and glossy surfaces under the smaller environment maps (mic stand, guitar hardware, drum shells, lacquer) in close-ups on both builds.',
].join('\n') + '\n\nYour final answer is the structured verdict.'

const REST = COMMONS(5179, 'gate-5b') + '\n\n' + [
  'YOUR SCOPE: that nothing else regressed, and that the numbers the release will be announced with are true.',
  '1. The stage picture: three venues × four cameras (third person, first person, Front, Arena) at the three quality tiers, candidate against trunk from identical cameras with the light palette pinned, after everything is prepared: differences must be within run-to-run noise except where a material class was unified (look at close-ups of every class the diff touches in MaterialClasses and its callers: people, crowd, instanced batches, floors and walls with emptied texture slots). First person through the lead\'s own eyes (new since the loading work was written: the candidate merges it): both hands, guitar, strap, own shadow as on the trunk; switching to first person the first time compiles nothing.',
  '2. Re-measure the announced numbers on production builds with alternated runs (at least three pairs each): time to the reveal with and without the spinner, time to a painted stage for an immediate Enter, programs at the reveal and at stage entry, bytes on the wire before the reveal and no file requested twice, the longest task before the reveal and between reveal and stage, GL compile and link calls after stage entry (wrap the calls; must be 0 in a tour of four cameras, three tiers, a guitar change and a venue change of prepared items). Say plainly which of the author\'s figures you confirm and which you do not.',
  '3. Frame cost in play against the trunk, builds alternated in one browser: third and first person, standing and walking, minimal and full tier; draw calls and triangles. Memory: three rounds of all guitars, characters and venues on the launch screen and on the stage: renderer.info and GL object counts flat, JS heap not growing; twenty camera switches.',
  '4. The game works: `npx tsc --noEmit`, `npm run build`, the logic test (the loading work changed when things exist: the author adapted it with three added waits, ' + S + '/wf/load-3/ or load-review/ has the adapted copy; diff it against ' + S + '/rc1/logic_test.cjs and say whether any check was weakened; 83 checks), the production build end to end with ' + S + '/rc1/prodcheck.cjs (`node prodcheck.cjs URL outDir`; if it needs a wait added for the gated Enter, say exactly what you changed and leave the adapted copy in your scratch directory for the orchestrator, who runs it against the live site after deploying). Rhythm mode: start a song right after entering; audio plays; chords and strums sound.',
  '5. Read the whole diff once for anything that could bite a player or the next developer: races in StagePreparation and the loader (late arrival for a selection that is no longer current, dispose during a load, retry accounting), dev-only code not behind import.meta.env.DEV (the /?thumbs route, boot marks), assets added to the repository (size, licence notes in CREDITS.md), files the build ships that nothing references, index.html changes, leftovers of the removed thumbnail scenes.',
].join('\n') + '\n\nYour final answer is the structured verdict.'

phase('Gate')
const [a, b] = await parallel([
  () => agent(PLAYER, { label: 'gate:loading-as-player', phase: 'Gate', schema: VERDICT, isolation: 'worktree' }),
  () => agent(REST, { label: 'gate:regressions', phase: 'Gate', schema: VERDICT, isolation: 'worktree' }),
])
log('Gate 5: player ' + (a ? 'ship=' + a.ship + ' (' + a.defects.length + ' defects)' : 'no report') + '; regressions ' + (b ? 'ship=' + b.ship + ' (' + b.defects.length + ' defects)' : 'no report'))
return { player: a, regressions: b }
