const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-assessments-'));
const assignments = require('../assignments');
const gradebook = require('../gradebook');

test('one-lesson access expires at the server deadline and cannot carry into a replacement', () => {
  const data = require('../activity-templates/codequest-first-project');
  const record = assignments.createAssessment({
    teacherId:'lesson-owner', data, rosterId:'lesson-class', rosterSnapshot:[{id:'STARTED',name:'Started'},{id:'MISSED',name:'Missed'}],
    activityTemplate:{id:'starter-codequest',version:1}, oneLesson:true,
  });
  const start = Date.UTC(2026, 0, 1, 8);
  const open = assignments.manageLesson(record.id, 'open', 5, [], start);
  const end = open.lessonPolicy.windows[0].endsAt;
  assignments.checkLessonAccess(open, 'STARTED', true, start);
  assert.doesNotThrow(() => assignments.checkLessonAccess(assignments.getAssignment(record.id), 'STARTED', false, end - 1));
  assert.throws(() => assignments.checkLessonAccess(assignments.getAssignment(record.id), 'STARTED', false, end), {code:'assessment_lesson_unavailable'});
  const replacement = assignments.manageLesson(record.id, 'replacement', 5, ['MISSED'], end);
  assert.throws(() => assignments.checkLessonAccess(replacement, 'STARTED', true, end), {code:'assessment_lesson_unavailable'});
  assert.doesNotThrow(() => assignments.checkLessonAccess(replacement, 'MISSED', true, end));
});

test('opening a prepared School Fair draft keeps its link and upgrades the rubric to seven stations', () => {
  const oldFair = require('../activity-templates/data-fair-stations');
  const createDraft = () => assignments.createAssessment({
    teacherId:'fair-owner', data:oldFair, rosterId:'fair-class',
    rosterSnapshot:[{id:'FAIR-1',name:'Sample Learner'}],
    activityTemplate:{id:'starter-data',version:8}, oneLesson:true,
    lessonPlan:{version:8, className:'3B1'},
  });
  const prepared = createDraft();
  assert.equal(prepared.content.questions.length, 10);
  const opened = assignments.manageLesson(prepared.id, 'open', 60);
  const persisted = assignments.getAssignment(prepared.id);
  assert.equal(opened.roomCode, prepared.roomCode);
  assert.equal(persisted.activityTemplate.version, 9);
  assert.equal(persisted.lessonPolicy.plan.version, 9);
  assert.equal(persisted.totalMarks, 50);
  assert.deepEqual(persisted.content.questions.map(q => q.marks), [12,8,6,6,7,5,6]);
  assert.equal(persisted.content.questions.at(-1).id, 'order-units');

  const withWork = createDraft();
  assignments.saveDraft(withWork.id, {studentId:'FAIR-1', answers:{'decision-task':[null,null,null,null]}});
  const unchanged = assignments.manageLesson(withWork.id, 'open', 60);
  assert.equal(unchanged.content.questions.length, 10);
  assert.equal(unchanged.activityTemplate.version, 8);
  assert.ok(assignments.getDraft(withWork.id, 'FAIR-1'));
});

test('resuming a closed practical keeps the same attempts, drafts and assignment', () => {
  const record = assignments.createAssessment({
    teacherId:'resume-owner', data:require('../activity-templates/codequest-first-project'), rosterId:'resume-class',
    rosterSnapshot:[{id:'STARTED',name:'Started'}], oneLesson:true,
  });
  const now = Date.now();
  const opened = assignments.manageLesson(record.id, 'open', 5, [], now);
  const original = opened.lessonPolicy.windows[0];
  assignments.checkLessonAccess(opened, 'STARTED', true, now);
  assignments.saveDraft(record.id, {studentId:'STARTED', answers:{near:[{op:'move'}]}});
  assignments.setLessonTask(record.id, original.id, record.content.questions[0].id);
  assignments.manageLesson(record.id, 'close', 0, [], now + 1000);
  assert.throws(() => assignments.checkLessonAccess(assignments.getAssignment(record.id), 'STARTED', false, now + 1500));
  const resumed = assignments.manageLesson(record.id, 'resume', 10, [], now + 2000);
  assert.equal(resumed.lessonPolicy.windows.length, 1);
  const window = assignments.currentLessonWindow(resumed, now + 2000);
  assert.equal(window.id, original.id);
  assert.equal(window.firstEndsAt, original.endsAt);
  assert.equal(window.endsAt, now + 602000);
  assert.equal(window.questionId, null);
  assert.doesNotThrow(() => assignments.checkLessonAccess(resumed, 'STARTED', false, now + 3000));
  assert.deepEqual(assignments.getDraft(record.id, 'STARTED').answers, {near:[{op:'move'}]});
  assert.throws(() => assignments.manageLesson(record.id, 'resume', 10, [], now + 3000), /Close the current lesson/);
});

test('question evidence preserves marked assessment items without learner identity', () => {
  const evidence = gradebook.questionEvidenceForSubmission({
    type: 'assessment', finalisedAt: '2026-09-14T10:00:00Z',
    objectives: [{ id: 'copy', text: 'Use copy and paste commands.' }],
    content: { questions: [{ id: 'q1', question: 'Which command copies text?', kind: 'mcq', options: ['Ctrl+C', 'Ctrl+V'], correctIndex: 0, marks: 1, objectiveIds: ['copy'], sectionId: 'written', sectionTitle: 'Written test' }] }
  }, {
    studentId: 'PRIVATE-ID', name: 'Private Learner', answers: { q1: 0 },
    grades: { q1: { marksAwarded: 1, source: 'auto' } }, submittedAt: '2026-09-14T09:00:00Z'
  });
  assert.equal(evidence.length, 1);
  assert.equal(evidence[0].item, 'Which command copies text?');
  assert.equal(evidence[0].studentResponse, 'Ctrl+C');
  assert.equal(evidence[0].expectedAnswer, 'Ctrl+C');
  assert.equal(evidence[0].percentage, 100);
  assert.deepEqual(evidence[0].objectives, ['Use copy and paste commands.']);
  assert.equal(JSON.stringify(evidence).includes('PRIVATE-ID'), false);
  assert.equal(JSON.stringify(evidence).includes('Private Learner'), false);
});

test('game question evidence reconstructs historical answer outcomes', () => {
  const evidence = gradebook.gameQuestionEvidence({
    createdAt: '2026-09-14T08:00:00Z', questions: [
      { question: 'Round 84 to the nearest 10.', options: ['80', '84', '90', '85'], correctIndex: 2, explanation: 'The ones digit is 4.' },
      { question: 'Unanswered question', options: ['A', 'B'], correctIndex: 0 }
    ]
  }, { answers: [2], at: '2026-09-14T08:30:00Z' });
  assert.equal(evidence[0].correct, true);
  assert.equal(evidence[0].studentResponse, '90');
  assert.equal(evidence[0].percentage, 100);
  assert.equal(evidence[1].attempted, false);
  assert.equal(evidence[1].percentage, null);
});
const roster = require('../roster');

