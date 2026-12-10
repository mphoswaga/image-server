const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const XLSX = require('xlsx');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-roster-'));

const roster = require('../roster');
const assignments = require('../assignments');
const games = require('../games');
const gradebook = require('../gradebook');

function workbookBuffer(rows) {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Worksheet');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}


test('downloadable roster template uses columns the importer detects safely', () => {
  const buffer = roster.buildRosterTemplateWorkbook();
  assert.ok(Buffer.isBuffer(buffer));
  assert.ok(buffer.length > 1000);
  const parsed = roster.parseRosterFile(buffer, 'lessonscope-roster-template.xlsx');
  assert.equal(parsed.detectedIdCol, 'Student ID');
  assert.equal(parsed.detectedNameCol, 'Student Name');
  assert.equal(parsed.detectedGenderCol, 'Gender');
  assert.equal(parsed.totalRows, 3);
  const students = roster.buildStudentsFromMapping(parsed.rows, parsed.detectedIdCol, parsed.detectedNameCol, parsed.detectedGenderCol);
  assert.deepEqual(students, [
    { id: 'VSO12345', name: 'Nguyễn Văn An', gender: 'male' },
    { id: 'VSO12346', name: 'Lê Thị Bình', gender: 'female' },
    { id: 'VSO12347', name: 'Trần Minh Châu' },
  ]);
});

test('roster import prefers Student code over row number and keeps all rows', () => {
  const rows = [
    ['#', 'Student code', 'Fullname', 'DOB', 'Behavior points', 'Comments'],
    [1, 'VS068922', 'Nguyen A', '17/03/2019', '', ''],
    [2, 'VS072970', 'Nguyen B', '16/04/2019', '', ''],
    [3, 'VS114657', 'Nguyen C', '06/02/2019', '', ''],
  ];
  const parsed = roster.parseRosterFile(workbookBuffer(rows), 'data_2425_default_school_2B2.xlsx');

  assert.equal(parsed.totalRows, 3);
  assert.equal(parsed.detectedIdCol, 'Student code');
  assert.equal(parsed.detectedNameCol, 'Fullname');

  const students = roster.buildStudentsFromMapping(parsed.rows, parsed.detectedIdCol, parsed.detectedNameCol);
  assert.deepEqual(students, [
    { id: 'VS068922', name: 'Nguyen A' },
    { id: 'VS072970', name: 'Nguyen B' },
    { id: 'VS114657', name: 'Nguyen C' },
  ]);
});

test('roster save normalizes and deduplicates student IDs', () => {
  const teacherId = `teacher-${Date.now()}`;
  const saved = roster.saveRoster(teacherId, {
    name: '2B2',
    students: [
      { id: ' vs068922 ', name: 'Nguyen A' },
      { id: 'VS068922', name: 'Duplicate A' },
      { id: 'vs 072970', name: 'Nguyen B' },
    ],
  });

  assert.deepEqual(saved.students, [
    { id: 'VS068922', name: 'Nguyen A' },
    { id: 'VS072970', name: 'Nguyen B' },
  ]);
  assert.deepEqual(roster.findStudentInRoster(teacherId, saved.id, 'vs068922'), { id: 'VS068922', name: 'Nguyen A' });
});

test('activity results match rosters when student IDs use different casing', () => {
  const teacherId = `teacher-results-${Date.now()}`;
  const saved = roster.saveRoster(teacherId, {
    name: '2B2',
    students: [{ id: 'VS068922', name: 'Nguyen A' }],
  });

  const assignment = assignments.createAssignment({
    teacherId,
    type: 'quiz',
    subject: 'ICT',
    topic: 'Flowcharts',
    grade: '4',
    rosterId: saved.id,
    data: {
      title: 'Flowcharts Quiz',
      mcq: [{ question: 'Start symbol?', options: ['Oval', 'Square'], correctIndex: 0 }],
    },
  });
  assignments.saveSubmission(assignment.id, {
    studentId: ' vs068922 ',
    name: 'Nguyen A',
    answers: {},
    grades: [],
    totalMarks: 1,
    maxMarks: 1,
    submittedAt: '2026-01-01T00:00:00.000Z',
  });

  const game = games.createGame({
    teacherId,
    lessonTitle: 'Flowcharts Game',
    subject: 'ICT',
    topic: 'Flowcharts',
    grade: '4',
    rosterId: saved.id,
    game: {
      questions: [{ question: 'Start symbol?', options: ['Oval', 'Square'], correctIndex: 0 }],
    },
  });
  games.recordResult(game.id, {
    studentId: 'vs068922',
    name: 'Nguyen A',
    score: 1,
    total: 1,
    answers: [0],
    arcadeScore: 10,
    gameType: 'car',
  });

  assert.equal(assignments.getSubmission(assignment.id, 'VS068922').studentId, 'VS068922');
  assert.equal(games.getResults(game.id)[0].studentId, 'VS068922');

  const gb = gradebook.buildGradebook(teacherId, saved.id);
  assert.equal(gb.rows[0].done, 2);
  assert.equal(gb.rows[0].average, 1);
});

test('Marks combines duplicate class records when their names and learner IDs match', () => {
  const teacherId = `teacher-duplicate-class-${Date.now()}`;
  const students = [
    { id: 'G3B7-1', name: 'Learner One' },
    { id: 'G3B7-2', name: 'Learner Two' },
  ];
  const older = roster.saveRoster(teacherId, { name: 'Grade 3B7', students });
  const newer = roster.saveRoster(teacherId, { name: 'Grade 3B7', students });
  const assignment = assignments.createAssignment({
    teacherId, type: 'quiz', subject: 'ICT', topic: 'Documents', grade: '3', rosterId: older.id,
    data: { title: 'Document project', mcq: [{ question: 'Copy?', options: ['Yes', 'No'], correctIndex: 0 }] },
  });
  const game = games.createGame({
    teacherId, lessonTitle: 'Document game', subject: 'ICT', topic: 'Documents', grade: '3', rosterId: newer.id,
    game: { questions: [{ question: 'Paste?', options: ['Yes', 'No'], correctIndex: 0 }] },
  });

  const classes = gradebook.listClasses(teacherId);
  assert.equal(classes.length, 1);
  assert.equal(classes[0].name, 'Grade 3B7');
  assert.deepEqual(new Set(classes[0].rosterIds), new Set([older.id, newer.id]));
  assert.equal(classes[0].assignments, 1);
  assert.equal(classes[0].games, 1);
  const book = gradebook.buildGradebook(teacherId, newer.id);
  assert.deepEqual(new Set(book.rosterIds), new Set([older.id, newer.id]));
  assert.deepEqual(new Set(book.assessments.map(item => item.id)), new Set([assignment.id, game.id]));
  assert.equal(book.students.length, 2);
});

test('Marks keeps same-name classes separate when the learner lists differ', () => {
  const teacherId = `teacher-reused-class-name-${Date.now()}`;
  roster.saveRoster(teacherId, { name: 'Grade 3B7', students: [{ id: 'OLD-1', name: 'Older Learner' }] });
  roster.saveRoster(teacherId, { name: 'Grade 3B7', students: [{ id: 'NEW-1', name: 'New Learner' }] });
  assert.equal(gradebook.listClasses(teacherId).length, 2);
});

test('gradebook weights can reduce a game impact on student averages', () => {
  const teacherId = `teacher-weights-${Date.now()}`;
  const saved = roster.saveRoster(teacherId, {
    name: '2B2',
    students: [{ id: 'VS068922', name: 'Nguyen A' }],
  });

  const assignment = assignments.createAssignment({
    teacherId,
    type: 'quiz',
    subject: 'ICT',
    topic: 'Documents',
    grade: '2',
    rosterId: saved.id,
    data: {
      title: 'ICT Project',
      mcq: [{ question: 'Copy shortcut?', options: ['Ctrl + C', 'Ctrl + V'], correctIndex: 0 }],
    },
  });
  assignments.saveSubmission(assignment.id, {
    studentId: 'VS068922',
    name: 'Nguyen A',
    answers: {},
    grades: [],
    totalMarks: 50,
    maxMarks: 50,
    submittedAt: '2026-09-21T00:00:00.000Z',
  });

  const game = games.createGame({
    teacherId,
    lessonTitle: 'Warm-up game',
    subject: 'ICT',
    topic: 'Documents',
    grade: '2',
    rosterId: saved.id,
    game: { questions: [{ question: 'Paste shortcut?', options: ['Ctrl + V', 'Ctrl + C'], correctIndex: 0 }] },
  });
  games.recordResult(game.id, {
    studentId: 'VS068922',
    name: 'Nguyen A',
    score: 0,
    total: 10,
    answers: [1],
    arcadeScore: 0,
    gameType: 'car',
  });

  assert.equal(gradebook.buildGradebook(teacherId, saved.id).rows[0].average, 0.5);
  roster.setGradebookWeights(teacherId, saved.id, { [assignment.id]: 1, [game.id]: 0.25 });
  const weighted = gradebook.buildGradebook(teacherId, saved.id);
  assert.equal(weighted.assessments.find(item => item.id === game.id).weight, 0.25);
  assert.equal(weighted.rows[0].average, 0.8);
});

test('one published game can be assigned to several classes and edited later', () => {
  const teacherId = `teacher-multi-game-${Date.now()}`;
  const classA = roster.saveRoster(teacherId, { name: '3A', students: [{ id: 'A-1', name: 'Ama One' }] });
  const classB = roster.saveRoster(teacherId, { name: '3B', students: [{ id: 'B-1', name: 'Bao Two' }] });
  const classC = roster.saveRoster(teacherId, { name: '3C', students: [{ id: 'C-1', name: 'Chi Three' }] });
  const game = games.createGame({
    teacherId,
    lessonTitle: 'Multiple classes',
    subject: 'ICT',
    topic: 'Files',
    grade: '3',
    rosterIds: [classA.id, classB.id, classA.id],
    game: { questions: [{ question: 'Save?', options: ['Yes', 'No'], correctIndex: 0 }] },
  });

  assert.deepEqual(game.rosterIds, [classA.id, classB.id]);
  assert.equal(game.rosterId, classA.id, 'legacy callers still see the first class');
  assert.equal(games.hasRoster(game, classA.id), true);
  assert.equal(games.hasRoster(game, classC.id), false);
  assert.deepEqual(games.listTeacherGames(teacherId)[0].rosterIds, [classA.id, classB.id]);

  const updated = games.updateGameRosters(game.id, [classB.id, classC.id]);
  assert.deepEqual(updated.rosterIds, [classB.id, classC.id]);
  assert.equal(games.hasRoster(games.getGame(game.id), classA.id), false);
  assert.equal(gradebook.listClasses(teacherId).find(item => item.rosterId === classA.id).games, 0);
  assert.equal(gradebook.listClasses(teacherId).find(item => item.rosterId === classB.id).games, 1);
  assert.equal(gradebook.listClasses(teacherId).find(item => item.rosterId === classC.id).games, 1);
});

test('legacy single-class games are exposed through the multi-class model', () => {
  const game = { rosterId: 'legacy-class' };
  assert.deepEqual(games.getRosterIds(game), ['legacy-class']);
  assert.equal(games.hasRoster(game, 'legacy-class'), true);
  assert.deepEqual(games.normalizeRosterIds(undefined, 'legacy-class'), ['legacy-class']);
});

test('published games expose editable multi-class controls', () => {
  const server = fs.readFileSync(path.join(__dirname, '..', 'image-server.js'), 'utf8');
  const dashboard = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  assert.match(server, /app\.patch\('\/api\/game\/:id\/classes'/);
  assert.match(server, /ownedGameRosterIds\(req\.userId/);
  assert.match(dashboard, /Manage classes/);
  assert.match(dashboard, /selectedClassIds\(\$\('gameRosterPick'\)\)/);
  assert.match(dashboard, /rosterIds',JSON\.stringify\(rosterIds\)/);
});

test('a student who is not on a roster keeps the name they typed', () => {
  // studentId is an identity KEY — upper-cased with spaces removed, so that one
  // person is one person across attempts. Used as a NAME it produced results a
  // teacher reads as AMAOKAFOR, which is what this separates.
  assert.equal(roster.displayNameFrom('Mpho Mokoena', 'MPHOMOKOENA'), 'Mpho Mokoena');
  assert.equal(roster.displayNameFrom('  ama   okafor ', 'AMAOKAFOR'), 'ama okafor', 'tidied, not mangled');
  assert.equal(roster.displayNameFrom("O'Brien, Sarah", 'X'), "O'Brien, Sarah", 'real names have punctuation');
});

test('two spellings of one name are still one student', () => {
  // The point of the key: a child who types their name differently on Tuesday
  // must not appear twice in the teacher's results.
  assert.equal(roster.normalizeStudentId('Mpho Mokoena'), roster.normalizeStudentId('mpho  MOKOENA'));
});

test('no name given falls back rather than leaving a blank row', () => {
  // Older clients send no name at all; a result with an empty label is worse
  // than an ugly one, because the teacher cannot tell whose it is.
  assert.equal(roster.displayNameFrom('', 'AMAOKAFOR'), 'AMAOKAFOR');
  assert.equal(roster.displayNameFrom('   ', 'AMAOKAFOR'), 'AMAOKAFOR');
  assert.equal(roster.displayNameFrom(undefined, 'AMAOKAFOR'), 'AMAOKAFOR');
});

test('a pasted essay cannot become a student name', () => {
  const long = roster.displayNameFrom('x'.repeat(500), 'FALLBACK');
  assert.equal(long.length, 60, 'capped so one row cannot wreck the results table');
});

test('a class list shows enough to find yourself and not enough to be a class list', () => {
  // The join screen is public — a game link is shareable by definition — so the
  // names on it belong to children who did not choose to be listed. First name
  // and last initial lets a child find themselves in their own class without
  // publishing a register.
  const label = (name) => {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    const first = parts[0] || '';
    return `${first}${parts.length > 1 ? ` ${parts[parts.length - 1][0].toUpperCase()}.` : ''}`;
  };
  assert.equal(label('Ama Okafor'), 'Ama O.');
  assert.equal(label('Mpho Gift Mokoena'), 'Mpho M.', 'the LAST name is the surname, not the middle one');
  assert.equal(label('Thandi'), 'Thandi', 'one name stays one name');
  assert.doesNotMatch(label('Ama Okafor'), /Okafor/, 'the surname never reaches the page');
});

test('a join list carries no school identifiers', () => {
  // The join screen is public. Names are reduced to a first name and an
  // initial, and the school's own ID — often an admission number — must not
  // travel at all. It is replaced by a handle that means nothing outside the
  // one activity it was minted for.
  const crypto = require('node:crypto');
  const handle = (activityId, studentId) =>
    crypto.createHmac('sha256', 'test-secret')
      .update(`${activityId}:${roster.normalizeStudentId(studentId)}`)
      .digest('hex').slice(0, 16);

  const h = handle('game-1', 'ADM-88421');
  assert.match(h, /^[0-9a-f]{16}$/);
  assert.doesNotMatch(h, /ADM|88421/, 'the ID must not be recoverable by eye');

  // Stable within an activity, so a tap resolves to the child who was listed.
  assert.equal(h, handle('game-1', 'ADM-88421'));
  // Different per activity, so a handle copied from one game is useless in another.
  assert.notEqual(h, handle('game-2', 'ADM-88421'));
  // And distinct per child.
  assert.notEqual(h, handle('game-1', 'ADM-90233'));
});

test('gender is normalised for the spellings schools actually use', () => {
  // One class list will contain M, m, Male, boy and B for the same thing.
  for (const v of ['M', 'm', 'Male', 'boy', 'B', 'MAN']) assert.equal(roster.normalizeGender(v), 'male', v);
  for (const v of ['F', 'f', 'Female', 'girl', 'G', 'woman']) assert.equal(roster.normalizeGender(v), 'female', v);
});

test('a value that is neither is kept as written, not forced into a bucket', () => {
  // Schools record other values, and rewriting a child's record to fit two
  // options would be worse than storing what we were told.
  assert.equal(roster.normalizeGender('Non-binary'), 'Non-binary');
  assert.equal(roster.normalizeGender('prefer not to say'), 'prefer not to say');
  assert.equal(roster.normalizeGender(''), '', 'and blank stays blank — not recording it is valid');
  assert.equal(roster.normalizeGender('   '), '');
});

test('a header tells us the shape, so any value in that column is taken', () => {
  const rows = roster.parseCSV('studentId,name,gender\nS1,Ama Okafor,F\nS2,Jean-Luc,Non-binary\nS3,Sam Dube,');
  assert.equal(rows[0].gender, 'female');
  assert.equal(rows[1].gender, 'Non-binary', 'not swallowed into the name');
  assert.ok(!('gender' in rows[2]), 'blank means absent, not empty string');
});

test('without a header a name containing a comma still survives', () => {
  // "S4,Okafor, Ama" is a surname-first name, not a gender called "Ama". With
  // no header to go on the parser only splits off a tail it is sure about.
  const rows = roster.parseCSV('S4,"Okafor, Ama"\nS5,"Dube, Sam",M');
  assert.equal(rows[0].name, 'Okafor, Ama');
  assert.ok(!rows[0].gender);
  assert.equal(rows[1].name, 'Dube, Sam');
  assert.equal(rows[1].gender, 'male');
});

test('the mapped column is optional and survives being saved', () => {
  const rows = [
    { ID: 'S1', Learner: 'Ama Okafor', Sex: 'F' },
    { ID: 'S2', Learner: 'Sam Dube', Sex: '' },
  ];
  const withGender = roster.buildStudentsFromMapping(rows, 'ID', 'Learner', 'Sex');
  assert.equal(withGender[0].gender, 'female');
  assert.ok(!('gender' in withGender[1]));

  const without = roster.buildStudentsFromMapping(rows, 'ID', 'Learner');
  assert.ok(!('gender' in without[0]), 'no column mapped means nothing recorded');
});

test('renaming a class keeps its id, its students and their PINs', async () => {
  // The id is what game results, assignments and PINs point at. A rename that
  // minted a new one would be a new class wearing the old one's students —
  // every result recorded so far would be orphaned.
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const previous = process.env.DATA_DIR;
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-rename-'));
  try {
    for (const m of ['../roster.js', '../storage.js']) delete require.cache[require.resolve(m)];
    const r = require('../roster.js');

    const saved = r.saveRoster('t1', { name: '2B4', students: [
      { id: 'ADM-1', name: 'Ama Okafor', gender: 'F' },
      { id: 'ADM-2', name: 'Sam Dube' },
    ] });

    const renamed = r.renameRoster('t1', saved.id, '  Grade 2B4  ');
    assert.equal(renamed.id, saved.id, 'the id must not change');
    assert.equal(renamed.name, 'Grade 2B4', 'and the name is tidied, not stored with its spaces');
    assert.deepEqual(renamed.students, saved.students, 'students untouched, gender included');
    assert.deepEqual(r.findStudentInRoster('t1', saved.id, 'ADM-1'), saved.students[0], 'lookups still resolve');
  } finally {
    process.env.DATA_DIR = previous;
    for (const m of ['../roster.js', '../storage.js']) delete require.cache[require.resolve(m)];
  }
});

test('a rename is refused rather than half-applied', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const previous = process.env.DATA_DIR;
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-rename2-'));
  try {
    for (const m of ['../roster.js', '../storage.js']) delete require.cache[require.resolve(m)];
    const r = require('../roster.js');
    const saved = r.saveRoster('t1', { name: 'Original', students: [{ id: 'S1', name: 'Ama' }] });

    assert.equal(r.renameRoster('t1', saved.id, '   '), null, 'a blank name is not a name');
    assert.equal(r.renameRoster('t1', 'no-such-roster', 'X'), null);
    // Another teacher must not be able to rename a class that is not theirs.
    assert.equal(r.renameRoster('t2', saved.id, 'Stolen'), null);
    assert.equal(r.getRoster('t1', saved.id).name, 'Original', 'and none of that changed anything');

    const capped = r.renameRoster('t1', saved.id, 'x'.repeat(300));
    assert.equal(capped.name.length, 80, 'a pasted essay cannot become a class name');
  } finally {
    process.env.DATA_DIR = previous;
    for (const m of ['../roster.js', '../storage.js']) delete require.cache[require.resolve(m)];
  }
});

test('a learner name correction preserves their stable roster identity', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const previous = process.env.DATA_DIR;
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-student-rename-'));
  try {
    for (const m of ['../roster.js', '../storage.js']) delete require.cache[require.resolve(m)];
    const r = require('../roster.js');
    const saved = r.saveRoster('teacher', { name: '2B1', students: [{ id: 'VN-7', name: 'Mỹ Chi', gender: 'F' }] });
    const corrected = r.renameStudent('teacher', saved.id, ' vn-7 ', '  Hoàng   Mỹ Chi  ');
    assert.deepEqual(corrected, { id: 'VN-7', name: 'Hoàng Mỹ Chi', gender: 'female' });
    assert.deepEqual(r.getRoster('teacher', saved.id).students, [corrected]);
    assert.equal(r.renameStudent('teacher', saved.id, 'VN-7', '   '), null);
    assert.equal(r.renameStudent('another-teacher', saved.id, 'VN-7', 'Wrong'), null);
  } finally {
    process.env.DATA_DIR = previous;
    for (const m of ['../roster.js', '../storage.js']) delete require.cache[require.resolve(m)];
  }
});

test('a learner gender correction preserves their stable roster identity', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const previous = process.env.DATA_DIR;
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-student-gender-'));
  try {
    for (const m of ['../roster.js', '../storage.js']) delete require.cache[require.resolve(m)];
    const r = require('../roster.js');
    const saved = r.saveRoster('teacher', { name: '2B1', students: [{ id: 'VN-8', name: 'Minh' }] });
    assert.deepEqual(r.renameStudent('teacher', saved.id, 'VN-8', 'Minh', 'F'), { id: 'VN-8', name: 'Minh', gender: 'female' });
    assert.deepEqual(r.renameStudent('teacher', saved.id, 'VN-8', 'Minh', ''), { id: 'VN-8', name: 'Minh' });
  } finally {
    process.env.DATA_DIR = previous;
    for (const m of ['../roster.js', '../storage.js']) delete require.cache[require.resolve(m)];
  }
});

test('the same EducScope school reuses a human learner name without merging class data', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const previous = process.env.DATA_DIR;
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-school-names-'));
  try {
    for (const m of ['../roster.js', '../storage.js']) delete require.cache[require.resolve(m)];
    const r = require('../roster.js');
    const correct = r.saveRoster('teacher-a', {
      name: 'Grade 2B3', organizationId: 'school-1',
      students: [{ id: 'VS114131', name: 'Thái Quang Vinh' }]
    });
    const emailCopy = r.saveRoster('teacher-b', {
      name: '2B3', organizationId: 'school-1',
      students: [{ id: 'VS114131', name: 'vinh114131@stu.vinschool.edu.vn' }]
    });
    const otherSchool = r.saveRoster('teacher-c', {
      name: '2B3', organizationId: 'school-2',
      students: [{ id: 'VS114131', name: 'other114131@example.com' }]
    });

    assert.deepEqual(r.reconcileOrganizationStudentNames('school-1'), [{
      teacherId: 'teacher-b', rosterId: emailCopy.id, studentId: 'VS114131', name: 'Thái Quang Vinh'
    }]);
    assert.equal(r.getRoster('teacher-a', correct.id).students[0].name, 'Thái Quang Vinh');
    assert.equal(r.getRoster('teacher-b', emailCopy.id).students[0].name, 'Thái Quang Vinh');
    assert.equal(r.getRoster('teacher-c', otherSchool.id).students[0].name, 'other114131@example.com');
    assert.notEqual(correct.id, emailCopy.id, 'each teacher keeps a separate class roster');
  } finally {
    process.env.DATA_DIR = previous;
    for (const m of ['../roster.js', '../storage.js']) delete require.cache[require.resolve(m)];
  }
});

