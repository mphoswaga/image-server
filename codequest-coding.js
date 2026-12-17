// Coding rules apply equally to a duel and its report. Keep match scoring,
// pirate gear, lives and presentation out of the learning evidence.
const C = require('./public/codequest-core');
const { skills } = require('./public/codequest-strands');

function teachingMode(grade, challengeMode, learningChallenges) {
  if (challengeMode !== null && !['auto', 'off', 'supported', 'full'].includes(challengeMode))
    throw Error('Choose a challenge setting.');
  const grade2 = /(?:grade|year)\s*2(?=\b|[a-z]\d)|^2(?:[ab]\d|\b)/i.test(String(grade));
  // Preserve callers that used the boolean before the per-class selector.
  const selectedMode =
    challengeMode === null
      ? learningChallenges
        ? 'full'
        : 'off'
      : challengeMode === 'auto'
        ? grade2
          ? 'off'
          : 'full'
        : challengeMode;
  return { grade2, selectedMode };
}

function mission(s) {
  const map = s.map || C.missions[s.mission || 0];
  const supported = (s.grade2 && s.challengeMode !== 'full') || s.challenge?.supported;
  const hidden = s.challenge?.hiddenTreasure;
  return {
    ...map,
    ...(supported ? { blockLimit: undefined, repeatRequired: false } : {}),
    requireReturn: hidden ? false : s.requireReturn !== false,
    ...(hidden ? { hideTreasure: true } : {}),
    hint: hidden
      ? 'Read the code and choose where the treasure is hiding.'
      : s.requireReturn === false
        ? 'Reach the chest and use Collect. You do not need to return to the ship.'
        : 'Collect the treasure and bring it back to the ship. Follow your pirate’s direction arrow.',
  };
}

function authoredRoute(run, challenge) {
  if (!run.result.success || challenge?.hiddenTreasure) return false;
  const reference = challenge?.reference;
  if (!reference) return true;
  // Blocks after a successful Collect never ran. Appending them to a
  // supplied route cannot establish that the pupil built the sequence.
  const executed = run.program.slice(0, run.result.frames.at(-1).block + 1);
  return JSON.stringify(executed) !== JSON.stringify(reference);
}

function evidence(r) {
  const { frames } = r.result;
  const tested = r.attempts || [];
  // A changed, working test after a failure is observable. A win by itself
  // says nothing about debugging. Do not credit an untested unfinished edit.
  const runs = r.completed ? [...tested, r] : tested;
  const debugged = runs.some(
    (a, i) =>
      a.program.length &&
      !a.result.success &&
      runs
        .slice(i + 1)
        .some(
          (b) => authoredRoute(b, r.challenge) && JSON.stringify(a.program) !== JSON.stringify(b.program),
        ),
  );
  return {
    blocked: frames.some((f) => f.event === 'blocked'),
    miss: frames.some((f) => f.event === 'miss'),
    turns: frames.filter((f) => ['left', 'right'].includes(f.event)).length,
    repeated: frames.some((f) => r.program[f.block]?.op === 'repeat'),
    debugged,
    testSuccesses: tested.filter((a) => a.result.success).length,
  };
}

function grouped(v) {
  const { sections, mission, program, result } = v;
  if (v.challenge?.kind !== 'sections' || !sections) return false;
  const collected = result.frames.find((f) => f.event === 'collect');
  if (program[sections.collect]?.op !== 'collect' || collected?.block !== sections.collect) return false;
  if (mission.requireReturn === false) return true;
  const firstReturn = result.frames.find((f) => f.carrying && f.event !== 'collect');
  return firstReturn && firstReturn.block === sections.return;
}

function learningEvidence(voyages) {
  const complete = voyages.filter((v) => v.completed);
  const predictions = complete.flatMap((v) =>
    (v.predictions || [])
      .filter((p) => p.verified)
      .map((p) => ({ round: v.round, correct: p.correct, cell: p.cell, program: p.program })),
  );
  // Finding the end square of supplied code is tracing. Submitting a working
  // starter unchanged is also insufficient evidence of authoring a route.
  const authored = complete.filter((v) => authoredRoute(v, v.challenge));
  const observations = {
    sequence: authored,
    trace: predictions.filter((p) => p.correct),
    debug: complete.filter((v) => v.evidence.debugged),
    repeat: authored.filter((v) => v.evidence.repeated),
    efficiency: authored.filter(
      (v) =>
        v.challenge?.kind === 'simplify' && C.blockCount(v.program) < C.blockCount(v.challenge.reference),
    ),
    parts: authored.filter(grouped),
  };
  const strands = Object.entries(skills).map(([id, skill]) => ({
    id,
    ...skill,
    rounds: [...new Set(observations[id].map((v) => v.round))],
  }));
  return { strands, predictions };
}

module.exports = { teachingMode, mission, evidence, learningEvidence };