function validAssessment(overrides = {}) {
  return {
    title: 'Forces assessment',
    subject: 'Science',
    grade: 'Grade 6',
    assessmentType: 'test',
    totalMarks: 20,
    objectives: [
      { id: 'knowledge', text: 'Explain how forces affect motion' },
      { id: 'investigation', text: 'Carry out a fair investigation' },
    ],
    instructions: 'Complete the knowledge check, then wait for the practical.',
    sections: [
      {
        id: 'theory', title: 'Knowledge check', type: 'mcq', objectiveIds: ['knowledge'],
        items: [
          { id: 'q1', prompt: 'Which force slows a moving object?', options: ['Friction', 'Gravity'], correctIndex: 0, marks: 5 },
        ],
      },
      {
        id: 'practical', title: 'Investigation', type: 'practical', objectiveIds: ['investigation'],
        items: [
          { id: 'criterion-1', prompt: 'Controls the variables', marks: 5 },
          { id: 'criterion-2', prompt: 'Records and explains the results', marks: 10 },
        ],
      },
    ],
    ...overrides,
  };
}

test('a teacher can compose a subject-neutral assessment from marked sections', () => {
  const normalized = assignments.normalizeAssessment(validAssessment());
  assert.equal(normalized.totalMarks, 20);
  assert.deepEqual(normalized.sections.map(section => section.marks), [5, 15]);
  assert.deepEqual(normalized.questions.map(question => question.kind), ['mcq', 'practical', 'practical']);
  assert.deepEqual(normalized.questions[0].objectiveIds, ['knowledge']);
  assert.deepEqual(normalized.questions[1].objectiveIds, ['investigation']);
});

test('publishing is blocked when allocated marks do not equal the teacher total', () => {
  assert.throws(
    () => assignments.normalizeAssessment(validAssessment({ totalMarks: 50 })),
    /Allocated marks \(20\) must equal the assessment total \(50\)/,
  );
});

test('numeric multiple-choice answer keys are corrected before publishing', () => {
  const assessment = validAssessment({
    totalMarks: 1,
    sections: [{
      id: 'math', title: 'Rounding', type: 'mcq', objectiveIds: ['knowledge'],
      items: [{ id: 'round-84', prompt: 'Round 84 to the nearest 10.', options: ['80', '84', '90', '85'], correctIndex: 2, marks: 1 }],
    }],
  });
  assert.equal(assignments.normalizeAssessment(assessment).questions[0].correctIndex, 0);
});

test('publishing rejects broken or duplicate multiple-choice content', () => {
  const badMath = validAssessment({
    totalMarks: 1,
    sections: [{
      id: 'math', title: 'Rounding', type: 'mcq', objectiveIds: ['knowledge'],
      items: [{ prompt: 'Round 84 to the nearest 10.', options: ['84', '90', '85'], correctIndex: 0, marks: 1 }],
    }],
  });
  assert.throws(() => assignments.normalizeAssessment(badMath), /calculated answer 80 is missing/);

  const placeholders = validAssessment({
    totalMarks: 1,
    sections: [{
      id: 'placeholder', title: 'Knowledge', type: 'mcq', objectiveIds: ['knowledge'],
      items: [{ prompt: 'Knowledge question 1 about forces', options: ['Correct answer', 'Plausible alternative'], correctIndex: 0, marks: 1 }],
    }],
  });
  assert.throws(() => assignments.normalizeAssessment(placeholders), /replace placeholder text/);

  const duplicateOptions = validAssessment({
    totalMarks: 1,
    sections: [{
      id: 'duplicate', title: 'Knowledge', type: 'mcq', objectiveIds: ['knowledge'],
      items: [{ prompt: 'Which statement is accurate?', options: ['The first statement', 'The first statement'], correctIndex: 0, marks: 1 }],
    }],
  });
  assert.throws(() => assignments.normalizeAssessment(duplicateOptions), /options must be different/);
});

test('publishing rejects review-required fallback prompts and marking keys', () => {
  const practical = validAssessment({
    totalMarks: 20,
    sections: [{
      id: 'practical', title: 'Practical', type: 'practical', objectiveIds: ['investigation'],
      items: [{ prompt: '[REVIEW REQUIRED] Replace this practical criterion.', marks: 20 }],
    }],
  });
  assert.throws(() => assignments.normalizeAssessment(practical), /replace placeholder text/);

  const written = validAssessment({
    totalMarks: 20,
    sections: [{
      id: 'written', title: 'Written response', type: 'short-answer', objectiveIds: ['knowledge'],
      items: [{ prompt: 'Explain the result.', answerKey: 'REVIEW REQUIRED: add a checked marking key.', marks: 20 }],
    }],
  });
  assert.throws(() => assignments.normalizeAssessment(written), /replace placeholder text/);
});

test('publishing rejects generic drafts left in an older automatic-assessment cache', () => {
  const cachedFallback = validAssessment({
    totalMarks: 20,
    sections: [{
      id: 'cached-knowledge', title: 'Knowledge check', type: 'mcq', objectiveIds: ['knowledge'],
      items: [{
        prompt: 'Item 1: Which response best demonstrates the learning goal about forces?',
        options: [
          'A correct response demonstrates: Explain how forces affect motion',
          'A response about a different skill',
          'An unrelated response',
          'No response to the learning goal',
        ],
        correctIndex: 0,
        marks: 20,
      }],
    }],
  });
  assert.throws(() => assignments.normalizeAssessment(cachedFallback), /replace placeholder text/);
});

test('published assessments retain sections and work with assignment rooms', () => {
  const record = assignments.createAssessment({
    teacherId: 'teacher-1', teacherName: 'Teacher One',
    data: validAssessment(), rosterId: 'class-1',
  });
  assert.equal(record.type, 'assessment');
  assert.equal(record.assessmentType, 'test');
  assert.equal(record.version, 1);
  assert.equal(record.totalMarks, 20);
  assert.equal(record.sections.length, 2);
  assert.equal(assignments.getRoomCode(record.roomCode), record.id);
  assert.equal(assignments.listTeacherAssignments('teacher-1')[0].sectionCount, 2);
});

test('published assessments snapshot and normalize the selected cohort', () => {
  const record = assignments.createAssessment({
    teacherId: 'teacher-cohort', data: validAssessment(), rosterId: 'class-cohort',
    rosterSnapshot: [
      { id: ' learner-1 ', name: 'Learner One' },
      { id: 'LEARNER-1', name: 'Duplicate' },
      { id: 'learner 2', name: 'Learner Two' },
    ],
  });
  assert.deepEqual(record.rosterSnapshot, [
    { id: 'LEARNER-1', name: 'Learner One' },
    { id: 'LEARNER2', name: 'Learner Two' },
  ]);
});

test('an unused older assessment can gain or change its class after publication', () => {
  const record = assignments.createAssessment({
    teacherId: 'teacher-late-class', data: validAssessment(),
  });
  assert.equal(record.rosterId, null);
  const updated = assignments.updateAssessmentRoster(record.id, 'grade-2-ict', [
    { id: ' g2-01 ', name: 'Amina Learner' },
    { id: 'G2-02', name: 'Bao Learner' },
  ]);
  assert.equal(updated.id, record.id);
  assert.equal(updated.roomCode, record.roomCode);
  assert.equal(updated.rosterId, 'grade-2-ict');
  assert.deepEqual(updated.rosterSnapshot, [
    { id: 'G2-01', name: 'Amina Learner' },
    { id: 'G2-02', name: 'Bao Learner' },
  ]);

  assignments.saveDraft(updated.id, { studentId: 'G2-01', name: 'Amina Learner', answers: { q1: 0 } });
  assert.throws(
    () => assignments.updateAssessmentRoster(updated.id, 'another-class', [{ id: 'G2-03', name: 'Chi Learner' }]),
    error => error && error.code === 'assessment_roster_locked' && /after a learner has started/i.test(error.message),
  );
});