test('bulk gender changes only selected learners and keeps names and IDs', () => {
  const saved = roster.saveRoster('gender-owner', { name: '2B2', students: [
    { id: 'A', name: 'Learner A', gender: 'female' },
    { id: 'B', name: 'Learner B' },
    { id: 'C', name: 'Learner C', gender: 'female' }
  ] });
  assert.equal(roster.setStudentGenders('gender-owner', saved.id, ['a', 'B'], 'male'), 2);
  assert.deepEqual(roster.getRoster('gender-owner', saved.id).students.map(s => [s.id,s.name,s.gender]), [
    ['A','Learner A','male'],['B','Learner B','male'],['C','Learner C','female']
  ]);
  assert.equal(roster.setStudentGenders('gender-owner', saved.id, ['A'], ''), 1);
  assert.equal(roster.getRoster('gender-owner', saved.id).students[0].gender, undefined);
});

test('bulk gender rejects invalid values and mixed-class selections without partial writes', () => {
  const saved = roster.saveRoster('gender-validation', { name: '2B3', students: [{ id:'A',name:'Learner A',gender:'female' }] });
  assert.throws(() => roster.setStudentGenders('gender-validation', saved.id, ['A'], 'maale'));
  assert.throws(() => roster.setStudentGenders('gender-validation', saved.id, ['A','OUTSIDE'], 'male'));
  assert.throws(() => roster.setStudentGenders('gender-validation', saved.id, [], 'male'));
  assert.equal(roster.setStudentGenders('other-teacher', saved.id, ['A'], 'male'), null);
  assert.equal(roster.getRoster('gender-validation', saved.id).students[0].gender, 'female');
});

