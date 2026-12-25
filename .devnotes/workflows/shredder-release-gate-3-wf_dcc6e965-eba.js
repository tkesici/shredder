export const meta = {
  name: 'shredder-release-gate-3',
  description: 'Independent release gate: is the candidate rc/3 (deck pools, follow spot, festival tower, band culling) better than what is live, with nothing made worse?',
  phases: [{ title: 'Gate', detail: 'compare the candidate with the live trunk and try to refute "safe to ship"' }],
}

const S = '/tmp/claude-0/s/767637191183/scratchpad'
const T = S + '/tools'

const VERDICT = {
  type: 'object',
  properties: {
    ship: { type: 'boolean', description: 'true only if nothing a player notices is worse than on the trunk and the claimed improvements hold' },
    verdict: { type: 'string', description: 'One paragraph, plain' },
    claims: {
      type: 'array',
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
    sheets: { type: 'array', items: { type: 'string' }, description: 'Absolute paths of the contact sheets the orchestrator should look at before deploying, most telling first (at most 5)' },
    notChecked: { type: 'array', items: { type: 'string' } },
  },
  required: ['ship', 'verdict', 'claims', 'regressions', 'checks', 'sheets'],
}

const prompt = [
  'You are the independent release gate on the browser game "Shredder". Your job is to try to REFUTE the statement "the candidate is safe to ship". If you are unsure about something a player would notice, the answer is ship = false with the evidence.',
  'First read ' + T + '/COMMON.md and ' + T + '/brief_verify.md completely and follow them (you do not edit product code and do not commit). Your parameters: PORT = 5177, stage name = gate-3 (scratch directory ' + S + '/wf/gate-3). There is no track branch for you: in your worktree run `git checkout --detach rc/3` (local branch rc/3 = commit fa1ec34) and serve that. "Before" is the trunk, which is what is live: `git rev-parse trunk` = 4a04f67; serve it from a second detached checkout on port 5277 as COMMON.md describes, and remove it when you finish. The pre-overhaul baseline on 5173 is only a second reference for "how it was before the overhaul".',
  'The candidate adds two commits of the render track to the trunk (`git log trunk..rc/3`, `git diff trunk rc/3`; four files: StageLighting.ts, ArenaBuilder.ts, DrumKitBuilder.ts, StageScene.ts):\n- 84974c9: P1, the deck gets its coloured pools back seen from the stage side (a neutral-albedo diffuse term per moving head in the floor material, FLOOR_POOL_ALBEDO_GAIN); V1, the follow spot\'s flare is smaller so it reads as a lamp instead of a white disc, and at the festival a scaffold tower stands under it.\n- 837ce1b: W1, the drummer and the bassist get a fixed bounding sphere round their marks and are frustum-culled (StageScene.boundBandMember), also out of the lead\'s shadow map; the two work-light tripods are merged into one mesh per material (mergeStaticMeshesByMaterial now unpacks normalised-integer attributes); Q1.\nThe author\'s notes and pictures: ' + S + '/wf/render-4/NOTES.md and ' + S + '/wf/render-4/out/. The reviewer\'s findings these answer: ' + S + '/wf/render-review/RESULT.txt (P1, V1, W1). Tools you can copy and adapt: ' + S + '/wf/render-review/ (views.cjs, stats.py, rv.cjs, perf4.cjs, memory.cjs, s2_lib.cjs), ' + S + '/wf/gate-2/t/ (the previous gate\'s patched copies; its notes are in ' + S + '/wf/gate-2/NOTES.md, including a remark on how to pace jobs through the semaphore). Treat every claim in the notes as unverified.',
  'What to establish, with your own runs:\n1. The claims hold and look right to the eye. Three venues × the two play views (third person, first person), candidate against trunk from identical cameras: are the pools on the deck back, do they look like light on wood (grain and wear still visible, nothing blown out, no hard edge or banding), does the follow spot read as a lamp, does the festival tower look like part of the set from the stage and from the Front and Arena cameras (no floating parts, not standing in the crowd, no z-fighting, far crowd intact)? Front and Arena must not have changed apart from intended effects.\n2. Culling never shows. This is the risky part: a skinned mesh culled by a fixed sphere pops when its real extent leaves the sphere or when the sphere test is wrong. Look for a missing or popping bassist or drummer (and their instruments, shadows and reflections) with the camera turned through the whole yaw and pitch range in third and first person, standing at several places on the deck including right next to each band member and at the deck edges, while walking and during the rock jump, in the Front and Arena cameras, on the launch screen previews, in all three venues, and in all three quality tiers. Check their shadows too: a band member outside the picture or outside the follow cone must still cast the shadow a player can see (stage shadow map), and the lead\'s shadow map must still receive them when the follow spot does reach them. Do the arms of the drummer at full swing and the bassist\'s headstock stay inside the sphere (measure the skinned extent against the sphere over a few seconds of animation)? Character switch and venue switch: are the bounds still right afterwards?\n3. The merged tripods look exactly as before from near and far, cast the same shadow, and are disposed with the venue (memory over venue switches flat, no error on teardown).\n4. Nothing got slower: frame cost per tier against the trunk in third and first person standing and walking (alternate the builds in one browser), draw calls, programs (must be equal), boot time (three alternated boots each), no shader compile in a frame of play.\n5. The game still works: `npx tsc --noEmit`, `npm run build`, the logic test ' + S + '/rc1/logic_test.cjs (it targets port 5175: copy and point it at yours; 83 checks passed on the trunk), the production build end to end with ' + S + '/rc1/prodcheck.cjs (`node prodcheck.cjs URL outDir` against `npx vite preview`): zero console errors. Rhythm mode once: is the note highway still readable over the brighter deck?\n6. Read the whole diff once for anything else that could bite a player.',
  'Budget your time: about forty-five minutes. Every browser run goes through the semaphore and two other agents share this machine. Do points 2 and 5 for certain; if time runs short, say what you did not check instead of guessing.',
  'Your final answer is the structured verdict. In `sheets` give the few contact sheets that show the result best (candidate beside trunk); the orchestrator looks at them before deploying.',
].join('\n\n')

phase('Gate')
const v = await agent(prompt, { label: 'gate:rc3', phase: 'Gate', schema: VERDICT, isolation: 'worktree' })
log(v ? 'Gate: ship=' + v.ship + ', ' + v.regressions.length + ' regressions' : 'Gate delivered nothing')
return v