test('another class receives an isolated run of the same assessment', () => {
  const source = assignments.createAssessment({
    teacherId: 'teacher-class-runs', teacherName: 'Teacher One', data: validAssessment(),
    rosterId: 'class-a', rosterSnapshot: [{ id: 'A-1', name: 'Learner A' }],
  });
  assignments.updateDelivery(source.id, 'start');
  assignments.saveDraft(source.id, { studentId: 'A-1', name: 'Learner A', answers: { q1: 0 } });
  const copy = assignments.copyAssessmentToRoster({
    id: source.id, teacherId: 'teacher-class-runs', teacherName: 'Teacher One',
    rosterId: 'class-b', rosterSnapshot: [{ id: 'B-1', name: 'Learner B' }],
  });
  assert.notEqual(copy.id, source.id);
  assert.notEqual(copy.roomCode, source.roomCode);
  assert.equal(copy.assessmentSeriesId, source.id);
  assert.equal(copy.copiedFromAssessmentId, source.id);
  assert.equal(copy.status, 'draft');
  assert.equal(copy.copyNeedsReview, true);
  assert.equal(assignments.assessmentContentEditable(copy), true);
  assert.equal(copy.rosterId, 'class-b');
  assert.deepEqual(copy.rosterSnapshot, [{ id: 'B-1', name: 'Learner B' }]);
  assert.equal(assignments.getDraft(copy.id, 'A-1'), null);
  assert.deepEqual(assignments.deliveryState(copy), {
    mode: 'live', phase: 'lobby', activeSectionIndex: -1, activeQuestionIndex: 0, questionSyncEnabled: false, previousPhase: null, updatedAt: copy.delivery.updatedAt,
  });
  const revised = validAssessment({
    title: 'Forces assessment for class B',
    sections: [
      {
        id: 'theory', title: 'Knowledge check', type: 'mcq', objectiveIds: ['knowledge'],
        items: [{ id: 'q1', prompt: 'Which force resists motion between two surfaces?', options: ['Friction', 'Magnetism'], correctIndex: 0, marks: 5 }],
      },
      {
        id: 'practical', title: 'Investigation', type: 'practical', objectiveIds: ['investigation'],
        items: [
          { id: 'criterion-1', prompt: 'Keeps the test conditions the same', marks: 5 },
          { id: 'criterion-2', prompt: 'Records and explains the results', marks: 10 },
        ],
      },
    ],
  });
  const publishedCopy = assignments.updateAssessmentContent(copy.id, revised, '2026-09-20T10:00');
  assert.equal(publishedCopy.status, 'published');
  assert.equal(publishedCopy.copyNeedsReview, false);
  assert.equal(publishedCopy.version, 2);
  assert.equal(publishedCopy.title, 'Forces assessment for class B');
  assert.equal(publishedCopy.content.questions[0].question, 'Which force resists motion between two surfaces?');
  assert.equal(assignments.getAssignment(source.id).title, 'Forces assessment');
  assert.equal(assignments.getAssignment(source.id).content.questions[0].question, 'Which force slows a moving object?');
  assert.equal(assignments.renameAssessmentStudent('teacher-class-runs', 'class-b', 'b-1', 'Corrected Learner B'), 1);
  assert.equal(assignments.getAssignment(copy.id).rosterSnapshot[0].name, 'Corrected Learner B');
  assert.equal(assignments.getAssignment(source.id).rosterSnapshot[0].name, 'Learner A');
  assert.throws(
    () => assignments.copyAssessmentToRoster({
      id: copy.id, teacherId: 'teacher-class-runs', rosterId: 'class-b',
      rosterSnapshot: [{ id: 'B-1', name: 'Learner B' }],
    }),
    error => error && error.code === 'assessment_class_already_assigned',
  );
});

test('an older assessment without a class can still be duplicated to a class', () => {
  const source = assignments.createAssessment({
    teacherId: 'teacher-old-test', teacherName: 'Teacher One', data: validAssessment(),
  });
  assert.equal(source.rosterId, null);
  const copy = assignments.copyAssessmentToRoster({
    id: source.id, teacherId: 'teacher-old-test', teacherName: 'Teacher One',
    rosterId: 'new-class', rosterSnapshot: [{ id: 'N-1', name: 'New Learner' }],
  });
  assert.equal(copy.status, 'draft');
  assert.equal(copy.rosterId, 'new-class');
  assert.deepEqual(copy.rosterSnapshot, [{ id: 'N-1', name: 'New Learner' }]);
  assert.equal(assignments.getAssignment(source.id).rosterId, null);
});

test('assessment questions lock as soon as a learner starts', () => {
  const record = assignments.createAssessment({
    teacherId: 'teacher-content-lock', data: validAssessment(), rosterId: 'class-lock',
    rosterSnapshot: [{ id: 'L-1', name: 'Learner One' }],
  });
  assert.equal(assignments.assessmentContentEditable(record), true);
  assignments.saveDraft(record.id, { studentId: 'L-1', name: 'Learner One', answers: { q1: 0 } });
  assert.equal(assignments.assessmentContentEditable(assignments.getAssignment(record.id)), false);
  assert.throws(
    () => assignments.updateAssessmentContent(record.id, validAssessment({ title: 'Changed too late' })),
    error => error && error.code === 'assessment_content_locked' && /after a learner has started/i.test(error.message),
  );
  assert.equal(assignments.getAssignment(record.id).title, 'Forces assessment');
});

test('project deck generation receives the canonical published assessment snapshot', () => {
  const record = assignments.createAssessment({
    teacherId: 'teacher-deck-context',
    data: validAssessment({
      title: 'Document creation project',
      subject: 'ICT',
      grade: 'Grade 2',
      assessmentType: 'project',
      deliveryMode: 'live',
      lessonWorkspaceId: 'workspace-document-project',
      unitId: 'unit-document-creation',
      unitName: 'Document creation',
    }),
  });
  const context = assignments.publishedAssessmentGenerationContext({
    assessmentId: record.id,
    teacherId: 'teacher-deck-context',
    lessonPurpose: 'project',
    subject: 'ict',
    grade: 'grade 2',
    unitId: 'unit-document-creation',
    lessonWorkspaceId: 'workspace-document-project',
  });

  assert.equal(context.assessmentPublishedId, record.id);
  assert.equal(context.assessmentDraft.title, 'Document creation project');
  assert.equal(context.assessmentDraft.sections[0].items[0].prompt, 'Which force slows a moving object?');
  assert.deepEqual(context.assessmentQuestionTypes, ['mcq', 'practical']);
  assert.deepEqual(context.assessmentPhases.map(phase => [phase.type, phase.marks]), [['mcq', 5], ['practical', 15]]);
  assert.equal(context.assessmentMcqCount, 1);
  assert.equal(context.assessmentTotalMarks, 20);

  // The returned copy cannot mutate the stored publication used by a later
  // generation request.
  context.assessmentDraft.sections[0].items[0].prompt = 'Forged browser question';
  assert.equal(assignments.getAssignment(record.id).sections[0].items[0].prompt, 'Which force slows a moving object?');
});

