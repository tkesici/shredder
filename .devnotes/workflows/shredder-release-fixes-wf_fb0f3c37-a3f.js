export const meta = {
  name: 'shredder-release-fixes',
  description: 'Fix the defects the paused reviews confirmed in the fretting hand and in the render pipeline, so the current state can go live',
  phases: [
    { title: 'Release fixes', detail: 'one engineer per track, side by side: fretting hand and first person; picture brightness, grade, shadows' },
  ],
}

const S = '/tmp/claude-0/s/767637191183/scratchpad'
const T = S + '/tools'

const REPORT = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: 'What was changed and why it fixes each defect, in plain prose' },
    commit: { type: 'string', description: 'Final commit id published on the track branch' },
    filesChanged: { type: 'array', items: { type: 'string' } },
    fixes: {
      type: 'array',
      description: 'One entry per numbered item of the brief',
      items: {
        type: 'object',
        properties: {
          item: { type: 'string', description: 'The brief item, e.g. "1 first-person frame cost"' },
          status: { type: 'string', enum: ['fixed', 'partly fixed', 'not fixed', 'not a defect'] },
          cause: { type: 'string' },
          before: { type: 'string', description: 'Measured before, with the tool used' },
          after: { type: 'string', description: 'Measured after, with the same tool' },
        },
        required: ['item', 'status', 'before', 'after'],
      },
    },
    checks: {
      type: 'array',
      description: 'Every acceptance check of the brief with its measured result',
      items: {
        type: 'object',
        properties: { name: { type: 'string' }, result: { type: 'string' }, passed: { type: 'boolean' } },
        required: ['name', 'result', 'passed'],
      },
    },
    evidence: { type: 'array', items: { type: 'string' }, description: 'Absolute paths of contact sheets and logs you looked at' },
    knownIssues: { type: 'array', items: { type: 'string' }, description: 'What a player could still notice, most visible first' },
    safeToShip: { type: 'string', description: 'Your honest judgement: is the track better than the production baseline in every respect a player notices? If not, where not.' },
    notesForNextStage: { type: 'string' },
  },
  required: ['summary', 'commit', 'fixes', 'checks', 'knownIssues', 'safeToShip'],
}

function prompt(role, track, stage, port, brief) {
  return [
    'You are ' + role + ' on the browser game "Shredder".',
    'First read ' + T + '/COMMON.md completely and follow it. Then read your brief, ' + T + '/' + brief + ', completely and carry it out.',
    'Your parameters: TRACK = ' + track + ' (branch wf/' + track + '), PORT = ' + port + ', stage name = ' + stage + ' (scratch directory ' + S + '/wf/' + stage + ').',
    'The result goes live to real players as soon as it is verified, so work in the order of the brief, publish each fix to the track branch as soon as it is proven, and keep NOTES.md current as COMMON.md says: if you are cut off, a successor must be able to carry on from your last published fix without redoing your measurements.',
    'Your final answer is the structured report.',
  ].join('\n\n')
}

phase('Release fixes')
const [fret, look] = await parallel([
  () =>
    agent(prompt('an engineer', 'fret', 'fret-2', 5183, 'brief_rc_fret.md'), {
      label: 'fix:fretting-hand',
      phase: 'Release fixes',
      schema: REPORT,
      isolation: 'worktree',
    }),
  () =>
    agent(prompt('a rendering engineer', 'look', 'render-3', 5194, 'brief_rc_look.md'), {
      label: 'fix:render',
      phase: 'Release fixes',
      schema: REPORT,
      isolation: 'worktree',
    }),
])
log('Fretting hand: ' + (fret ? fret.commit + ' — ' + fret.fixes.filter((f) => f.status === 'fixed').length + '/' + fret.fixes.length + ' fixed' : 'no report'))
log('Render: ' + (look ? look.commit + ' — ' + look.fixes.filter((f) => f.status === 'fixed').length + '/' + look.fixes.length + ' fixed' : 'no report'))

return { fret, look }