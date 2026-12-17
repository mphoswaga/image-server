// Teacher-only observed coding evidence, separate from quiz marks and duel wins.
const { mission, evidence, learningEvidence } = require('./codequest-coding');
function elapsed(s, now) {
  const t = s.pausedAt ?? now,
    seconds = s.roundSeconds || s.seconds;
  return Math.round(Math.max(0, Math.min(seconds, (seconds * 1000 - (s.deadline - t)) / 1000)));
}
function record(s, p, now, completed) {
  const m = mission(s),
    program = structuredClone(p.program),
    result = completed ? p.result : require('./codequest-challenges').run(s, m, program, true);
  return {
    round: s.round,
    mission: structuredClone(m),
    program,
    result,
    completed,
    ready: !!p.ready,
    elapsed: p.readyElapsed ?? elapsed(s, now),
    challenge: structuredClone(s.challenge || null),
    sections: structuredClone(p.sections || null),
    predictions: structuredClone(p.predictions || []),
    tests: p.testCount || 0,
    attempts: structuredClone(p.attempts || []),
  };
}
function capture(s, now, completed = false) {
  if (!s.round) return;
  s.learningRounds = s.learningRounds || [];
  if (s.learningRounds.some((r) => r.round === s.round)) return;
  const active = new Set(s.pairs.flatMap((p) => [p.a, p.b]));
  s.learningRounds.push({
    round: s.round,
    learners: Object.values(s.players)
      .filter((p) => !p.bot && active.has(p.id))
      .map((p) => ({ id: p.id, name: p.name, ...record(s, p, now, completed) })),
  });
}
function objectiveEvidence({ strands, predictions }) {
  const observed = Object.fromEntries(strands.map((s) => [s.id, s.rounds]));
  const rows = [
    [
      '3CT.01',
      'Follow, understand, edit and correct linear algorithms',
      observed.sequence,
      'Successful sequences and debugging attempts are available for review.',
    ],
    [
      '3CT.02',
      'Understand that efficient algorithms are concise',
      observed.efficiency,
      'Completed the supplied voyage using fewer authored blocks.',
    ],
    [
      '3CT.03',
      'Identify repeated steps within everyday tasks',
      [],
      'Repeat use in a maze is supporting evidence only. Ask for an everyday-task example.',
    ],
    [
      '3CT.04',
      'Know that logical thinking is used in creating algorithms',
      observed.sequence,
      'Successful route planning supports review. Ask the learner to explain a decision.',
    ],
    [
      '3CT.05',
      'Predict the outcome of a change to an algorithm',
      observed.trace,
      'Predictions were recorded before testing or the hidden-treasure reveal. Review the saved code and prediction. A correct prediction alone does not establish prediction of a specific edit.',
    ],
    [
      '3CT.06',
      'Divide tasks into smaller sections',
      observed.parts,
      'Successfully marked reach, collect and return sections where required.',
    ],
    ['3CT.07', 'Identify inputs to algorithms', [], 'Not directly checked by these duel variations.'],
    [
      '3CT.08',
      'Develop linear algorithms producing output based on input',
      [],
      'The duel does not yet explicitly assess input-to-output understanding.',
    ],
    [
      '3P.01',
      'Edit programs for clarity and conciseness',
      observed.efficiency,
      'Produced a shorter successful version of supplied code. Review how the commands changed.',
    ],
  ];
  return rows.map(([code, title, rounds, note]) => ({
    code,
    title,
    rounds: [...new Set(rounds)],
    status: rounds.length ? 'Supporting evidence recorded' : 'Needs direct check',
    note,
    ...(code === '3CT.05' ? { predictions } : {}),
  }));
}
function build(s, now = Date.now()) {
  const rounds = s.learningRounds || [],
    learners = Object.values(s.players)
      .filter((p) => !p.bot)
      .map((p) => {
        const voyages = rounds
            .flatMap((r) => r.learners.filter((x) => x.id === p.id))
            .map((r) => ({ ...r, evidence: evidence(r) })),
          completed = voyages.filter((r) => r.completed),
          solved = completed.filter((r) => r.result.success).length,
          needs = [];
        if (completed.some((r) => r.challenge?.hiddenTreasure && !r.result.success))
          needs.push('Trace each supplied instruction to locate the hidden treasure.');
        if (completed.some((r) => r.result.reason.startsWith('Simplify')))
          needs.push('Shorten the working program to fit the block allowance.');
        if (completed.some((r) => r.evidence.blocked))
          needs.push('Plan moves and turns around obstacles. Check the pirate’s direction.');
        if (completed.some((r) => r.evidence.miss))
          needs.push('Place Collect after reaching the treasure square.');
        if (
          completed.some(
            (r) =>
              !r.challenge?.hiddenTreasure &&
              !r.result.success &&
              r.result.carrying &&
              r.mission.requireReturn &&
              !r.result.reason.startsWith('Simplify'),
          )
        )
          needs.push('Plan the return journey to the ship.');
        if (
          completed.some(
            (r) =>
              !r.challenge?.hiddenTreasure &&
              !r.result.success &&
              !r.evidence.blocked &&
              !r.evidence.miss &&
              !r.result.carrying,
          )
        )
          needs.push('Complete the sequence to reach and collect the treasure.');
        if (
          completed.some(
            (r) =>
              !r.challenge?.hiddenTreasure && r.mission.blocks.includes('repeat') && !r.evidence.repeated,
          )
        )
          needs.push(
            completed.some(
              (r) => !r.challenge?.hiddenTreasure && r.mission.repeatRequired && !r.evidence.repeated,
            )
              ? 'Use Repeat to fit a successful route within the island’s block allowance.'
              : 'Try Repeat for repeated moves. It is optional on these islands.',
          );
        const learning = learningEvidence(voyages);
        const observed = Object.fromEntries(learning.strands.map((s) => [s.id, s.rounds]));
        const debugged = observed.debug.length;
        return {
          id: p.id,
          name: p.name,
          joined: !!p.joined,
          participated: voyages.length,
          completed: completed.length,
          solved,
          tests: voyages.reduce((n, r) => n + r.tests, 0),
          debugged,
          strands: learning.strands,
          objectives: s.grade2 ? [] : objectiveEvidence(learning),
          needs,
          strengths: [
            ...(solved
              ? ['Completed ' + solved + ' treasure mission' + (solved === 1 ? '' : 's') + '.']
              : []),
            ...(completed.some((r) => observed.sequence.includes(r.round) && r.evidence.turns)
              ? ['Used turns in a successful sequence.']
              : []),
            ...(observed.repeat.length ? ['Used Repeat in a successful program.'] : []),
            ...(debugged ? ['Improved a tested program to a successful route.'] : []),
          ],
          voyages,
        };
      });
  return {
    session: s.id,
    className: s.rosterName || '',
    rosterId: s.rosterId,
    createdAt: s.createdAt,
    phase: s.phase,
    preview: !!s.preview,
    rounds: s.rounds,
    recordedRounds: rounds.length,
    learners,
    generatedAt: now,
  };
}
module.exports = { build, capture, elapsed };