test('project/test deck generation rejects missing, foreign and mismatched publications', () => {
  const record = assignments.createAssessment({
    teacherId: 'teacher-gate-owner',
    data: validAssessment({ subject: 'ICT', grade: 'Grade 2', assessmentType: 'project', unitId: 'unit-1', lessonWorkspaceId: 'workspace-1' }),
  });
  const request = {
    teacherId: 'teacher-gate-owner', lessonPurpose: 'project', subject: 'ICT', grade: 'Grade 2', unitId: 'unit-1', lessonWorkspaceId: 'workspace-1',
  };

  assert.throws(
    () => assignments.publishedAssessmentGenerationContext(request),
    error => error.code === 'assessment_publish_required' && error.status === 400,
  );
  assert.throws(
    () => assignments.publishedAssessmentGenerationContext({ ...request, assessmentId: record.id, teacherId: 'another-teacher' }),
    error => error.code === 'assessment_not_owned' && error.status === 403,
  );
  for (const mismatch of [
    { lessonPurpose: 'test' },
    { subject: 'Mathematics' },
    { grade: 'Grade 6' },
    { unitId: 'another-unit' },
    { lessonWorkspaceId: 'another-workspace' },
    { lessonWorkspaceId: 'workspace 1' },
  ]) {
    assert.throws(
      () => assignments.publishedAssessmentGenerationContext({ ...request, assessmentId: record.id, ...mismatch }),
      error => error.code === 'assessment_context_mismatch' && error.status === 409,
    );
  }

  assert.throws(
    () => assignments.publishedAssessmentGenerationContext({ ...request, assessmentId: record.id, lessonWorkspaceId: undefined }),
    error => error.code === 'assessment_workspace_required' && error.status === 400,
  );
  const unbound = assignments.createAssessment({
    teacherId: 'teacher-gate-owner',
    data: validAssessment({ subject: 'ICT', grade: 'Grade 2', assessmentType: 'project', unitId: 'unit-1' }),
  });
  assert.throws(
    () => assignments.publishedAssessmentGenerationContext({ ...request, assessmentId: unbound.id }),
    error => error.code === 'assessment_workspace_missing' && error.status === 409,
  );
});

test('fully marked assessments reach teacher progress before learner release and expose objective evidence', () => {
  const record = assignments.createAssessment({
    teacherId: 'teacher-evidence',
    data: validAssessment({ lessonWorkspaceId: 'lesson-workspace-7', unitId: 'unit-forces', unitName: 'Forces and motion' }),
    cutoffAt: '2020-01-01T00:00:00.000Z',
  });
  assert.equal(assignments.isReleased(record), false, 'an expired due date must not release a test');
  assignments.saveSubmission(record.id, {
    studentId: 'student-1', name: 'Student One', answers: { q1: 0 },
    grades: {
      q1: { marksAwarded: 5, source: 'auto' },
      'criterion-1': { marksAwarded: 4, source: 'teacher' },
      'criterion-2': { marksAwarded: 0, source: 'teacher-required' },
    },
    totalMarks: 9, maxMarks: 20, submittedAt: '2026-09-10T10:00:00.000Z',
  });
  assert.deepEqual(gradebook.assignmentResultRows('teacher-evidence'), [], 'provisional marks are not exported');
  assert.deepEqual(gradebook.gatherStudentResults(['teacher-evidence'], 'student-1').rows, [], 'provisional marks do not affect summaries');
  assert.deepEqual(assignments.assessmentReleaseReadiness(record), {
    ready: false, pendingGrades: 1, submissions: 1, reason: 'Review 1 pending grade before releasing results.',
  });
  assignments.saveSubmission(record.id, {
    ...assignments.getSubmission(record.id, 'student-1'),
    grades: {
      q1: { marksAwarded: 5, source: 'auto' },
      'criterion-1': { marksAwarded: 4, source: 'teacher' },
      'criterion-2': { marksAwarded: 8, source: 'teacher' },
    },
    totalMarks: 17,
  });
  assert.equal(assignments.assessmentReleaseReadiness(record).ready, true);
  assert.deepEqual(gradebook.assignmentResultRows('teacher-evidence'), [], 'complete marks wait for teacher confirmation');
  assignments.setTeacherMarked(record.id, true);
  const provisionalRow = gradebook.assignmentResultRows('teacher-evidence')[0];
  assert.equal(provisionalRow.score, 17);
  assert.equal(provisionalRow.provisional, false);
  assert.equal(provisionalRow.learnerVisible, false);
  assert.equal(provisionalRow.status, 'marked');
  assert.equal(provisionalRow.finalisedAt, null);
  assert.equal(gradebook.gatherStudentResults(['teacher-evidence'], 'student-1').rows[0].provisional, false);
  assert.equal(assignments.releaseResults(record.id, true).status, 'finalised');
  assert.equal(assignments.isReleased(assignments.getAssignment(record.id)), true);
  const row = gradebook.assignmentResultRows('teacher-evidence')[0];
  assert.equal(row.provisional, false);
  assert.equal(row.learnerVisible, true);
  assert.equal(row.status, 'released');
  assert.equal(row.objectiveEvidence.length, 3);
  assert.equal(row.objectiveEvidence[0].objective, 'Explain how forces affect motion');
  assert.deepEqual(row.objectiveEvidence.map(evidence => evidence.source), ['auto', 'teacher', 'teacher']);
  assert.deepEqual(row.objectiveEvidence.map(evidence => evidence.teacherConfirmed), [false, true, true]);
  assert.deepEqual(row.objectiveEvidence.map(evidence => evidence.automaticallyMarked), [true, false, false]);
  assert.deepEqual(
    { lessonWorkspaceId: row.lessonWorkspaceId, unitId: row.unitId, unitName: row.unitName },
    { lessonWorkspaceId: 'lesson-workspace-7', unitId: 'unit-forces', unitName: 'Forces and motion' },
  );
  const summaryRow = gradebook.gatherStudentResults(['teacher-evidence'], 'student-1').rows[0];
  assert.equal(summaryRow.objectiveEvidence.length, 3);
  assert.deepEqual(
    { lessonWorkspaceId: summaryRow.lessonWorkspaceId, unitId: summaryRow.unitId, unitName: summaryRow.unitName },
    { lessonWorkspaceId: 'lesson-workspace-7', unitId: 'unit-forces', unitName: 'Forces and motion' },
  );
  assert.equal(row.at, row.finalisedAt, 'incremental exports use the release time');
});