test('roster import preserves explicitly mapped school IDs as text', () => {
  const rows = [{Application:'A-1', Name:'Sample Learner', School:'00042'}];
  const mapped = roster.buildStudentsFromMapping(rows, 'Application', 'Name', null, 'School');
  const saved = roster.saveRoster('school-id-test', {name:'Example class',students:mapped});
  assert.equal(saved.students[0].id, 'A-1');
  assert.equal(saved.students[0].schoolStudentId, '00042');
  assert.equal(roster.buildStudentsFromMapping(rows, 'Application', 'Name')[0].schoolStudentId, undefined);
});

test('repeat imports, including short class names, keep the roster, all learners and its marks', () => {
  const owner = 'repeat-import';
  const original = roster.importRoster(owner,{name:'Grade 2B5',students:[{id:'A',name:'Ada',schoolStudentId:'123'},{id:'B',name:'Bao'}]});
  roster.setGradebookWeights(owner,original.id,{paper:0.5});
  const data = {name:'2B5',students:[{id:'A',name:'A'},{id:'C',name:'Chi'}]};
  for (let attempt=0;attempt<2;attempt++) {
    const saved = roster.importRoster(owner,data);
    assert.equal(saved.id,original.id);
    assert.deepEqual(saved.students,[...original.students,{id:'C',name:'Chi'}]);
    assert.deepEqual(saved.gradebookWeights,{paper:0.5});
    assert.equal(roster.listRosters(owner).length,1);
  }
  assert.throws(()=>roster.importRoster(owner,{name:'2B5',students:[{id:'A'},{id:'X',schoolStudentId:'123'}]}),/conflict/);
  assert.throws(()=>roster.importRoster(owner,{name:'2B5',students:[{id:'X'}]}),/different student IDs/);
  assert.equal(roster.getRoster(owner,original.id).students.length,3);
  assert.notEqual(roster.importRoster('another-owner',data).id,original.id);
  const other = roster.importRoster(owner,{...data,name:'2B6'});
  assert.throws(()=>roster.renameRoster(owner,other.id,'Grade 2B5'),/already exists/);
});

