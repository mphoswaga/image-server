const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const C = require('../public/codequest-core');
const Strands = require('../public/codequest-strands');
const Engine = require('../codequest-engine');
const Report = require('../codequest-report');

const read = (name) => fs.readFileSync(require.resolve('../public/' + name), 'utf8');
const { islands, check, films } = vm.runInNewContext(
  read('practice-films') +
    '\n' +
    read('codequest-practice-levels') +
    '\n({islands: codePracticeIslands, check: checkPracticeVoyage, films: window.practiceFilms})',
  { CodeQuest: C, window: {} },
);
const code = (text) =>
  [...text].map((letter) => ({ op: { M: 'move', R: 'right', L: 'left', C: 'collect' }[letter] }));

test('both grades keep all 15 islands, skill coverage and matching tutorials', () => {
  const g2 = Strands.practice(2),
    g3 = Strands.practice(3);
  assert.notDeepEqual(
    g2.map((t) => t.id),
    g3.map((t) => t.id),
  );
  assert.ok(g2.every((t) => t.start === 0));
  assert.ok(g3.every((t) => t.start === 1));
  for (const path of [g2, g3]) {
    assert.deepEqual(path.map((t) => t.id).sort(), Object.keys(islands).sort());
    assert.deepEqual(path.flatMap((t) => t.skills).sort(), Object.keys(Strands.skills).sort());
    for (const topic of path) {
      assert.ok(films[topic.title]?.path && topic.prompt && topic.label);
      assert.equal(islands[topic.id].length, 3);
      assert.notEqual(
        topic.prompt,
        Strands.practice(path === g2 ? 3 : 2).find((t) => t.id === topic.id).prompt,
      );
    }
  }
});

test('each practice island can be completed with available tools, flags and budget', () => {
  const routes = {
    steps: ['MMMC', 'MMRMMC', 'MMLMMRMMC'],
    reef: ['MLMRMMC', 'MMRMMMMLMMC', 'MMMMRMMMMC'],
    repair: ['MMLMMC', 'MMMMLMMMMC', 'MLMMMRMMMRMMMC'],
    loops: ['MMMMC', 'MMMMLMMMMC', 'MMLMMMRMMMRMMMC'],
    flags: ['MMMLMMC', 'RMMMLMLMMMRMMMRMMMMC', 'MMMMRMMMMRMMMMC'],
  };
  for (const [topic, levels] of Object.entries(islands)) {
    for (const [i, task] of levels.entries()) {
      const route = code(routes[topic][i]);
      const program = task.mission.repeatRequired ? C.compact(route) : route;
      assert.ok(program.every((b) => task.mission.blocks.includes(b.op)));
      const result = check(task, program);
      assert.ok(result.complete, task.name + ' · ' + result.message);
      assert.ok(!check(task, []).complete);
    }
  }
});

function begin(grade, round, challengeMode = 'auto') {
  const students = [
    { id: 'a', name: 'A' },
    { id: 'b', name: 'B' },
  ];
  const s = Engine.create(
    {
      students,
      grade,
      rounds: Math.max(5, round + 1),
      preview: true,
      staged: false,
      requireReturn: false,
      challengeMode,
    },
    0,
  );
  s.round = round - 1;
  Engine.start(s, 10);
  return s;
}
function submit(s, body) {
  for (const id of ['a', 'b'])
    Engine.action(s, id, { action: 'ready', round: s.round, revision: 0, ...body }, 1000);
  return Report.build(s).learners[0];
}
const recorded = (learner) =>
  learner.strands.filter((skill) => skill.rounds.length).map((skill) => skill.id);

test('completed Grade 2 debugging is separate from marks, Grade 3 codes and other pupils', () => {
  const s = begin('2B1', 1);
  Engine.action(s, 'a', { action: 'test', round: 1, program: code('C') }, 100);
  const learner = submit(s, { program: C.solve(s.map) });
  assert.deepEqual(recorded(learner), ['sequence', 'debug']);
  assert.deepEqual(learner.objectives, []);
  assert.deepEqual(recorded(Report.build(s).learners[1]), ['sequence']);
  assert.deepEqual(Report.build(JSON.parse(JSON.stringify(s))).learners[0].strands, learner.strands);
  assert.ok(!('strands' in Engine.view(s, 'b', false).players[0]));
});

test('tracing supplied code does not credit authoring, debugging or Repeat', () => {
  for (const correct of [true, false]) {
    const s = begin('3B2', 2);
    const [x, y] = s.map.chest;
    const learner = submit(s, { cell: correct ? [x, y] : [(x + 1) % 6, y] });
    assert.deepEqual(recorded(learner), correct ? ['trace'] : []);
    assert.equal(learner.needs.length, correct ? 0 : 1);
    assert.ok(learner.objectives.some((o) => o.code === '3CT.05'));
  }
});

test('an unchanged successful starter can win but only an improved program shows efficiency', () => {
  for (const compact of [true, false]) {
    const s = begin('2B1', 4, 'supported');
    const program = compact ? C.compact(s.challenge.reference) : s.challenge.reference;
    const learner = submit(s, { program });
    assert.equal(learner.solved, 1);
    assert.deepEqual(recorded(learner), compact ? ['sequence', 'repeat', 'efficiency'] : []);
  }
});

test('finishing early keeps test history without converting a draft to evidence', () => {
  const s = begin('3B1', 1);
  Engine.action(s, 'a', { action: 'test', round: 1, program: code('C') }, 100);
  Engine.action(s, 'a', { action: 'save', round: 1, revision: 0, program: C.solve(s.map) }, 200);
  Report.capture(s, 300, false);
  const learner = Report.build(s).learners[0];
  assert.equal(learner.tests, 1);
  assert.deepEqual(recorded(learner), []);
  assert.equal(learner.debugged, 0);
});

test('extra unused steps after the starter cannot produce a skill observation', () => {
  const s = begin('Grade 2', 4, 'supported');
  const learner = submit(s, {
    program: [...s.challenge.reference, { op: 'repeat', count: 2, body: code('M') }],
  });
  assert.equal(learner.solved, 1);
  assert.deepEqual(recorded(learner), []);
});

test('marking a correct partition separately supports decomposition', () => {
  const s = begin('Grade 3', 6);
  const program = C.solve(s.map);
  const learner = submit(s, {
    program,
    sections: { collect: program.findIndex((b) => b.op === 'collect') },
  });
  assert.ok(recorded(learner).includes('parts'));
  assert.deepEqual(learner.objectives.find((o) => o.code === '3CT.06').rounds, [6]);
});

test('restoring a working example after a failed test is not independent debugging evidence', () => {
  const s = begin('2B1', 4, 'supported');
  Engine.action(s, 'a', { action: 'test', round: 4, program: code('C') }, 100);
  const learner = submit(s, { program: s.challenge.reference });
  assert.equal(learner.tests, 1);
  assert.deepEqual(recorded(learner), []);
});

test('reports handle compact test logs when a learner retests a starter after a failed edit', () => {
  for (const shorten of [false, true]) {
    const s = begin('2B1', 4, 'supported');
    const program = shorten ? C.compact(s.challenge.reference) : [...s.challenge.reference, ...code('M')];
    Engine.action(s, 'a', { action: 'test', round: 4, program: code('C') }, 100);
    Engine.action(s, 'a', { action: 'test', round: 4, program }, 200);
    const learner = submit(s, { program });
    assert.equal(learner.tests, 2);
    assert.equal(learner.debugged, shorten ? 1 : 0);
  }
});