test('teacher assessment list shows at-a-glance marking status', () => {
  const teacherId = 'teacher-marking-summary';
  const classRoster = roster.saveRoster(teacherId, {
    name: 'Grade 6B',
    students: [
      { id: 'learner-1', name: 'Learner One' },
      { id: 'learner-2', name: 'Learner Two' },
    ],
  });
  const record = assignments.createAssessment({
    teacherId,
    rosterId: classRoster.id,
    rosterSnapshot: classRoster.students,
    data: validAssessment(),
  });
  assert.equal(assignments.listTeacherAssignments(teacherId)[0].marking.label, 'Not submitted');

  assignments.saveSubmission(record.id, {
    studentId: 'learner-1', name: 'Learner One', answers: { q1: 0 },
    grades: {
      q1: { marksAwarded: 5, source: 'auto' },
      'criterion-1': { marksAwarded: 4, source: 'teacher' },
      'criterion-2': { marksAwarded: 8, source: 'teacher' },
    },
    totalMarks: 17, maxMarks: 20, submittedAt: '2026-09-10T10:00:00.000Z',
  });
  let summary = assignments.listTeacherAssignments(teacherId)[0].marking;
  assert.equal(summary.label, 'Still writing');
  assert.equal(summary.detail, '1/2 learners submitted. 1 missing.');

  assignments.saveSubmission(record.id, {
    studentId: 'learner-2', name: 'Learner Two', answers: { q1: 0 },
    grades: {
      q1: { marksAwarded: 5, source: 'auto' },
      'criterion-1': { marksAwarded: 4, source: 'teacher' },
      'criterion-2': { marksAwarded: 0, source: 'teacher-required' },
    },
    totalMarks: 9, maxMarks: 20, submittedAt: '2026-09-10T10:05:00.000Z',
  });
  summary = assignments.listTeacherAssignments(teacherId)[0].marking;
  assert.equal(summary.label, 'Needs marking');
  assert.equal(summary.pendingGrades, 1);

  assignments.saveSubmission(record.id, {
    ...assignments.getSubmission(record.id, 'learner-2'),
    grades: {
      q1: { marksAwarded: 5, source: 'auto' },
      'criterion-1': { marksAwarded: 4, source: 'teacher' },
      'criterion-2': { marksAwarded: 8, source: 'teacher' },
    },
  });
  summary = assignments.listTeacherAssignments(teacherId)[0].marking;
  assert.equal(summary.label, 'Marked');
  assert.match(summary.detail, /Results hidden until released/);

  assignments.releaseResults(record.id, true);
  summary = assignments.listTeacherAssignments(teacherId)[0].marking;
  assert.equal(summary.label, 'Released');
  assert.equal(summary.detail, '2/2 learners marked and visible.');
});

test('teacher marking confirmation is saved separately from result release', () => {
  const teacherId = 'teacher-marked-toggle';
  const savedRoster = roster.saveRoster(teacherId, { name: 'Grade 3A', students: [{ id: 'learner-1', name: 'Learner One' }] });
  const record = assignments.createAssessment({ teacherId, rosterId: savedRoster.id, data: validAssessment() });
  assert.equal(assignments.listTeacherAssignments(teacherId)[0].teacherMarked, false);
  const marked = assignments.setTeacherMarked(record.id, true);
  assert.equal(marked.teacherMarked, true);
  assert.ok(marked.teacherMarkedAt);
  let row = assignments.listTeacherAssignments(teacherId)[0];
  assert.equal(row.teacherMarked, true);
  assert.equal(row.teacherMarkedAt, marked.teacherMarkedAt);
  assert.equal(row.resultsReleased, false);
  assignments.setTeacherMarked(record.id, false);
  row = assignments.listTeacherAssignments(teacherId)[0];
  assert.equal(row.teacherMarked, false);
});

test('gradebook shows only teacher-confirmed assessments without counting unfinished marks', () => {
  const teacherId = 'teacher-final-progress';
  const classRoster = roster.saveRoster(teacherId, {
    name: 'Grade 6A',
    students: [{ id: 'learner-1', name: 'Learner One' }],
  });
  const record = assignments.createAssessment({
    teacherId,
    rosterId: classRoster.id,
    data: validAssessment(),
  });
  assignments.saveSubmission(record.id, {
    studentId: 'learner-1', name: 'Learner One', answers: { q1: 0 },
    grades: {
      q1: { marksAwarded: 5, source: 'auto' },
      'criterion-1': { marksAwarded: 4, source: 'teacher' },
      'criterion-2': { marksAwarded: 0, source: 'teacher-required' },
    },
    totalMarks: 9, maxMarks: 20, submittedAt: '2026-09-10T10:00:00.000Z',
  });

  let book = gradebook.buildGradebook(teacherId, classRoster.id);
  assert.equal(gradebook.listClasses(teacherId)[0].assignments, 0);
  assert.equal(book.assessments.length, 0);
  assert.equal(book.rows[0].done, 0);
  assert.equal(book.rows[0].average, null);
  assert.deepEqual(gradebook.assignmentResultRows(teacherId), []);
  assert.equal(gradebook.assignmentProgressRows(teacherId, { includePending: true })[0].status, 'awaiting-teacher-confirmation');

  // Defend the reporting boundary even if a malformed caller finalises a
  // record before all teacher-required grades have been supplied.
  assignments.releaseResults(record.id, true);
  book = gradebook.buildGradebook(teacherId, classRoster.id);
  assert.equal(book.assessments.length, 1);
  assert.equal(book.assessments[0].done, 0);
  assert.equal(book.rows[0].done, 0);
  assert.equal(book.rows[0].average, null);
  assert.deepEqual(gradebook.assignmentResultRows(teacherId), []);
  assert.deepEqual(gradebook.gatherStudentResults([teacherId], 'learner-1').rows, []);

  assignments.releaseResults(record.id, false);
  assignments.setTeacherMarked(record.id, false);
  assignments.saveSubmission(record.id, {
    ...assignments.getSubmission(record.id, 'learner-1'),
    grades: {
      q1: { marksAwarded: 5, source: 'auto' },
      'criterion-1': { marksAwarded: 4, source: 'teacher' },
      'criterion-2': { marksAwarded: 8, source: 'teacher' },
    },
    // The final projection is rebuilt from item grades, not this stale field.
    totalMarks: 0,
  });
  assert.deepEqual(gradebook.assignmentResultRows(teacherId), [], 'finished marks remain outside Marks until confirmed');
  assignments.setTeacherMarked(record.id, true);
  assert.equal(gradebook.assignmentResultRows(teacherId)[0].score, 17);
  assert.equal(gradebook.assignmentResultRows(teacherId)[0].provisional, false);
  book = gradebook.buildGradebook(teacherId, classRoster.id);
  assert.equal(book.rows[0].cells[record.id].mark, 17);
  assert.equal(book.assessments[0].provisional, false);
  assignments.releaseResults(record.id, true);

  book = gradebook.buildGradebook(teacherId, classRoster.id);
  assert.equal(book.rows[0].done, 1);
  assert.equal(book.rows[0].cells[record.id].mark, 17);
  assert.equal(book.rows[0].cells[record.id].max, 20);
  assert.equal(book.rows[0].average, 0.85);
  assert.equal(gradebook.gatherStudentResults([teacherId], 'learner-1').rows[0].mark, 17);
  assert.equal(gradebook.assignmentResultRows(teacherId)[0].score, 17);
});