test('adding a learner preserves existing class data and restores a returning member by ID', () => {
  const teacher = 'add-owner';
  const group = roster.saveRoster(teacher, {name:'Cedar', students:[
    {id:'S1', name:'An', schoolStudentId:'001', gender:'female'},
    {id:'S2', name:'An', schoolStudentId:'002'}
  ]});
  roster.setGradebookWeights(teacher, group.id, { project:0.5 });
  roster.removeStudent(teacher, group.id, 'S1');
  assert.throws(() => roster.addStudent(teacher,group.id,{id:'S3',name:'New',schoolStudentId:'002'}), /already/);
  assert.throws(() => roster.addStudent(teacher,group.id,{id:'  ',name:'New'}), /student ID/);
  const returning = roster.addStudent(teacher,group.id,{id:' s1 ',name:'An'});
  assert.deepEqual(returning,{id:'S1',name:'An',schoolStudentId:'001',gender:'female'});
  assert.throws(() => roster.addStudent(teacher,group.id,{id:'s1',name:'Overwritten'}), /already/);
  const saved = roster.getRoster(teacher, group.id);
  assert.deepEqual(saved.gradebookWeights,{ project:0.5 });
  assert.deepEqual(saved.formerStudents,[]);
  assert.deepEqual(saved.students.map(s=>s.id),['S2','S1']);
});