test('final assessment submissions and released marks stay immutable until explicit unrelease', () => {
  const record = assignments.createAssessment({ teacherId: 'teacher-locks', data: validAssessment() });
  const submission = {
    studentId: 'learner-lock', name: 'Learner Lock', answers: { q1: 0 },
    grades: {
      q1: { marksAwarded: 5, source: 'auto' },
      'criterion-1': { marksAwarded: 5, source: 'teacher' },
      'criterion-2': { marksAwarded: 10, source: 'teacher' },
    },
    totalMarks: 20, maxMarks: 20, submittedAt: '2026-09-12T08:00:00.000Z',
  };
  assignments.saveNewSubmission(record.id, submission);
  assert.throws(
    () => assignments.saveNewSubmission(record.id, { ...submission, totalMarks: 0 }),
    error => error.code === 'assessment_already_submitted' && error.status === 409,
  );

  const finalised = assignments.releaseResults(record.id, true);
  const finalisedAt = finalised.finalisedAt;
  assert.equal(assignments.releaseResults(record.id, true).finalisedAt, finalisedAt, 'repeat release is idempotent');
  assert.throws(() => assignments.saveSubmission(record.id, { ...submission, totalMarks: 0 }), /finalised/i);
  assert.throws(() => assignments.saveDraft(record.id, { studentId: 'learner-lock', answers: { q1: 1 } }), /finalised/i);
  assert.throws(() => assignments.saveDraftGrade(record.id, { studentId: 'learner-lock', questionId: 'criterion-1', grade: { marksAwarded: 0 } }), /finalised/i);

  assignments.releaseResults(record.id, false);
  assignments.saveSubmission(record.id, { ...submission, totalMarks: 19 });
  assert.equal(assignments.getSubmission(record.id, 'learner-lock').totalMarks, 19);
});

test('legacy assignments retain their existing resubmission and post-release correction behavior', () => {
  const record = assignments.createAssignment({
    teacherId: 'teacher-legacy', type: 'quiz', subject: 'ICT', topic: 'Files', grade: 'Grade 2',
    data: { title: 'Files quiz', mcq: [{ question: 'Which button saves?', options: ['Save', 'Print'], correctIndex: 0 }] },
  });
  const base = { studentId: 'legacy-learner', name: 'Legacy Learner', answers: { q0: 0 }, grades: { q0: { marksAwarded: 1, source: 'auto' } }, totalMarks: 1, maxMarks: 1, submittedAt: '2026-09-12T08:00:00.000Z' };
  assignments.saveNewSubmission(record.id, base);
  assignments.saveNewSubmission(record.id, { ...base, totalMarks: 0 });
  assignments.releaseResults(record.id, true);
  assignments.saveSubmission(record.id, { ...base, totalMarks: 1 });
  assert.equal(assignments.getSubmission(record.id, 'legacy-learner').totalMarks, 1);
});

test('free response items require marking guidance and practical criteria do not', () => {
  const invalid = validAssessment({
    sections: [{ id: 'writing', title: 'Writing', type: 'extended-response', objectiveIds: ['knowledge'], items: [{ prompt: 'Explain your conclusion.', marks: 20 }] }],
  });
  assert.throws(() => assignments.normalizeAssessment(invalid), /marking guidance or an answer key/);

  const practical = validAssessment({
    assessmentType: 'performance',
    sections: [{ id: 'performance', title: 'Performance', type: 'practical', objectiveIds: ['investigation'], items: [{ prompt: 'Performs with control and accuracy', marks: 20 }] }],
  });
  assert.equal(assignments.normalizeAssessment(practical).questions[0].kind, 'practical');
});

test('a live assessment moves through teacher-controlled classroom phases', () => {
  const record = assignments.createAssessment({ teacherId: 'teacher-live', data: validAssessment() });
  assert.deepEqual(assignments.deliveryState(record).phase, 'lobby');
  assert.equal(assignments.updateDelivery(record.id, 'start').delivery.activeSectionIndex, 0);
  assert.equal(assignments.updateDelivery(record.id, 'pause').delivery.phase, 'paused');
  assert.equal(assignments.updateDelivery(record.id, 'resume').delivery.phase, 'open');
  assert.equal(assignments.updateDelivery(record.id, 'next').delivery.activeSectionIndex, 1);
  assert.equal(assignments.updateDelivery(record.id, 'previous').delivery.activeSectionIndex, 0);
  assignments.updateDelivery(record.id, 'next');
  assert.equal(assignments.updateDelivery(record.id, 'next').delivery.phase, 'marking');
});

test('teacher-led question sync releases one question and reports anonymous answer counts', () => {
  const record = assignments.createAssessment({ teacherId: 'teacher-question-sync', data: validAssessment({
    totalMarks: 2,
    sections: [{
      id: 'knowledge', title: 'Knowledge check', type: 'mcq', objectiveIds: ['knowledge'],
      items: [
        { id: 'q-one', prompt: 'Which object is magnetic?', options: ['Iron nail', 'Paper'], correctIndex: 0, marks: 1 },
        { id: 'q-two', prompt: 'Which material is transparent?', options: ['Clear glass', 'Wood'], correctIndex: 0, marks: 1 },
      ],
    }],
  }) });
  assignments.updateDelivery(record.id, 'start');
  assignments.updateDelivery(record.id, 'enable-question-sync');
  let current = assignments.getAssignment(record.id);
  assert.equal(current.delivery.questionSyncEnabled, true);
  assert.equal(assignments.questionAnswerProgress(current).question.id, 'q-one');

  const firstDraft = assignments.saveDraft(record.id, { studentId: 'learner-one', answers: { 'q-one': 0 } });
  assert.equal(assignments.questionAnswerProgress(current).answeredCount, 1);
  assignments.updateDelivery(record.id, 'next-question');
  current = assignments.getAssignment(record.id);
  const behind = assignments.learnerQuestionProgress(current, null, assignments.learnerSectionProgress(current, null));
  const caughtUp = assignments.learnerQuestionProgress(current, firstDraft, assignments.learnerSectionProgress(current, firstDraft));
  assert.equal(behind.question.id, 'q-one');
  assert.equal(behind.catchingUp, true);
  assert.equal(caughtUp.question.id, 'q-two');
  assert.equal(assignments.questionAnswerProgress(current).answeredCount, 0);
  assert.throws(() => assignments.updateDelivery(record.id, 'set-question', 4), /current section/);
});

test('server drafts merge answers and record readiness for the active section', () => {
  const record = assignments.createAssessment({ teacherId: 'teacher-drafts', data: validAssessment() });
  assignments.updateDelivery(record.id, 'start');
  assignments.saveDraft(record.id, { studentId: 'learner-1', name: 'Learner One', answers: { q1: 0 } });
  assignments.saveDraft(record.id, { studentId: 'learner-1', answers: {}, completedSectionId: 'theory' });
  assert.deepEqual(assignments.getDraft(record.id, 'LEARNER-1').answers, { q1: 0 });
  assert.equal(assignments.draftProgress(assignments.getAssignment(record.id)).readyCount, 1);
  assert.equal(assignments.listTeacherAssignments('teacher-drafts').length, 1, 'draft files never appear as assignments');
});

test('unfinished learners remain on their earliest released section until they catch up', () => {
  const record = assignments.createAssessment({ teacherId: 'teacher-catch-up', data: validAssessment() });
  assignments.updateDelivery(record.id, 'start');
  assignments.updateDelivery(record.id, 'next');
  const advanced = assignments.getAssignment(record.id);
  const slow = assignments.learnerSectionProgress(advanced, null);
  assert.equal(slow.section.id, 'theory');
  assert.equal(slow.index, 0);
  assert.equal(slow.catchingUp, true);

  const firstComplete = assignments.saveDraft(record.id, {
    studentId: 'learner-slow', name: 'Learner Slow', answers: { q1: 0 }, completedSectionId: 'theory',
  });
  const caughtUp = assignments.learnerSectionProgress(advanced, firstComplete);
  assert.equal(caughtUp.section.id, 'practical');
  assert.equal(caughtUp.index, 1);
  assert.equal(caughtUp.catchingUp, false);

  assignments.updateDelivery(record.id, 'next');
  const marking = assignments.getAssignment(record.id);
  const stillWorking = assignments.learnerSectionProgress(marking, firstComplete);
  assert.equal(stillWorking.section.id, 'practical');
  assert.equal(stillWorking.catchingUp, true);
  const finished = assignments.saveDraft(record.id, { studentId: 'learner-slow', completedSectionId: 'practical' });
  assert.equal(assignments.learnerSectionProgress(marking, finished).section, null);
  assert.equal(assignments.learnerSectionProgress(marking, finished).completed, true);
});

test('assessment answers reject malformed or incomplete knowledge responses but allow practical observation', () => {
  const questions = assignments.normalizeAssessment(validAssessment()).questions;
  assert.deepEqual(assignments.sanitizeLearnerAnswers(questions, {
    q1: '0', 'criterion-1': 'forged practical response', unknown: 'ignore me',
  }), { q1: 0 });
  assert.deepEqual(assignments.sanitizeLearnerAnswers(questions, { q1: '', }), {});
  assert.deepEqual(assignments.sanitizeLearnerAnswers(questions, { q1: 9 }), {});
  assert.deepEqual(assignments.incompleteAssessmentAnswers(questions, { q1: 0 }), []);
  assert.deepEqual(assignments.incompleteAssessmentAnswers(questions, {}).map(question => question.id), ['q1']);

  const written = assignments.normalizeAssessment(validAssessment({
    totalMarks: 20,
    sections: [{ id: 'written', title: 'Written', type: 'short-answer', objectiveIds: ['knowledge'], items: [{ id: 'written-1', prompt: 'Explain friction.', answerKey: 'Friction opposes motion.', marks: 20 }] }],
  })).questions;
  assert.deepEqual(assignments.incompleteAssessmentAnswers(written, { 'written-1': '   ' }).map(question => question.id), ['written-1']);
  assert.deepEqual(assignments.incompleteAssessmentAnswers(written, { 'written-1': 'It opposes motion.' }), []);
});

test('teachers can record practical evidence before submission and release waits for the full roster', () => {
  const teacherId = 'teacher-live-observation';
  const classRoster = roster.saveRoster(teacherId, {
    name: 'Grade 6B',
    students: [{ id: 'student-one', name: 'Student One' }, { id: 'student-two', name: 'Student Two' }],
  });
  const record = assignments.createAssessment({ teacherId, rosterId: classRoster.id, data: validAssessment() });
  assignments.saveDraftGrade(record.id, {
    studentId: 'student-one', name: 'Student One', questionId: 'criterion-1',
    grade: { marksAwarded: 4, verdict: 'partial', rationale: 'Observed in class.', source: 'teacher' },
  });
  assert.equal(assignments.getDraft(record.id, 'STUDENT-ONE').observationGrades['criterion-1'].marksAwarded, 4);

  assignments.saveSubmission(record.id, {
    studentId: 'student-one', name: 'Student One', answers: { q1: 0 },
    grades: {
      q1: { marksAwarded: 5, source: 'auto' },
      'criterion-1': { marksAwarded: 4, source: 'teacher' },
      'criterion-2': { marksAwarded: 10, source: 'teacher' },
    },
    totalMarks: 19, maxMarks: 20, submittedAt: '2026-09-11T01:00:00.000Z',
  });
  const readiness = assignments.assessmentReleaseReadiness(record, classRoster.students.map(student => student.id));
  assert.equal(readiness.ready, false);
  assert.equal(readiness.missingStudents, 1);
  assert.deepEqual(readiness.missingStudentIds, ['STUDENT-TWO']);
  assert.match(readiness.reason, /not submitted/i);
});

test('self-paced assessments open all sections without a live lobby', () => {
  const record = assignments.createAssessment({ teacherId: 'teacher-self-paced', data: validAssessment({ deliveryMode: 'self-paced' }) });
  assert.deepEqual(assignments.deliveryState(record), {
    mode: 'self-paced', phase: 'open', activeSectionIndex: null, previousPhase: null, updatedAt: record.delivery.updatedAt,
  });
  assert.throws(() => assignments.updateDelivery(record.id, 'start'), /self-paced/);
});

test('test presentation slides never expose questions, options, or answers', () => {
  const record = assignments.createAssessment({ teacherId: 'teacher-present-test', data: validAssessment({
    title: 'PRIVATE TEST QUESTION in the title',
    instructions: 'HIDDEN OVERALL INSTRUCTION: the correct answer is Friction.',
    sections: [
      {
        id: 'theory', title: 'HIDDEN SECTION TITLE: Which force?', type: 'mcq', objectiveIds: ['knowledge'],
        instructions: 'HIDDEN SECTION HINT: remember the rough surface.',
        items: [
          { id: 'q1', prompt: 'Which force slows a moving object?', options: ['Friction', 'Gravity'], correctIndex: 0, marks: 5 },
        ],
      },
      {
        id: 'practical', title: 'Investigation answer: clamp the ramp', type: 'practical', objectiveIds: ['investigation'],
        instructions: 'HIDDEN ASSESSED PROCEDURE: place the clamp at 10 cm.',
        items: [
          { id: 'criterion-1', prompt: 'Controls the variables', marks: 5 },
          { id: 'criterion-2', prompt: 'Records and explains the results', marks: 10 },
        ],
      },
    ],
  }) });
  const text = JSON.stringify(assignments.presentationSlides(record));
  assert.doesNotMatch(text, /Which force slows/);
  assert.doesNotMatch(text, /Friction/);
  assert.doesNotMatch(text, /Controls the variables/);
  assert.doesNotMatch(text, /PRIVATE TEST QUESTION|HIDDEN OVERALL|HIDDEN SECTION|HIDDEN ASSESSED|clamp the ramp/);
  assert.match(text, /Test overview/);
  assert.match(text, /independently in LessonScope/);
});

test('project presentation keeps marked MCQs private and makes practical directions shortcut-safe', () => {
  const project = validAssessment({
    assessmentType: 'project', totalMarks: 20,
    instructions: 'Use Ctrl+C, save with Ctrl + S, undo with Control-Z, and use Ctrl Shift P only when instructed.',
    sections: [
      {
        id: 'knowledge', title: 'Private knowledge question', type: 'mcq', objectiveIds: ['knowledge'],
        instructions: 'HIDDEN MCQ HINT',
        items: [{ id: 'q1', prompt: 'SECRET PROJECT MCQ PROMPT', options: ['SECRET CORRECT OPTION', 'Other'], correctIndex: 0, marks: 1 }],
      },
      {
        id: 'writing', title: 'Create with Cmd + Z, then save with ⌘S', type: 'practical', objectiveIds: ['knowledge'],
        instructions: 'Write in your own words, then paste with Control V and redo with Command Y.',
        items: [{ id: 'explanation', prompt: 'Formats the letter accurately without help', marks: 9 }],
      },
      {
        id: 'reflection', title: 'Written response', type: 'short-answer', objectiveIds: ['knowledge'],
        instructions: 'Complete the written response privately in LessonScope.',
        items: [{ id: 'written', prompt: 'PRIVATE WRITTEN PROJECT PROMPT', answerKey: 'SECRET MARKING ANSWER', marks: 10 }],
      },
    ],
  });
  const record = assignments.createAssessment({ teacherId: 'teacher-present-project', data: project });
  const text = JSON.stringify(assignments.presentationSlides(record));
  assert.match(text, /Write in your own words/);
  assert.match(text, /paste using the keyboard/i);
  assert.match(text, /save using the keyboard|undo using the keyboard|redo using the keyboard|the keyboard command/i);
  assert.doesNotMatch(text, /SECRET PROJECT MCQ PROMPT|SECRET CORRECT OPTION|HIDDEN MCQ HINT/);
  assert.doesNotMatch(text, /Formats the letter accurately without help/);
  assert.doesNotMatch(text, /PRIVATE WRITTEN PROJECT PROMPT/);
  assert.doesNotMatch(text, /(?:Ctrl|Control|Cmd|Command)(?:\s*\+\s*|\s*-\s*|\s+)(?:(?:Shift|Alt|Option)(?:\s*\+\s*|\s*-\s*|\s+))*[A-Z0-9]\b|⌘\s*(?:\+|-)?\s*[A-Z0-9]/i);
  assert.doesNotMatch(text, /SECRET MARKING ANSWER/);
});

test('assignment evidence remains scoped to its selected roster when a learner is in two classes', () => {
  const teacherId = 'teacher-two-rosters';
  const classA = roster.saveRoster(teacherId, { name: 'Class A', students: [{ id: 'SHARED-1', name: 'Shared Learner' }] });
  const classB = roster.saveRoster(teacherId, { name: 'Class B', students: [{ id: 'SHARED-1', name: 'Shared Learner' }] });
  const publish = classRoster => assignments.createAssessment({ teacherId, data: validAssessment(), rosterId: classRoster.id, rosterSnapshot: classRoster.students });
  const submitAndRelease = record => {
    assignments.saveNewSubmission(record.id, {
      studentId: 'SHARED-1', name: 'Shared Learner', answers: { q1: 0 },
      grades: { q1: { marksAwarded: 5, source: 'auto' }, 'criterion-1': { marksAwarded: 5, source: 'teacher' }, 'criterion-2': { marksAwarded: 10, source: 'teacher' } },
      totalMarks: 20, maxMarks: 20, submittedAt: '2026-09-12T08:00:00.000Z',
    });
    assignments.releaseResults(record.id, true);
  };
  const assessmentA = publish(classA);
  const assessmentB = publish(classB);
  submitAndRelease(assessmentA);
  submitAndRelease(assessmentB);
  const rows = gradebook.assignmentResultRows(teacherId);
  assert.equal(rows.length, 2, 'the teacher owns evidence in both classes');
  assert.deepEqual(
    assignments.filterAssignmentEvidenceForRoster(rows, 'class-a').map(row => row.assignmentId),
    [],
    'invented roster ids match nothing',
  );
  assert.deepEqual(
    assignments.filterAssignmentEvidenceForRoster(rows, classA.id).map(row => row.assignmentId),
    [assessmentA.id],
  );
  const serverSource = fs.readFileSync(path.join(__dirname, '..', 'image-server.js'), 'utf8');
  assert.match(serverSource, /filterAssignmentEvidenceForRoster\(gradebook\.assignmentResultRows\(foundTeacherId\), foundRoster\.id\)/);
});

test('school capture persists independently of release and resets when marking is cleared', () => {
  const teacherId = 'school-capture-toggle';
  const savedRoster = roster.saveRoster(teacherId, { name: 'Grade 3A', students: [{ id: 'learner-1', name: 'Learner One' }] });
  const record = assignments.createAssessment({ teacherId, rosterId: savedRoster.id, data: validAssessment() });
  assert.throws(() => assignments.setSchoolSystemCaptured(record.id, true), /Marked by teacher/);
  assignments.setTeacherMarked(record.id, true);
  assignments.setSchoolSystemCaptured(record.id, true);
  let row = assignments.listTeacherAssignments(teacherId)[0];
  assert.equal(row.schoolSystemCaptured, true);
  assert.ok(row.schoolSystemCapturedAt);
  assert.equal(row.resultsReleased, false);
  assignments.setSchoolSystemCaptured(record.id, false);
  assert.equal(assignments.getAssignment(record.id).teacherMarked, true);
  assert.equal(assignments.getAssignment(record.id).schoolSystemCapturedAt, null);
  assignments.setSchoolSystemCaptured(record.id, true);
  assignments.setTeacherMarked(record.id, false);
  row = assignments.listTeacherAssignments(teacherId)[0];
  assert.equal(row.schoolSystemCaptured, false);
  assert.equal(row.schoolSystemCapturedAt, null);
});

test('makeup access resumes a saved attempt and expires without reopening the original lesson', () => {
  const record = assignments.createAssessment({
    teacherId:'makeup-owner', rosterId:'makeup-class', oneLesson:true,
    rosterSnapshot:[{id:'RESUME',name:'Resume'},{id:'OTHER',name:'Other'}],
    data: require('../activity-templates/codequest-first-project')
  });
  const start = Date.UTC(2026, 11, 7, 8);
  const original = assignments.manageLesson(record.id, 'open', 5, [], start);
  assignments.checkLessonAccess(original, 'RESUME', true, start);
  const end = start + 300000;
  const makeup = assignments.openMakeupWindow(record.id, 5, ['RESUME'], end);
  assert.equal(makeup.lessonPolicy.windows[0].endsAt, end);
  assert.doesNotThrow(() => assignments.checkLessonAccess(makeup, 'RESUME', true, end));
  assert.throws(() => assignments.checkLessonAccess(makeup, 'OTHER', true, end), {code:'assessment_lesson_unavailable'});
  assert.throws(() => assignments.checkLessonAccess(makeup, 'RESUME', false, end + 300000), {code:'assessment_lesson_unavailable'});
});

test('delete retires only the owned empty task and protects saved learner work', () => {
  const data = require('../activity-templates/codequest-first-project');
  const create = () => assignments.createAssessment({ teacherId: 'delete-owner', data });
  const empty = create();
  const submitted = create();
  const inProgress = create();
  assignments.saveSubmission(submitted.id, { studentId: 'DEMO-1', answers: {} });
  assignments.saveDraft(inProgress.id, { studentId: 'DEMO-2', answers: { first: 'saved work' } });

  assert.equal(assignments.deleteEmptyAssignment(empty.id, 'different-teacher'), false);
  assert.throws(() => assignments.deleteEmptyAssignment(submitted.id, 'delete-owner'), /saved learner work/);
  assert.throws(() => assignments.deleteEmptyAssignment(inProgress.id, 'delete-owner'), /saved learner work/);
  assert.equal(assignments.deleteEmptyAssignment(empty.id, 'delete-owner'), true);
  assert.equal(assignments.getAssignment(empty.id), null);
  assert.equal(assignments.getRoomCode(empty.roomCode), null);
  assert.equal(assignments.getRoomCode(submitted.roomCode), submitted.id);
  assert.deepEqual(assignments.listTeacherAssignments('delete-owner').map(task => task.id).sort(),
    [submitted.id, inProgress.id].sort());
  assert.throws(() => assignments.saveSubmission(empty.id, { studentId: 'LATE' }), /Assignment not found/);
});
