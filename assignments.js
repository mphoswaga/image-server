// Persistent online assignments (worksheet/exit-ticket/quiz sent to students to
// complete online) — parallel to games.js but for lesson-pack content instead
// of MCQ-only games. Free-text answers get graded by AI against the teacher's
// answer key; a TEACHER-CONFIRMED verdict is cached per question so a later
// student's exact rephrasing doesn't need a fresh AI call — but an unconfirmed
// AI verdict is never reused on its own, so a bad guess can't silently repeat.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DATA_DIR, writeJsonAtomic } = require('./storage');
const { repairMathQuestion } = require('./math-question-validator');
const { assessmentDraftContentIssues } = require('./assessment-draft');
const assessmentCodeQuest = require('./assessment-codequest');
const assessmentDataTable = require('./assessment-data-table');
const practicalEvidence = require('./assessment-practical-evidence');

const DIR = path.join(DATA_DIR, 'assignments');
const ROOMS_PATH = path.join(DIR, '_rooms.json');
const recPath = id => path.join(DIR, `${id}.json`);
const subsPath = id => path.join(DIR, `${id}.submissions.json`);
const draftsPath = id => path.join(DIR, `${id}.drafts.json`);
const verdictsPath = id => path.join(DIR, `${id}.verdicts.json`);
const isAssignmentFile = f => f.endsWith('.json') && !f.endsWith('.submissions.json') && !f.endsWith('.drafts.json') && !f.endsWith('.verdicts.json') && f !== '_rooms.json';
const normalizeStudentId = value => String(value || '').trim().replace(/\s+/g, '').toUpperCase();

// 6-char room code using unambiguous chars (no 0/O/1/I/L) — same alphabet as games.js.
const ROOM_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
function genRoomCode() {
  let code = '';
  const bytes = crypto.randomBytes(6);
  for (const b of bytes) code += ROOM_CHARS[b % ROOM_CHARS.length];
  return code;
}

function loadRooms() {
  try { return JSON.parse(fs.readFileSync(ROOMS_PATH, 'utf8')); } catch { return {}; }
}
function saveRooms(rooms) {
  fs.mkdirSync(DIR, { recursive: true });
  writeJsonAtomic(ROOMS_PATH, rooms);
}
function getRoomCode(code) {
  if (!code) return null;
  const rooms = loadRooms();
  const id = rooms[String(code).toUpperCase()];
  return id && getAssignment(id) ? id : null;
}

// Give every question a stable ID + explicit marks + answerKey, regardless of
// pack type, so submissions/grading/verdicts can all key off `questionId`
// instead of array position (which would break if a teacher edits the pack).
function normalizeContent(data, type) {
  let n = 0;
  const nextId = () => `q${n++}`;
  if (type === 'worksheet') {
    const answerKey = data.answerKey || [];
    const questions = (data.questions || []).map((q, i) => ({ id: nextId(), question: q, kind: 'text', marks: 1, answerKey: answerKey[i] || '' }));
    const challenge = data.challenge
      ? { id: nextId(), question: data.challenge, kind: 'text', marks: 2, answerKey: answerKey[(data.questions || []).length] || '' }
      : null;
    return { title: data.title, instructions: data.focus || '', questions: challenge ? [...questions, challenge] : questions };
  }
  if (type === 'exit-ticket') {
    const answerKey = data.answerKey || [];
    const questions = (data.questions || []).map((q, i) => ({ id: nextId(), question: q, kind: 'text', marks: 1, answerKey: answerKey[i] || '' }));
    return { title: data.title, instructions: '', questions };
  }
  // quiz — mcq is already auto-gradable (has correctIndex); shortAnswer already has marks.
  const mcq = (data.mcq || []).map(q => ({ id: nextId(), question: q.question, kind: 'mcq', options: q.options, correctIndex: q.correctIndex, marks: 1 }));
  const shortAnswer = (data.shortAnswer || []).map(q => ({ id: nextId(), question: q.question, kind: 'text', marks: q.marks || 1, answerKey: q.answer || '' }));
  return { title: data.title, instructions: data.instructions || '', questions: [...mcq, ...shortAnswer] };
}

const ASSESSMENT_TYPES = new Set(['quiz', 'test', 'project', 'practical', 'performance', 'oral', 'portfolio', 'custom']);
const SECTION_TYPES = new Set(['mcq', 'short-answer', 'extended-response', 'practical']);

function cleanText(value, max = 500) {
  return String(value == null ? '' : value).trim().slice(0, max);
}

// A test/project is stored beside existing assignments so it immediately uses
// the proven room-code, roster, submission, release, and gradebook paths. The
// section model remains intact on the record; content.questions is a flattened
// compatibility view used by the existing marking and student infrastructure.
function normalizeAssessment(data) {
  if (!data || typeof data !== 'object') throw new Error('Assessment details are required.');
  const title = cleanText(data.title, 160);
  const subject = cleanText(data.subject, 100);
  const grade = cleanText(data.grade, 60);
  const assessmentType = cleanText(data.assessmentType, 30).toLowerCase();
  const deliveryMode = cleanText(data.deliveryMode, 30).toLowerCase() || 'live';
  const totalMarks = Number(data.totalMarks);
  if (!title) throw new Error('Enter an assessment title.');
  if (!subject) throw new Error('Enter a subject.');
  if (!grade) throw new Error('Enter a grade or year group.');
  if (!ASSESSMENT_TYPES.has(assessmentType)) throw new Error('Choose a valid assessment type.');
  if (!['live', 'self-paced', 'manual'].includes(deliveryMode)) throw new Error('Choose live classroom, self-paced, or teacher marking.');
  if (!Number.isInteger(totalMarks) || totalMarks < 1 || totalMarks > 1000) throw new Error('Total marks must be a whole number from 1 to 1000.');

  const objectives = [];
  const objectiveIds = new Set();
  for (const [index, raw] of (Array.isArray(data.objectives) ? data.objectives : []).entries()) {
    const text = cleanText(typeof raw === 'string' ? raw : raw && raw.text, 500);
    if (!text) continue;
    const proposed = cleanText(raw && raw.id, 80) || `objective-${index + 1}`;
    let id = proposed.replace(/[^a-zA-Z0-9_-]/g, '-');
    while (objectiveIds.has(id)) id += '-2';
    objectiveIds.add(id);
    objectives.push({ id, text });
  }
  if (!objectives.length) throw new Error('Add at least one learning objective or skill.');

  const sections = [];
  const questions = [];
  const sectionIds = new Set();
  const questionIds = new Set();
  const rawSections = Array.isArray(data.sections) ? data.sections : [];
  if (!rawSections.length) throw new Error('Add at least one assessment section.');
  for (const [sectionIndex, rawSection] of rawSections.entries()) {
    const type = cleanText(rawSection && rawSection.type, 40).toLowerCase();
    if (deliveryMode === 'manual' && type !== 'practical') throw new Error('Teacher marking requires practical tasks.');
    if (!SECTION_TYPES.has(type)) throw new Error(`Section ${sectionIndex + 1} has an unsupported type.`);
    const title = cleanText(rawSection && rawSection.title, 120) || `Section ${sectionIndex + 1}`;
    const instructions = cleanText(rawSection && rawSection.instructions, 2000);
    let id = cleanText(rawSection && rawSection.id, 80).replace(/[^a-zA-Z0-9_-]/g, '-') || `section-${sectionIndex + 1}`;
    while (sectionIds.has(id)) id += '-2';
    sectionIds.add(id);
    const inheritedObjectives = (Array.isArray(rawSection.objectiveIds) ? rawSection.objectiveIds : [])
      .map(x => cleanText(x, 80)).filter(x => objectiveIds.has(x));
    if (!inheritedObjectives.length) throw new Error(`${title}: connect at least one learning objective or skill.`);
    const items = [];
    for (const [itemIndex, rawItem] of (Array.isArray(rawSection.items) ? rawSection.items : []).entries()) {
      const prompt = cleanText(rawItem && (rawItem.prompt || rawItem.question), 2000);
      const marks = Number(rawItem && rawItem.marks);
      if (!prompt) throw new Error(`${title}, item ${itemIndex + 1}: enter a question or criterion.`);
      if (/\[REVIEW REQUIRED\]|^\s*REVIEW REQUIRED:/i.test(prompt)
        || /\[REVIEW REQUIRED\]|^\s*REVIEW REQUIRED:/i.test(cleanText(rawItem && rawItem.answerKey, 4000))) {
        throw new Error(`${title}, item ${itemIndex + 1}: replace placeholder text with a real, checked question, criterion, and answer.`);
      }
      if (!Number.isInteger(marks) || marks < 1 || marks > 1000) throw new Error(`${title}, item ${itemIndex + 1}: marks must be a positive whole number.`);
      let itemId = cleanText(rawItem && rawItem.id, 80).replace(/[^a-zA-Z0-9_-]/g, '-') || `${id}-item-${itemIndex + 1}`;
      while (questionIds.has(itemId)) itemId += '-2';
      questionIds.add(itemId);
      const refs = (Array.isArray(rawItem && rawItem.objectiveIds) ? rawItem.objectiveIds : inheritedObjectives)
        .map(x => cleanText(x, 80)).filter(x => objectiveIds.has(x));
      const explicitlyUnaligned = deliveryMode === 'manual' && Array.isArray(rawItem.objectiveIds) && !rawItem.objectiveIds.length;
      const objectiveRefs = refs.length || explicitlyUnaligned ? [...new Set(refs)] : [...inheritedObjectives];
      const item = { id: itemId, prompt, marks, objectiveIds: objectiveRefs };
      const question = { id: itemId, question: prompt, marks, sectionId: id, sectionTitle: title, sectionInstructions: instructions, sectionType: type, objectiveIds: objectiveRefs };
      if (type === 'mcq') {
        const options = (Array.isArray(rawItem.options) ? rawItem.options : []).map(x => cleanText(x, 500)).filter(Boolean);
        const correctIndex = Number(rawItem.correctIndex);
        if (options.length < 2) throw new Error(`${title}, item ${itemIndex + 1}: add at least two answer options.`);
        if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) throw new Error(`${title}, item ${itemIndex + 1}: choose the correct answer.`);
        const uniqueOptions = new Set(options.map(option => option.toLowerCase().replace(/\s+/g, ' ').trim()));
        if (uniqueOptions.size !== options.length) throw new Error(`${title}, item ${itemIndex + 1}: answer options must be different.`);
        if (/^(?:correct answer|plausible alternative|option [a-f])$/i.test(options[correctIndex])
          || /^(?:knowledge|multiple[- ]choice) question \d+ about\b/i.test(prompt)) {
          throw new Error(`${title}, item ${itemIndex + 1}: replace placeholder text with a real, checked question and answer.`);
        }
        const checked = repairMathQuestion({ question: prompt, options, correctIndex });
        if (checked.issue) throw new Error(`${title}, item ${itemIndex + 1}: check the mathematics answer key; ${checked.issue}.`);
        Object.assign(item, { options, correctIndex: checked.question.correctIndex });
        Object.assign(question, { kind: 'mcq', options, correctIndex: checked.question.correctIndex });
      } else if (type === 'practical') {
        if (rawItem.activity && deliveryMode === 'manual') throw new Error('Use observable criteria for teacher marking.');
        if (rawItem.activity) {
          const isTable = assessmentDataTable.isTable(rawItem.activity);
          item.activity = (isTable ? assessmentDataTable : assessmentCodeQuest).normalize(rawItem.activity, marks);
          Object.assign(question, { kind: isTable ? 'data-table' : 'codequest', activity: item.activity });
        } else question.kind = 'practical';
      } else {
        const answerKey = cleanText(rawItem.answerKey, 4000);
        if (!answerKey) throw new Error(`${title}, item ${itemIndex + 1}: add marking guidance or an answer key.`);
        item.answerKey = answerKey;
        Object.assign(question, { kind: type === 'extended-response' ? 'extended' : 'text', answerKey });
      }
      items.push(item);
      questions.push(question);
    }
    if (!items.length) throw new Error(`${title}: add at least one question or criterion.`);
    sections.push({ id, title, type, instructions, objectiveIds: inheritedObjectives, marks: items.reduce((sum, item) => sum + item.marks, 0), items });
  }
  const seenPrompts = new Set();
  for (const question of questions) {
    const normalizedPrompt = question.question.toLowerCase().replace(/\s+/g, ' ').trim();
    if (seenPrompts.has(normalizedPrompt)) throw new Error('Every assessment question or practical criterion must be unique.');
    seenPrompts.add(normalizedPrompt);
  }
  const contentIssues = assessmentDraftContentIssues({ sections: rawSections });
  if (contentIssues.length) {
    throw new Error(`Assessment: replace placeholder text with real, checked questions, criteria, options and answers (${contentIssues.join('; ')}).`);
  }
  const allocatedMarks = questions.reduce((sum, q) => sum + q.marks, 0);
  if (allocatedMarks !== totalMarks) throw new Error(`Allocated marks (${allocatedMarks}) must equal the assessment total (${totalMarks}).`);
  return {
    title, subject, grade, assessmentType, deliveryMode, totalMarks, objectives, sections, questions,
    ...(Number.isInteger(data.suggestedMinutes) && data.suggestedMinutes >= 5 && data.suggestedMinutes <= 120 ? {suggestedMinutes:data.suggestedMinutes} : {}),
    instructions: cleanText(data.instructions, 2000),
    lessonWorkspaceId: cleanText(data.lessonWorkspaceId, 120) || null,
    unitId: cleanText(data.unitId, 120) || null,
    unitName: cleanText(data.unitName, 240) || null,
  };
}

function normalizeRosterSnapshot(students) {
  const seen = new Set();
  const snapshot = [];
  for (const student of (Array.isArray(students) ? students : [])) {
    const id = normalizeStudentId(student && (student.id || student.studentId));
    if (!id || seen.has(id)) continue;
    seen.add(id);
    snapshot.push({ id, name: cleanText(student && student.name, 160) || id });
  }
  return snapshot;
}

function createAssessment({ teacherId, teacherName, data, rosterId, rosterSnapshot, cutoffAt, activityTemplate, oneLesson = false, lessonPlan = null }) {
  fs.mkdirSync(DIR, { recursive: true });
  const normalized = normalizeAssessment(data);
  const id = crypto.randomUUID().slice(0, 8);
  const roomCode = normalized.deliveryMode === 'manual' ? null : genRoomCode();
  const rec = {
    id, teacherId, teacherName: teacherName || '', type: 'assessment',
    assessmentType: normalized.assessmentType, title: normalized.title,
    subject: normalized.subject, topic: normalized.title, grade: normalized.grade,
    totalMarks: normalized.totalMarks, objectives: normalized.objectives,
    sections: normalized.sections, version: 1, status: activityTemplate ? 'draft' : 'published',
    ...(activityTemplate ? { activityTemplate } : {}),
    ...(oneLesson ? { lessonPolicy: { mode: 'one-lesson', windows: [], attempts: [], ...(normalized.suggestedMinutes ? {suggestedMinutes:normalized.suggestedMinutes} : {}), ...(lessonPlan ? { plan: lessonPlan } : {}) } } : {}),
    lessonWorkspaceId: normalized.lessonWorkspaceId,
    unitId: normalized.unitId,
    unitName: normalized.unitName,
    delivery: normalized.deliveryMode === 'live'
      ? { mode: 'live', phase: 'lobby', activeSectionIndex: -1, activeQuestionIndex: 0, questionSyncEnabled: false, previousPhase: null, updatedAt: new Date().toISOString() }
      : { mode: normalized.deliveryMode, phase: 'open', activeSectionIndex: null, previousPhase: null, updatedAt: new Date().toISOString() },
    roomCode, rosterId: rosterId || null, cutoffAt: cutoffAt || null,
    rosterSnapshot: Array.isArray(rosterSnapshot) ? normalizeRosterSnapshot(rosterSnapshot) : null,
    teacherMarked: false,
    resultsReleased: false,
    content: { title: normalized.title, instructions: normalized.instructions, questions: normalized.questions },
    createdAt: new Date().toISOString(),
  };
  writeJsonAtomic(recPath(id), rec);
  if (roomCode) {
    const rooms = loadRooms();
    rooms[roomCode] = id;
    saveRooms(rooms);
  }
  return rec;
}

function copyAssessmentToRoster({ id, teacherId, teacherName, rosterId, rosterSnapshot, cutoffAt }) {
  const source = getAssignment(id);
  if (!source || source.type !== 'assessment') return null;
  if (source.teacherId !== teacherId) {
    const error = new Error('Not your assessment.');
    error.status = 403;
    error.code = 'assessment_not_owned';
    throw error;
  }
  const targetRosterId = cleanText(rosterId, 160);
  const targetSnapshot = normalizeRosterSnapshot(rosterSnapshot);
  if (!targetRosterId || !targetSnapshot.length) {
    throw assessmentStateError('Choose a class with at least one learner.', 'assessment_roster_required');
  }
  const seriesId = source.assessmentSeriesId || source.id;
  const alreadyAssigned = listTeacherAssignments(teacherId).some(summary => {
    if (summary.type !== 'assessment' || summary.rosterId !== targetRosterId) return false;
    return summary.id === seriesId || summary.assessmentSeriesId === seriesId;
  });
  if (alreadyAssigned) {
    throw assessmentStateError('This assessment has already been given to that class.', 'assessment_class_already_assigned');
  }
  const copied = createAssessment({
    teacherId,
    teacherName: teacherName || source.teacherName,
    rosterId: targetRosterId,
    rosterSnapshot: targetSnapshot,
    cutoffAt: cutoffAt === undefined ? source.cutoffAt : cutoffAt,
    data: {
      title: source.title,
      subject: source.subject,
      grade: source.grade,
      assessmentType: source.assessmentType,
      deliveryMode: deliveryState(source).mode,
      totalMarks: source.totalMarks,
      objectives: source.objectives,
      instructions: source.content && source.content.instructions,
      sections: source.sections,
      lessonWorkspaceId: source.lessonWorkspaceId,
      unitId: source.unitId,
      unitName: source.unitName,
    },
  });
  copied.assessmentSeriesId = seriesId;
  copied.copiedFromAssessmentId = source.id;
  copied.classRunCreatedAt = new Date().toISOString();
  // A duplicated class run is private until the teacher has reviewed it. This
  // gives the teacher a safe place to adapt questions for the next class
  // without changing the original run or briefly exposing the old questions.
  copied.status = 'draft';
  copied.copyNeedsReview = true;
  writeJsonAtomic(recPath(copied.id), copied);
  return copied;
}

function createAssignment({ teacherId, teacherName, type, subject, topic, grade, data, rosterId, cutoffAt }) {
  fs.mkdirSync(DIR, { recursive: true });
  const id = crypto.randomUUID().slice(0, 8); // short + shareable, same convention as games
  const roomCode = genRoomCode();
  const content = normalizeContent(data, type);
  const rec = {
    id, teacherId, teacherName: teacherName || '',
    type, title: content.title || topic, subject, topic, grade,
    roomCode, rosterId: rosterId || null, cutoffAt: cutoffAt || null,
    resultsReleased: false, // students see their own answers immediately, but
                             // marks/verdicts only once released or overdue
    content,
    createdAt: new Date().toISOString(),
  };
  writeJsonAtomic(recPath(id), rec);
  const rooms = loadRooms();
  rooms[roomCode] = id;
  saveRooms(rooms);
  return rec;
}

// Opt-in owner migration of legacy quizzes onto the shared assessment runtime.
// Keep all identity keys and learner-work files intact, including in-progress answers.
function enableQuizAssessmentControls(id, teacherId, rosterSnapshot=[]) {
  const rec=getAssignment(id);
  if(!rec||rec.teacherId!==teacherId)throw assessmentStateError('Quiz not found.','quiz_not_owned');
  if(rec.type==='assessment')return rec;
  if(rec.type!=='quiz')throw assessmentStateError('Only quizzes support this upgrade.','quiz_controls_unsupported');
  const original=JSON.parse(JSON.stringify(rec));
  const questions=rec.content?.questions||[];
  if(!questions.length)throw assessmentStateError('This quiz has no questions.','quiz_empty');
  const objective={id:'quiz-objective',text:'Demonstrate understanding of '+(rec.topic||rec.title||'the quiz topic')};
  const sections=[];
  // Keep original question order even when old quizzes mix question types.
  for(const q of questions){
    const type=q.kind==='mcq'?'mcq':'short-answer';let section=sections.at(-1);
    if(!section||section.type!==type){section={id:'quiz-section-'+sections.length,title:type==='mcq'?'Multiple choice':'Written answers',type,instructions:'',objectiveIds:[objective.id],marks:0,items:[]};sections.push(section);}
    section.items.push({id:q.id,prompt:q.question,marks:q.marks,objectiveIds:[objective.id],...(type==='mcq'?{options:q.options,correctIndex:q.correctIndex}:{answerKey:q.answerKey||''})});section.marks+=Number(q.marks);
    Object.assign(q,{sectionId:section.id,sectionTitle:section.title,sectionInstructions:'',sectionType:type,objectiveIds:[objective.id]});
  }
  const snapshot=normalizeRosterSnapshot(rec.rosterSnapshot||rosterSnapshot);
  const known=new Set(snapshot.map(s=>normalizeStudentId(s.id)));
  for(const sub of [...loadSubmissions(id),...loadDrafts(id)])if(!known.has(normalizeStudentId(sub.studentId))){snapshot.push({id:normalizeStudentId(sub.studentId),name:sub.name||sub.studentId});known.add(normalizeStudentId(sub.studentId));}
  const released=isReleased(rec),at=new Date().toISOString();
  Object.assign(rec,{type:'assessment',assessmentType:'quiz',totalMarks:questions.reduce((sum,q)=>sum+Number(q.marks),0),objectives:[objective],sections,version:rec.version||1,status:released?'finalised':'published',rosterSnapshot:snapshot,delivery:deliveryState(rec),resultsReleased:released,teacherMarked:!!rec.teacherMarked||released,legacyQuiz:{upgradedAt:at,original}});
  if(released)rec.finalisedAt=rec.finalisedAt||at;
  writeJsonAtomic(recPath(id),rec);return rec;
}

function getAssignment(id) {
  try { return JSON.parse(fs.readFileSync(recPath(String(id)), 'utf8')); } catch { return null; }
}

function assignmentDeletionBlock(record) {
  if (record.teacherMarked || record.schoolSystemCaptured || record.resultsReleased || assessmentIsFinalised(record)) {
    return 'This task is on record. It cannot be deleted.';
  }
  try {
    for (const file of [subsPath(record.id), draftsPath(record.id)]) {
      let saved;
      try {
        saved = JSON.parse(fs.readFileSync(file, 'utf8'));
      } catch (error) {
        if (error.code === 'ENOENT') continue;
        throw error;
      }
      if (!Array.isArray(saved)) throw new Error('Invalid learner records.');
      if (saved.length) return 'This task has submitted or saved learner work.';
    }
  } catch {
    return 'LessonScope could not verify that this task is empty.';
  }
  if (record.lessonPolicy?.attempts?.length) return 'A learner has already started this task.';
  const delivery = deliveryState(record);
  if (currentLessonWindow(record) || record.makeupWindow?.endsAt > Date.now() ||
      (delivery.mode === 'live' && ['open', 'paused', 'marking'].includes(delivery.phase))) {
    return 'End the active session before deleting this task.';
  }
  return '';
}

function deleteEmptyAssignment(id, teacherId) {
  if (!/^[a-f0-9]{8}$/i.test(id)) return false;
  const record = getAssignment(id);
  if (!record || record.teacherId !== teacherId || record.id !== id) return false;
  const blocked = assignmentDeletionBlock(record);
  if (blocked) throw assessmentStateError(blocked, 'assignment_has_records');
  const deletedDir = path.join(DIR, '_deleted');
  fs.mkdirSync(deletedDir, { recursive: true });
  // Keep the original record for recovery and leave its room code reserved.
  fs.renameSync(recPath(id), path.join(deletedDir, `${id}.json`));
  return true;
}

function assessmentGenerationError(message, status, code) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

function sameAssessmentContext(left, right) {
  const key = value => String(value == null ? '' : value).trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return key(left) === key(right);
}

// Deck generation must use the immutable server copy created at publication,
// not a browser-supplied draft that can be stale or edited after publishing.
// Subject and grade, plus the unit when supplied, bind that copy to the lesson
// currently being turned into slides. The workspace is mandatory and compared
// byte-for-byte after trimming because it is the saved lesson's identity.
function publishedAssessmentGenerationContext({ assessmentId, teacherId, lessonPurpose, subject, grade, unitId, lessonWorkspaceId }) {
  const purpose = String(lessonPurpose || '').trim().toLowerCase();
  if (!['project', 'test'].includes(purpose)) {
    throw assessmentGenerationError('A published assessment is only required for project or test decks.', 400, 'assessment_purpose_invalid');
  }
  const id = String(assessmentId || '').trim();
  if (!id) {
    throw assessmentGenerationError(`Review and publish the ${purpose} assessment before creating slides.`, 400, 'assessment_publish_required');
  }
  const record = getAssignment(id);
  if (!record || record.type !== 'assessment') {
    throw assessmentGenerationError('The published assessment could not be found. Review and publish it again before creating slides.', 404, 'assessment_not_found');
  }
  if (record.teacherId !== teacherId) {
    throw assessmentGenerationError('This published assessment does not belong to the signed-in teacher.', 403, 'assessment_not_owned');
  }
  if (!['published', 'finalised'].includes(record.status)) {
    throw assessmentGenerationError('This assessment is not published. Review and publish it before creating slides.', 409, 'assessment_not_published');
  }
  const requestedWorkspaceId = String(lessonWorkspaceId || '').trim();
  if (!requestedWorkspaceId) {
    throw assessmentGenerationError(`Save this lesson before creating ${purpose} slides.`, 400, 'assessment_workspace_required');
  }

  const deliveryMode = record.delivery && record.delivery.mode === 'self-paced' ? 'self-paced' : 'live';
  let normalized;
  try {
    normalized = normalizeAssessment({
      title: record.title,
      subject: record.subject,
      grade: record.grade,
      assessmentType: record.assessmentType,
      deliveryMode,
      totalMarks: record.totalMarks,
      objectives: record.objectives,
      instructions: record.content && record.content.instructions,
      sections: record.sections,
      lessonWorkspaceId: record.lessonWorkspaceId,
      unitId: record.unitId,
      unitName: record.unitName,
    });
  } catch {
    throw assessmentGenerationError('The published assessment is incomplete. Review and publish it again before creating slides.', 409, 'assessment_invalid');
  }

  if (normalized.assessmentType !== purpose) {
    throw assessmentGenerationError(`The published assessment is a ${normalized.assessmentType}, not a ${purpose}.`, 409, 'assessment_context_mismatch');
  }
  if (!sameAssessmentContext(normalized.subject, subject) || !sameAssessmentContext(normalized.grade, grade)) {
    throw assessmentGenerationError('The published assessment does not match this lesson subject and grade.', 409, 'assessment_context_mismatch');
  }
  if (unitId !== undefined && !sameAssessmentContext(normalized.unitId, unitId)) {
    throw assessmentGenerationError('The published assessment does not match this lesson unit.', 409, 'assessment_context_mismatch');
  }
  if (!normalized.lessonWorkspaceId) {
    throw assessmentGenerationError('The published assessment is not linked to a saved lesson workspace. Review and publish it again.', 409, 'assessment_workspace_missing');
  }
  if (String(normalized.lessonWorkspaceId).trim() !== requestedWorkspaceId) {
    throw assessmentGenerationError('The published assessment does not match this lesson workspace.', 409, 'assessment_context_mismatch');
  }

  const sections = JSON.parse(JSON.stringify(normalized.sections));
  const assessmentDraft = {
    title: normalized.title,
    subject: normalized.subject,
    grade: normalized.grade,
    assessmentType: normalized.assessmentType,
    deliveryMode: normalized.deliveryMode,
    totalMarks: normalized.totalMarks,
    objectives: JSON.parse(JSON.stringify(normalized.objectives)),
    instructions: normalized.instructions,
    sections,
    lessonWorkspaceId: normalized.lessonWorkspaceId,
    unitId: normalized.unitId,
    unitName: normalized.unitName,
  };
  const assessmentPhases = sections.map(section => ({
    type: section.type,
    title: section.title,
    marks: section.marks,
  }));
  return {
    assessmentPublishedId: record.id,
    assessmentDraft,
    assessmentTotalMarks: normalized.totalMarks,
    assessmentStructure: 'custom',
    assessmentDeliveryMode: normalized.deliveryMode,
    assessmentBrief: normalized.instructions,
    assessmentQuestionTypes: [...new Set(sections.map(section => section.type))],
    assessmentMcqCount: sections.filter(section => section.type === 'mcq').reduce((sum, section) => sum + section.items.length, 0),
    assessmentPhases,
  };
}

function setTeacherScopeTasks(record, questionIds) {
  if (!Array.isArray(questionIds) || new Set(questionIds).size !== questionIds.length ||
      questionIds.some(id => !record.content.questions.some(question => question.id === id))) {
    throw new Error('Choose tasks from this assessment.');
  }
  const saved = new Set(record.teacherScopeSyncedQuestionIds || []);
  record.teacherScopeQuestionIds = record.content.questions.map(question => question.id)
    .filter(id => saved.has(id) || questionIds.includes(id));
  writeJsonAtomic(recPath(record.id), record);
}

function acknowledgeTeacherScopeTasks(record, questionIds) {
  const received = new Set([...(record.teacherScopeSyncedQuestionIds || []), ...questionIds]);
  const ids = record.content.questions.map(question => question.id).filter(id => received.has(id));
  if (JSON.stringify(ids) === JSON.stringify(record.teacherScopeSyncedQuestionIds || [])) return;
  record.teacherScopeSyncedQuestionIds = ids;
  if (Array.isArray(record.teacherScopeQuestionIds)) {
    record.teacherScopeQuestionIds = [...new Set([...record.teacherScopeQuestionIds, ...ids])];
  }
  writeJsonAtomic(recPath(record.id), record);
}

function updateAssignmentCutoff(id, cutoffAt) {
  const rec = getAssignment(id);
  if (!rec) return null;
  rec.cutoffAt = cutoffAt || null;
  writeJsonAtomic(recPath(id), rec);
  return rec;
}

function isAbsent(record, studentId) {
  return record?.type === 'assessment' && record.attendance?.[normalizeStudentId(studentId)]?.status === 'absent';
}
function setAttendance(id, teacherId, studentId, status) {
  const record=getAssignment(id);
  if(!record || record.type!=='assessment' || record.teacherId!==teacherId)throw new Error('Assessment not found.');
  assertAssessmentMutable(record);
  if(record.resultsReleased)throw new Error('Hide released results before changing attendance.');
  if(!['present','absent'].includes(status))throw new Error('Choose Present or Absent.');
  const wanted=normalizeStudentId(studentId);
  if(!(record.rosterSnapshot||[]).some(s=>normalizeStudentId(s.id)===wanted))throw new Error('Learner is not on this test.');
  record.attendance={...(record.attendance||{}),[wanted]:{status,by:teacherId,at:new Date().toISOString()}};
  writeJsonAtomic(recPath(id),record);
  return record.attendance[wanted];
}

function addAssessmentLearners(id, teacherId, studentIds) {
  const rec = getAssignment(id);
  if (!rec || rec.type !== 'assessment' || rec.teacherId !== teacherId) throw new Error('Assessment not found.');
  assertAssessmentMutable(rec);
  if (rec.resultsReleased || rec.status === 'draft' || deliveryState(rec).phase === 'closed')
    throw new Error('Learners can only be added to an unpublished-results, open assessment.');
  const current = require('./roster').getRoster(teacherId, rec.rosterId);
  if (!current) throw new Error('The assigned class was not found.');
  const ids = [...new Set((Array.isArray(studentIds) ? studentIds : []).map(normalizeStudentId).filter(Boolean))];
  if (!ids.length) throw new Error('Select at least one learner.');
  const existing = new Set((rec.rosterSnapshot || []).map(s=>normalizeStudentId(s.id)));
  const selected = ids.map(id=>current.students.find(s=>normalizeStudentId(s.id)===id));
  if (selected.some(s=>!s)) throw new Error('A selected learner is no longer in this class. Refresh and try again.');
  const added = normalizeRosterSnapshot(selected.filter(s=>!existing.has(normalizeStudentId(s.id))));
  if (!added.length) return { added: 0 };
  rec.rosterSnapshot = [...(rec.rosterSnapshot || []), ...added];
  rec.learnerAdmissions = [...(rec.learnerAdmissions || []), { studentIds: added.map(s=>s.id), by: teacherId, at: new Date().toISOString(), mode: 'catch-up' }];
  writeJsonAtomic(recPath(id), rec);
  return { added: added.length };
}

function updateAssessmentRoster(id, rosterId, rosterSnapshot) {
  const rec = getAssignment(id);
  if (!rec || rec.type !== 'assessment') return null;
  const nextRosterId = cleanText(rosterId, 160);
  const nextSnapshot = normalizeRosterSnapshot(rosterSnapshot);
  if (!nextRosterId || !nextSnapshot.length) {
    throw assessmentStateError('Choose a class with at least one learner.', 'assessment_roster_required');
  }
  // Saving the already attached class is harmless, but never refresh its
  // snapshot after learners start: the published cohort must stay immutable.
  if (rec.rosterId === nextRosterId) return rec;
  assertAssessmentMutable(rec);
  if (loadSubmissions(id).length || loadDrafts(id).length) {
    throw assessmentStateError('The class cannot be changed after a learner has started this assessment.', 'assessment_roster_locked');
  }
  const delivery = deliveryState(rec);
  if (delivery.mode === 'live' && delivery.phase !== 'lobby') {
    throw assessmentStateError('The class cannot be changed after the first section has started.', 'assessment_roster_locked');
  }
  rec.rosterId = nextRosterId;
  rec.rosterSnapshot = nextSnapshot;
  rec.rosterAssignedAt = new Date().toISOString();
  writeJsonAtomic(recPath(id), rec);
  return rec;
}

function assessmentIsFinalised(record) {
  return !!record && record.type === 'assessment' && (record.resultsReleased || record.status === 'finalised');
}

function assessmentStateError(message, code) {
  const error = new Error(message);
  error.status = 409;
  error.code = code;
  return error;
}

function assertAssessmentMutable(record) {
  if (!record) throw assessmentStateError('Assignment not found.', 'assignment_not_found');
  if (assessmentIsFinalised(record)) {
    throw assessmentStateError('This assessment is finalised. Unrelease the results before changing marks.', 'assessment_finalised');
  }
}

function assessmentContentEditable(record) {
  if (!record || record.type !== 'assessment' || assessmentIsFinalised(record)) return false;
  if (record.activityTemplate) return false;
  if (loadSubmissions(record.id).length || loadDrafts(record.id).length) return false;
  const delivery = deliveryState(record);
  return delivery.mode !== 'live' || delivery.phase === 'lobby';
}

function currentLessonWindow(record, now = Date.now()) {
  const window = record.lessonPolicy?.windows.at(-1);
  return window && !window.closedAt && (window.pausedRemainingMs != null || now < window.endsAt) ? window : null;
}

function lessonEligible(record, now = Date.now()) {
  const original = record.lessonPolicy?.windows[0];
  if (!original || (!original.closedAt && (original.pausedRemainingMs != null || now < original.endsAt))) return [];
  const used = new Set([
    ...record.lessonPolicy.attempts.map(attempt => attempt.studentId),
    ...loadDrafts(record.id).map(draft => normalizeStudentId(draft.studentId)),
    ...loadSubmissions(record.id).map(sub => normalizeStudentId(sub.studentId)),
  ]);
  return (record.rosterSnapshot || []).filter(student => !used.has(normalizeStudentId(student.id)));
}

function upgradeUnstartedSchoolFair(record) {
  const template = record.activityTemplate;
  if (record.status !== 'draft' || template?.id !== 'starter-data' || ![7, 8].includes(template.version) ||
      record.lessonPolicy.windows.length || record.lessonPolicy.attempts.length ||
      loadDrafts(record.id).length || loadSubmissions(record.id).length) return;
  const fair = normalizeAssessment(require('./activity-templates/data-fair-seven'));
  record.activityTemplate = { ...template, version: 9 };
  if (record.lessonPolicy.plan) record.lessonPolicy.plan.version = 9;
  record.totalMarks = fair.totalMarks;
  record.sections = fair.sections;
  record.content = { ...record.content, instructions: fair.instructions, questions: fair.questions };
  record.version++;
}

function manageLesson(id, action, minutes, studentIds, now = Date.now()) {
  const record = getAssignment(id);
  const policy = record?.lessonPolicy;
  if (!policy || (action !== 'close' && (assessmentIsFinalised(record) || record.teacherMarked))) throw new Error('This assessment cannot open another lesson.');
  const active = currentLessonWindow(record, now);
  if (action === 'close') {
    if (!active) throw new Error('There is no open lesson.');
    active.closedAt = now;
    delete active.pausedRemainingMs;
  } else if (action === 'pause-clock' || action === 'resume-clock') {
    if (!active) throw new Error('There is no open lesson.');
    if (action === 'pause-clock' && active.pausedRemainingMs == null) {
      active.firstEndsAt ??= active.endsAt;
      active.pausedRemainingMs = active.endsAt - now;
    } else if (action === 'resume-clock' && active.pausedRemainingMs != null) {
      active.endsAt = now + active.pausedRemainingMs;
      delete active.pausedRemainingMs;
    }
  } else if (['open', 'replacement', 'resume'].includes(action)) {
    if (active || record.makeupWindow?.endsAt > now) throw new Error('Close the current lesson first.');
    if (!Number.isInteger(minutes) || minutes < 5 || minutes > 120) throw new Error('Choose 5 to 120 minutes of working time.');
    if (action === 'resume') {
      const window = policy.windows.at(-1);
      if (!window) throw new Error('Open the original lesson first.');
      window.firstEndsAt ??= window.endsAt;
      window.endsAt = now + minutes * 60000;
      delete window.closedAt;
      window.questionId = null;
      writeJsonAtomic(recPath(id), record);
      return record;
    }
    if (action === 'open' && policy.windows.length) throw new Error('The original lesson has already been used.');
    const selected = action === 'replacement' && Array.isArray(studentIds) ? [...new Set(studentIds.map(normalizeStudentId))] : [];
    if (action === 'replacement') {
      const eligible = new Set(lessonEligible(record, now).map(student => normalizeStudentId(student.id)));
      if (!selected.length || selected.some(studentId => !eligible.has(studentId))) throw new Error('Select only learners who missed the original assessment and have not started.');
    }
    if (action === 'open') upgradeUnstartedSchoolFair(record);
    policy.windows.push({ id: crypto.randomUUID(), kind: action, openedAt: now, endsAt: now + minutes * 60000, studentIds: selected });
    record.status = 'published';
  } else throw new Error('Choose a lesson action.');
  writeJsonAtomic(recPath(id), record);
  return record;
}

function setLessonTask(id, windowId, questionId) {
  const record = getAssignment(id);
  const active = currentLessonWindow(record);
  if (!active || active.id !== windowId) throw new Error('This lesson window has closed.');
  if (questionId !== null && !record.content.questions.some(q => q.id === questionId)) throw new Error('Choose a task in this assessment.');
  active.questionId = questionId;
  writeJsonAtomic(recPath(id), record);
  return record;
}

function makeupWindowFor(record, studentId, now = Date.now()) {
  const window = record?.makeupWindow;
  return window && now < window.endsAt && window.studentIds.includes(normalizeStudentId(studentId)) ? window : null;
}

function makeupLearners(record) {
  const submitted = new Set(loadSubmissions(record.id).map(sub => normalizeStudentId(sub.studentId)));
  return (record.rosterSnapshot || []).filter(student => !submitted.has(normalizeStudentId(student.id)));
}

function openMakeupWindow(id, minutes, studentIds, now = Date.now()) {
  const record = getAssignment(id);
  if (record?.type !== 'assessment' || record.status === 'draft' || deliveryState(record).mode === 'manual') {
    throw new Error('Choose a published online test or project.');
  }
  assertAssessmentMutable(record);
  const delivery = deliveryState(record);
  if (currentLessonWindow(record, now) || record.makeupWindow?.endsAt > now ||
      (delivery.mode === 'live' && ['open', 'paused'].includes(delivery.phase))) {
    throw new Error('End the current session first.');
  }
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 120) throw new Error('Choose 5 to 120 minutes.');
  const selected = Array.isArray(studentIds) ? [...new Set(studentIds.map(normalizeStudentId))] : [];
  const eligible = new Set(makeupLearners(record).map(student => normalizeStudentId(student.id)));
  if (!selected.length || selected.some(studentId => !eligible.has(studentId))) throw new Error('Select learners who have not submitted.');
  record.makeupStudentIds = [...new Set([...(record.makeupStudentIds || record.makeupWindow?.studentIds || []), ...selected])];
  record.makeupWindow = { openedAt: now, endsAt: now + minutes * 60000, studentIds: selected };
  for (const studentId of selected) {
    if (isAbsent(record, studentId)) {
      record.attendance[studentId] = { status: 'present', by: record.teacherId, at: new Date(now).toISOString() };
    }
  }
  writeJsonAtomic(recPath(id), record);
  return record;
}

function closeMakeupWindow(id, now = Date.now()) {
  const record = getAssignment(id);
  if (!record?.makeupWindow || record.makeupWindow.endsAt <= now) throw new Error('There is no open makeup session.');
  record.makeupWindow.endsAt = now;
  writeJsonAtomic(recPath(id), record);
  return record;
}

function checkLessonAccess(record, studentId, start = false, now = Date.now()) {
  if (deliveryState(record).mode === 'manual') {
    throw assessmentStateError('This assessment is marked by your teacher.', 'assessment_teacher_only');
  }
  if (record.makeupWindow?.endsAt > now) {
    if (makeupWindowFor(record, studentId, now) && !assessmentIsFinalised(record)) return;
    throw assessmentStateError('This makeup session is only open for selected learners.', 'assessment_lesson_unavailable');
  }
  if ((record.makeupStudentIds || record.makeupWindow?.studentIds || []).includes(normalizeStudentId(studentId)) &&
      !currentLessonWindow(record, now)) {
    throw assessmentStateError('Your makeup session has ended. Ask your teacher to reopen it.', 'assessment_lesson_unavailable');
  }
  if (!record.lessonPolicy) return;
  const student = normalizeStudentId(studentId);
  const window = currentLessonWindow(record, now);
  const attempt = record.lessonPolicy.attempts.find(item => item.studentId === student);
  if (!window || (window.kind === 'replacement' && !window.studentIds.includes(student)) ||
      (attempt && attempt.windowId !== window.id)) {
    throw assessmentStateError('Your assessment lesson is closed or is not open for you.', 'assessment_lesson_unavailable');
  }
  if (!attempt) {
    if (!start) throw assessmentStateError('Open the assessment before saving or submitting.', 'assessment_lesson_not_started');
    record.lessonPolicy.attempts.push({ studentId: student, windowId: window.id, startedAt: now });
    writeJsonAtomic(recPath(record.id), record);
  }
}

function legacyContentEditable(record) {
  return !!record && ['quiz', 'worksheet', 'exit-ticket'].includes(record.type)
    && !record.resultsReleased && !loadSubmissions(record.id).length && !loadDrafts(record.id).length;
}
function updateLegacyContent(id, data) {
  const rec = getAssignment(id);
  if (!legacyContentEditable(rec)) throw assessmentStateError('Questions cannot be changed after learner work has been saved.', 'assignment_content_locked');
  if (Number(data.version || 1) !== Number(rec.version || 1)) throw assessmentStateError('This assignment changed. Reopen the editor before saving.', 'assignment_version_conflict');
  const existing = rec.content.questions;
  if (!Array.isArray(data.questions) || data.questions.length !== existing.length) throw new Error('Keep all existing questions.');
  const questions = existing.map((old, i) => {
    const q = data.questions[i];
    if (!q || q.id !== old.id) throw new Error('Question order has changed. Reopen the editor.');
    const question = cleanText(q.question, 10000), marks = Number(q.marks);
    if (!question || !Number.isFinite(marks) || marks <= 0 || marks > 1000) throw new Error('Each question needs text and marks between 0 and 1000.');
    if (old.kind === 'mcq') {
      const options = Array.isArray(q.options) ? q.options.map(v => cleanText(v, 3000)) : [];
      const correctIndex = Number(q.correctIndex);
      if (options.length !== old.options.length || options.some(v => !v) || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) throw new Error('Complete every answer choice and select the correct answer.');
      return { ...old, question, marks, options, correctIndex };
    }
    const answerKey = cleanText(q.answerKey, 10000);
    if (!answerKey) throw new Error('Enter an expected answer for each written question.');
    return { ...old, question, marks, answerKey };
  });
  rec.content = { ...rec.content, instructions: cleanText(data.instructions, 10000), questions };
  rec.version = Number(rec.version || 1) + 1;
  rec.editedAt = new Date().toISOString();
  writeJsonAtomic(recPath(id), rec);
  return rec;
}

function assertAssessmentContentEditable(record) {
  if (!record || record.type !== 'assessment') {
    throw assessmentStateError('This item is not a test or project.', 'assessment_content_not_supported');
  }
  if (!assessmentContentEditable(record)) {
    throw assessmentStateError('Questions cannot be changed after a learner has started this class run.', 'assessment_content_locked');
  }
}

function updateAssessmentContent(id, data, cutoffAt) {
  const rec = getAssignment(id);
  assertAssessmentContentEditable(rec);
  const normalized = normalizeAssessment(data);
  if ((normalized.deliveryMode === 'manual') !== (deliveryState(rec).mode === 'manual')) {
    throw new Error('Create a new assessment to switch between teacher marking and online delivery.');
  }
  rec.assessmentType = normalized.assessmentType;
  rec.title = normalized.title;
  rec.subject = normalized.subject;
  rec.topic = normalized.title;
  rec.grade = normalized.grade;
  rec.totalMarks = normalized.totalMarks;
  rec.objectives = normalized.objectives;
  rec.sections = normalized.sections;
  rec.content = { title: normalized.title, instructions: normalized.instructions, questions: normalized.questions };
  // The lesson/workspace binding identifies the source of this class run and
  // is not editable through the question editor.
  rec.lessonWorkspaceId = rec.lessonWorkspaceId || null;
  rec.unitId = rec.unitId || null;
  rec.unitName = rec.unitName || null;
  rec.delivery = normalized.deliveryMode === 'live'
    ? { mode: 'live', phase: 'lobby', activeSectionIndex: -1, activeQuestionIndex: 0, questionSyncEnabled: false, previousPhase: null, updatedAt: new Date().toISOString() }
    : { mode: normalized.deliveryMode, phase: 'open', activeSectionIndex: null, previousPhase: null, updatedAt: new Date().toISOString() };
  if (cutoffAt !== undefined) rec.cutoffAt = cutoffAt || null;
  rec.version = Number(rec.version || 1) + 1;
  rec.status = 'published';
  rec.copyNeedsReview = false;
  rec.editedAt = new Date().toISOString();
  writeJsonAtomic(recPath(id), rec);
  return rec;
}

function releaseResults(id, released) {
  const rec = getAssignment(id);
  if (!rec) return null;
  const targetReleased = !!released;
  const stateAlreadyMatches = rec.type === 'assessment'
    ? targetReleased
      ? !!rec.resultsReleased && rec.status === 'finalised' && !!rec.finalisedAt
      : !rec.resultsReleased && rec.status !== 'finalised' && !rec.finalisedAt
    : !!rec.resultsReleased === targetReleased;
  if (stateAlreadyMatches) return rec;
  rec.resultsReleased = targetReleased;
  if (rec.type === 'assessment') {
    rec.status = targetReleased ? 'finalised' : 'published';
    rec.finalisedAt = targetReleased ? new Date().toISOString() : null;
    if (targetReleased && !rec.teacherMarked) {
      rec.teacherMarked = true;
      rec.teacherMarkedAt = rec.finalisedAt;
    }
    if (rec.delivery) rec.delivery = { ...rec.delivery, phase: targetReleased ? 'closed' : 'marking', updatedAt: new Date().toISOString() };
  }
  writeJsonAtomic(recPath(id), rec);
  return rec;
}

function setTeacherMarked(id, marked) {
  const rec = getAssignment(id);
  if (!rec || rec.type !== 'assessment') return null;
  rec.teacherMarked = !!marked;
  rec.teacherMarkedAt = rec.teacherMarked ? new Date().toISOString() : null;
  if (!rec.teacherMarked) { rec.schoolSystemCaptured = false; rec.schoolSystemCapturedAt = null; }
  writeJsonAtomic(recPath(id), rec);
  return rec;
}

// A manual record of the teacher entering marks in their school's system.
function setSchoolSystemCaptured(id, captured) {
  const rec = getAssignment(id);
  if (!rec || rec.type !== 'assessment') throw new Error('Only tests and projects can be captured here.');
  if (captured && (!rec.teacherMarked && !isReleased(rec) || rec.status === 'draft')) {
    throw new Error('Tick Marked by teacher before confirming school-system capture.');
  }
  rec.schoolSystemCaptured = !!captured;
  rec.schoolSystemCapturedAt = captured ? (rec.schoolSystemCapturedAt || new Date().toISOString()) : null;
  writeJsonAtomic(recPath(id), rec);
  return rec;
}

// True once a teacher has explicitly released results, OR the due date has
// passed (whichever comes first) — matches "released or overdue" for students.
function isReleased(a) {
  if (!a) return false;
  if (a.resultsReleased) return true;
  if (a.type === 'assessment') return false;
  if (a.cutoffAt && Date.now() > new Date(a.cutoffAt).getTime()) return true;
  return false;
}

// ── Submissions ──────────────────────────────────────────────────────────
function loadSubmissions(id) {
  try { return JSON.parse(fs.readFileSync(subsPath(String(id)), 'utf8')); } catch { return []; }
}
function saveSubmission(id, sub) {
  const record = getAssignment(id);
  assertAssessmentMutable(record);
  sub = { ...sub, studentId: normalizeStudentId(sub.studentId) };
  const subs = loadSubmissions(id);
  const i = subs.findIndex(s => normalizeStudentId(s.studentId) === sub.studentId);
  if (i >= 0) subs[i] = sub; else subs.push(sub);
  writeJsonAtomic(subsPath(id), subs);
  return subs;
}
function saveNewSubmission(id, sub) {
  const record = getAssignment(id);
  assertAssessmentMutable(record);
  const studentId = normalizeStudentId(sub && sub.studentId);
  if (record && record.type === 'assessment' && getSubmission(id, studentId)) {
    throw assessmentStateError('This assessment has already been submitted. Ask your teacher if it needs to be reopened.', 'assessment_already_submitted');
  }
  return saveSubmission(id, sub);
}
function getSubmissions(id) { return loadSubmissions(id); }
function pendingAIMarks(record, submissions) {
  const questions=new Map((record.content?.questions||[]).map(q=>[q.id,q]));
  const cohort=record.rosterId&&record.rosterSnapshot?.length?new Set(record.rosterSnapshot.map(s=>normalizeStudentId(s.id))):null;
  const entries=[];
  for(const sub of submissions){
    if(sub.draftOnly||isAbsent(record,sub.studentId)||(cohort&&!cohort.has(normalizeStudentId(sub.studentId))))continue;
    for(const [questionId,grade] of Object.entries(sub.grades||{})){
      const q=questions.get(questionId),marks=grade?.marksAwarded;
      if(q&&['text','extended'].includes(q.kind)&&grade?.source==='ai'&&['correct','partial','incorrect'].includes(grade.verdict)&&typeof marks==='number'&&Number.isFinite(marks)&&marks>=0&&marks<=Number(q.marks))entries.push({sub,questionId,grade,answerText:sub.answers?.[questionId]});
    }
  }
  return entries;
}
function acceptAllAIMarks(id, teacherId) {
  const record=getAssignment(id);
  if(!record||record.teacherId!==teacherId)throw assessmentStateError('Assessment not found.','assessment_not_owned');
  assertAssessmentMutable(record);
  if(isReleased(record))throw assessmentStateError('Recall results before accepting AI marks.','assessment_finalised');
  const submissions=loadSubmissions(id),entries=pendingAIMarks(record,submissions),at=new Date().toISOString();
  for(const entry of entries){
    const grade={...entry.grade,source:'teacher',confirmedAt:at,acceptedFromAI:true};
    recordVerdict(id,entry.questionId,{answerText:entry.answerText,...grade,confirmed:true});
    entry.sub.grades[entry.questionId]=grade;
  }
  if(entries.length)writeJsonAtomic(subsPath(id),submissions);
  return {updated:entries.length,learners:new Set(entries.map(e=>e.sub.studentId)).size};
}

function getSubmission(id, studentId) {
  const target = normalizeStudentId(studentId);
  return loadSubmissions(id).find(s => normalizeStudentId(s.studentId) === target) || null;
}

function loadDrafts(id) {
  try { return JSON.parse(fs.readFileSync(draftsPath(String(id)), 'utf8')); } catch { return []; }
}
function getDraft(id, studentId) {
  const target = normalizeStudentId(studentId);
  return loadDrafts(id).find(draft => normalizeStudentId(draft.studentId) === target) || null;
}
function saveDraft(id, { studentId, name, answers, completedSectionId, practicalTasks = [], codeRuns, confirmedCode = [] }) {
  assertAssessmentMutable(getAssignment(id));
  const sid = normalizeStudentId(studentId);
  const drafts = loadDrafts(id);
  const index = drafts.findIndex(draft => normalizeStudentId(draft.studentId) === sid);
  const previous = index >= 0 ? drafts[index] : { studentId: sid, name: name || sid, answers: {}, completedSectionIds: [] };
  const next = {
    ...previous, studentId: sid, name: name || previous.name || sid,
    answers: { ...(previous.answers || {}), ...(answers || {}) },
    completedSectionIds: [...new Set([...(previous.completedSectionIds || []), ...(completedSectionId ? [completedSectionId] : [])])],
    updatedAt: new Date().toISOString(),
  };
  const confirmed = new Set(previous.confirmedCode || []);
  for (const task of practicalTasks) {
    if (task.kind !== 'codequest' || !Object.hasOwn(answers || {},task.id)) continue;
    if (Array.isArray(confirmedCode) && confirmedCode.includes(task.id)) confirmed.add(task.id);
    else if (JSON.stringify(previous.answers?.[task.id]) !== JSON.stringify(answers[task.id])) confirmed.delete(task.id);
  }
  if (confirmed.size || previous.confirmedCode) next.confirmedCode = [...confirmed];
  if (practicalTasks.length) next.practicalEvidence = practicalEvidence.capture(previous, practicalTasks, answers || {}, codeRuns);
  if (index >= 0) drafts[index] = next; else drafts.push(next);
  writeJsonAtomic(draftsPath(id), drafts);
  return next;
}

// Practical/project evidence is often awarded while students are still
// working. Keep those teacher marks on the recoverable draft, then carry them
// into the final submission so circulating teachers can grade in real time.
function saveDraftGrade(id, { studentId, name, questionId, grade }) {
  assertAssessmentMutable(getAssignment(id));
  const sid = normalizeStudentId(studentId);
  const drafts = loadDrafts(id);
  const index = drafts.findIndex(draft => normalizeStudentId(draft.studentId) === sid);
  const previous = index >= 0 ? drafts[index] : { studentId: sid, name: name || sid, answers: {}, completedSectionIds: [] };
  const next = {
    ...previous,
    studentId: sid,
    name: name || previous.name || sid,
    observationGrades: { ...(previous.observationGrades || {}), [questionId]: grade },
    updatedAt: new Date().toISOString(),
  };
  if (index >= 0) drafts[index] = next; else drafts.push(next);
  writeJsonAtomic(draftsPath(id), drafts);
  return next;
}

function deliveryState(record) {
  if (record && record.delivery) return record.delivery;
  return { mode: 'self-paced', phase: 'open', activeSectionIndex: null, previousPhase: null, updatedAt: record && record.createdAt || null };
}

// The teacher releases sections in order, but each learner completes the
// released sections at their own pace. Returning the earliest incomplete
// section prevents a class-wide "next" action from ejecting slower learners.
function learnerSectionProgress(record, draft) {
  const state = deliveryState(record);
  const sections = Array.isArray(record && record.sections) ? record.sections : [];
  if (state.mode !== 'live' || !sections.length || !['open', 'marking'].includes(state.phase)) {
    return { section: null, index: -1, completed: false, catchingUp: false };
  }
  const lastReleasedIndex = state.phase === 'marking'
    ? sections.length - 1
    : Math.min(Math.max(Number(state.activeSectionIndex) || 0, 0), sections.length - 1);
  const completedIds = new Set(Array.isArray(draft && draft.completedSectionIds) ? draft.completedSectionIds : []);
  for (let index = 0; index <= lastReleasedIndex; index += 1) {
    if (!completedIds.has(sections[index].id)) {
      return {
        section: sections[index], index, completed: false,
        catchingUp: state.phase === 'marking' || index < lastReleasedIndex,
      };
    }
  }
  const current = sections[lastReleasedIndex] || null;
  return {
    section: state.phase === 'open' ? current : null,
    index: state.phase === 'open' ? lastReleasedIndex : -1,
    completed: true,
    catchingUp: false,
  };
}

function sectionQuestions(record, section) {
  if (!section) return [];
  return (record && record.content && Array.isArray(record.content.questions) ? record.content.questions : [])
    .filter(question => question.sectionId === section.id);
}

function learnerQuestionProgress(record, draft, sectionProgress) {
  const state = deliveryState(record);
  const progress = sectionProgress || learnerSectionProgress(record, draft);
  const section = progress && progress.section;
  const questions = sectionQuestions(record, section);
  if (!state.questionSyncEnabled || !questions.length || section.type === 'practical') {
    return { question: null, index: -1, total: questions.length, catchingUp: false };
  }
  const classSectionIndex = Math.max(0, Number(state.activeSectionIndex) || 0);
  const learnerBehindSection = progress.index < classSectionIndex || state.phase === 'marking';
  const lastReleasedIndex = learnerBehindSection
    ? questions.length - 1
    : Math.min(Math.max(Number(state.activeQuestionIndex) || 0, 0), questions.length - 1);
  const released = questions.slice(0, lastReleasedIndex + 1);
  const missing = incompleteAssessmentAnswers(released, draft && draft.answers);
  const question = missing[0] || questions[lastReleasedIndex] || null;
  const index = question ? questions.findIndex(item => item.id === question.id) : -1;
  return {
    question, index, total: questions.length,
    catchingUp: learnerBehindSection || (index >= 0 && index < lastReleasedIndex),
  };
}

function questionAnswerProgress(record) {
  const state = deliveryState(record);
  const section = state.mode === 'live' && state.activeSectionIndex >= 0
    ? (record.sections || [])[state.activeSectionIndex] || null
    : null;
  const questions = sectionQuestions(record, section);
  const index = Math.min(Math.max(Number(state.activeQuestionIndex) || 0, 0), Math.max(0, questions.length - 1));
  const question = state.questionSyncEnabled && ['open', 'paused'].includes(state.phase) && section && section.type !== 'practical'
    ? questions[index] || null
    : null;
  const drafts = loadDrafts(record.id).filter(draft=>!isAbsent(record,draft.studentId));
  const answeredCount = question
    ? drafts.filter(draft => incompleteAssessmentAnswers([question], draft.answers).length === 0).length
    : 0;
  return {
    question, questionIndex: question ? index : -1, questionCount: questions.length,
    answeredCount, participantCount: drafts.length,
  };
}

function updateDelivery(id, action, requestedQuestionIndex) {
  const record = getAssignment(id);
  if (!record || record.type !== 'assessment') return null;
  const current = deliveryState(record);
  if (current.mode !== 'live') throw new Error('This assessment is self-paced.');
  if (assessmentIsFinalised(record)) throw new Error('Released assessments cannot be restarted.');
  const last = Math.max(0, (record.sections || []).length - 1);
  const next = { ...current, updatedAt: new Date().toISOString() };
  if (action === 'start') {
    if (current.phase !== 'lobby') throw new Error('The assessment has already started.');
    Object.assign(next, { phase: 'open', activeSectionIndex: 0, activeQuestionIndex: 0, startedAt: next.updatedAt, previousPhase: null });
  } else if (action === 'next') {
    if (current.phase !== 'open') throw new Error('Resume the assessment before moving sections.');
    if (current.activeSectionIndex >= last) Object.assign(next, { phase: 'marking', activeSectionIndex: last, activeQuestionIndex: 0, endedAt: next.updatedAt, previousPhase: null });
    else Object.assign(next, { activeSectionIndex: current.activeSectionIndex + 1, activeQuestionIndex: 0, previousPhase: null });
  } else if (action === 'previous') {
    if (current.phase !== 'open' || current.activeSectionIndex <= 0) throw new Error('There is no previous open section.');
    Object.assign(next, { activeSectionIndex: current.activeSectionIndex - 1, activeQuestionIndex: 0, previousPhase: null });
  } else if (action === 'enable-question-sync') {
    if (current.phase !== 'open') throw new Error('Start or resume the assessment before syncing questions.');
    const section = (record.sections || [])[current.activeSectionIndex];
    if (!section || section.type === 'practical' || !sectionQuestions(record, section).length) throw new Error('This section has no learner questions to sync.');
    Object.assign(next, { questionSyncEnabled: true, activeQuestionIndex: 0, previousPhase: null });
  } else if (action === 'disable-question-sync') {
    if (!['open', 'paused'].includes(current.phase)) throw new Error('Question sync is not active.');
    Object.assign(next, { questionSyncEnabled: false, activeQuestionIndex: 0 });
  } else if (['next-question', 'previous-question', 'set-question'].includes(action)) {
    if (current.phase !== 'open' || !current.questionSyncEnabled) throw new Error('Turn on teacher-led question sync first.');
    const section = (record.sections || [])[current.activeSectionIndex];
    const questions = sectionQuestions(record, section);
    if (!questions.length || section.type === 'practical') throw new Error('This section has no learner questions to sync.');
    const currentIndex = Math.min(Math.max(Number(current.activeQuestionIndex) || 0, 0), questions.length - 1);
    const targetIndex = action === 'next-question' ? currentIndex + 1
      : action === 'previous-question' ? currentIndex - 1
        : Number(requestedQuestionIndex);
    if (!Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= questions.length) throw new Error('Choose a question in the current section.');
    Object.assign(next, { activeQuestionIndex: targetIndex, previousPhase: null });
  } else if (action === 'pause') {
    if (current.phase !== 'open') throw new Error('Only an open section can be paused.');
    Object.assign(next, { phase: 'paused', previousPhase: 'open', pausedAt: next.updatedAt });
  } else if (action === 'resume') {
    if (current.phase !== 'paused') throw new Error('This assessment is not paused.');
    Object.assign(next, { phase: current.previousPhase || 'open', previousPhase: null, resumedAt: next.updatedAt });
  } else if (action === 'finish') {
    if (!['open', 'paused'].includes(current.phase)) throw new Error('This assessment is not in progress.');
    Object.assign(next, { phase: 'marking', activeSectionIndex: Math.max(0, current.activeSectionIndex), previousPhase: null, endedAt: next.updatedAt });
  } else throw new Error('Unknown assessment action.');
  record.delivery = next;
  writeJsonAtomic(recPath(id), record);
  return record;
}

function draftProgress(record) {
  const state = deliveryState(record);
  const section = state.mode === 'live' && state.activeSectionIndex >= 0 ? (record.sections || [])[state.activeSectionIndex] : null;
  const drafts = loadDrafts(record.id).filter(draft=>!isAbsent(record,draft.studentId));
  return {
    draftCount: drafts.length,
    readyCount: section ? drafts.filter(draft => (draft.completedSectionIds || []).includes(section.id)).length : 0,
    activeSectionId: section && section.id || null,
  };
}

function sanitizeProjectPresentationText(value) {
  const key = '(?:[a-z0-9]|f\\d{1,2}|enter|return|backspace|delete|tab|escape|esc|home|end|left|right|up|down)';
  const modifiers = '(?:(?:shift|alt|option)(?:\\s*\\+\\s*|\\s*-\\s*|\\s+))*';
  const replacement = (_match, pressedKey) => {
    const action = ({ c: 'copy', v: 'paste', x: 'cut', s: 'save', z: 'undo', y: 'redo' })[String(pressedKey || '').toLowerCase()];
    return action ? `${action} using the keyboard` : 'the keyboard command';
  };
  return String(value || '')
    .replace(new RegExp(`\\b(?:ctrl|control|cmd|command)(?:\\s*\\+\\s*|\\s*-\\s*|\\s+)${modifiers}(${key})\\b`, 'gi'), replacement)
    .replace(new RegExp(`⌘\\s*(?:\\+\\s*|-\\s*)?${modifiers}(${key})\\b`, 'gi'), replacement)
    .trim();
}

function safeProjectPresentationLines(value) {
  return String(value || '').split(/\n+/)
    .map(line => sanitizeProjectPresentationText(line))
    .filter(Boolean)
    .filter(line => !/\b(?:answer key|correct answer|model answer|marking (?:guide|guidance|scheme)|teacher[- ]only|rubric|worked solution)\b/i.test(line));
}

function presentationSlides(record) {
  if (!record || record.type !== 'assessment') throw new Error('Assessment not found.');
  const isTest = ['test','quiz'].includes(record.assessmentType);
  const assessmentLabel=record.assessmentType==='quiz'?'quiz':'test';
  const slides = [{
    kind: 'title', title: isTest ? `${record.subject || 'Assessment'} ${assessmentLabel}` : sanitizeProjectPresentationText(record.title),
    subtitle: `${record.subject || ''}${record.grade ? ` · ${record.grade}` : ''} · ${record.totalMarks || 0} marks`,
    bullets: [],
  }];
  slides.push({
    kind: 'overview', title: isTest ? (assessmentLabel==='quiz'?'Quiz overview':'Test overview') : 'Project overview',
    subtitle: isTest ? 'Listen for instructions before you begin.' : 'Follow each stage and check your progress.',
    bullets: (record.sections || []).map((section, index) => {
      const title = !isTest && section.type === 'practical'
        ? sanitizeProjectPresentationText(section.title)
        : assessmentSectionLabel(section.type);
      return `${index + 1}. ${title} · ${section.marks} marks`;
    }),
  });
  if (isTest) {
    slides.push({
      kind: 'instructions', title: 'Before you begin', subtitle: '',
      bullets: ['Wait until your teacher starts the section.', 'Read the assessment privately on your device.', 'Use only the materials your teacher permits.'],
    });
  } else {
    const instructions = safeProjectPresentationLines(record.content && record.content.instructions);
    if (instructions.length) slides.push({ kind: 'instructions', title: 'Before you begin', subtitle: '', bullets: instructions });
  }
  for (const [index, section] of (record.sections || []).entries()) {
    const safeInstructions = safeProjectPresentationLines(section.instructions);
    let bullets;
    let title;
    if (isTest) {
      // Shared test slides never include question text, options, answers, or
      // rubric criteria. Even teacher-entered section instructions stay
      // private because they may contain assessed procedures or hints.
      const count = (section.items || []).length;
      title = `${index + 1}. ${assessmentSectionLabel(section.type)}`;
      if (section.type === 'mcq') bullets = [`Answer ${count} multiple-choice ${count === 1 ? 'question' : 'questions'} independently in LessonScope.`];
      else if (section.type === 'practical') bullets = ['Begin only when your teacher starts this section.', 'Complete the assessed task independently.'];
      else bullets = [`Complete ${count} ${assessmentSectionLabel(section.type).toLowerCase()} ${count === 1 ? 'item' : 'items'} independently in LessonScope.`];
    } else if (section.type !== 'practical') {
      // Every marked written or multiple-choice item stays private on learner
      // devices. Shared project slides identify only the neutral phase type.
      const count = (section.items || []).length;
      title = `${index + 1}. ${assessmentSectionLabel(section.type)}`;
      bullets = [`Complete ${count} ${assessmentSectionLabel(section.type).toLowerCase()} ${count === 1 ? 'item' : 'items'} independently in LessonScope.`];
    } else {
      title = `${index + 1}. ${sanitizeProjectPresentationText(section.title)}`;
      // Item prompts are private assessment content, including practical
      // observation criteria that may look like ordinary student directions.
      // The shared board receives only explicitly public section instructions.
      bullets = safeInstructions.length
        ? safeInstructions
        : ['Complete this section independently when your teacher asks.'];
    }
    slides.push({
      kind: 'section', title,
      sectionIndex: index,
      subtitle: `${section.marks} marks · ${assessmentSectionLabel(section.type)}`,
      bullets,
    });
  }
  slides.push({ kind: 'finish', title: isTest ? 'Stop and wait' : 'Final check', subtitle: '', bullets: isTest ? ['Check that your work is saved.', 'Wait quietly for your teacher.'] : ['Check every required stage.', 'Save your work.', 'Submit when your teacher asks.'] });
  return slides;
}

function sanitizeLearnerAnswers(questions, rawAnswers) {
  const raw = rawAnswers && typeof rawAnswers === 'object' ? rawAnswers : {};
  const safe = {};
  for (const question of (questions || [])) {
    if (!Object.prototype.hasOwnProperty.call(raw, question.id) || question.kind === 'practical') continue;
    const value = raw[question.id];
    if (question.kind === 'codequest') {
      try { safe[question.id] = assessmentCodeQuest.answer(value, question.activity); } catch {}
    } else if (question.kind === 'data-table') {
      try { safe[question.id] = assessmentDataTable.answer(question.activity, value); } catch {}
    } else if (question.kind === 'mcq') {
      const number = typeof value === 'number'
        ? value
        : typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value.trim()) : NaN;
      if (Number.isInteger(number) && number >= 0 && number < (question.options || []).length) safe[question.id] = number;
    } else {
      safe[question.id] = String(value == null ? '' : value).slice(0, 20000);
    }
  }
  return safe;
}

function incompleteAssessmentAnswers(questions, answers) {
  const supplied = answers && typeof answers === 'object' ? answers : {};
  return (questions || []).filter(question => {
    if (question.kind === 'practical') return false;
    const value = supplied[question.id];
    if (['codequest','data-table'].includes(question.kind)) return !Array.isArray(value);
    if (question.kind === 'mcq') {
      return !Number.isInteger(value) || value < 0 || value >= (question.options || []).length;
    }
    return !String(value == null ? '' : value).trim();
  });
}

function assessmentSectionLabel(type) {
  return ({ mcq: 'Multiple choice', 'short-answer': 'Short answer', 'extended-response': 'Extended response', practical: 'Practical / observation' })[type] || 'Assessment section';
}

function assessmentReleaseReadiness(record, expectedStudentIds = []) {
  if (!record || record.type !== 'assessment') return { ready: true, pendingGrades: 0, submissions: 0 };
  const submissions = loadSubmissions(record.id).filter(sub=>!isAbsent(record,sub.studentId));
  const submittedIds = new Set(submissions.map(submission => normalizeStudentId(submission.studentId)));
  const missingStudents = [...new Set((expectedStudentIds || []).map(normalizeStudentId).filter(Boolean))].filter(id => !isAbsent(record,id) && !submittedIds.has(id));
  if (missingStudents.length) {
    return {
      ready: false, pendingGrades: 0, submissions: submissions.length, missingStudents: missingStudents.length,
      missingStudentIds: missingStudents,
      reason: `${missingStudents.length} student${missingStudents.length === 1 ? ' has' : 's have'} not submitted yet.`,
    };
  }
  if (!submissions.length) return { ready: false, pendingGrades: 0, submissions: 0, reason: 'Wait for at least one student submission before releasing results.' };
  let pendingGrades = 0;
  for (const sub of submissions) {
    for (const question of record.content.questions || []) {
      const grade = (sub.grades || {})[question.id];
      const confirmed = grade && (grade.source === 'auto' || grade.source === 'teacher' || grade.source === 'ai-confirmed');
      if (!confirmed) pendingGrades += 1;
    }
  }
  return {
    ready: pendingGrades === 0, pendingGrades, submissions: submissions.length,
    reason: pendingGrades ? `Review ${pendingGrades} pending grade${pendingGrades === 1 ? '' : 's'} before releasing results.` : '',
  };
}

function assessmentMarkingSummary(record) {
  if (!record || record.type !== 'assessment') return null;
  if (record.status === 'draft') {
    return { state: 'draft', label: 'Draft', detail: 'Not published yet.', submissions: 0, expected: 0, pendingGrades: 0 };
  }
  const expectedIds = Array.isArray(record.rosterSnapshot) ? record.rosterSnapshot.filter(student=>!isAbsent(record,student.id)).map(student => student && student.id).filter(Boolean) : [];
  const submissions = loadSubmissions(record.id).filter(sub=>!isAbsent(record,sub.studentId));
  const readiness = assessmentReleaseReadiness(record, expectedIds);
  const expected = expectedIds.length || submissions.length;
  if (deliveryState(record).mode === 'manual') {
    return { state: submissions.length < expected ? 'needs-marking' : 'ready',
      label: record.teacherMarked ? 'Marked' : 'Teacher marking',
      detail: `${submissions.length}/${expected} learners marked.`, submissions: submissions.length, expected };
  }
  if (isReleased(record)) {
    return {
      state: 'released',
      label: 'Released',
      detail: `${submissions.length}/${expected || submissions.length} learners marked and visible.`,
      submissions: submissions.length,
      expected,
      pendingGrades: readiness.pendingGrades || 0,
      missingStudents: readiness.missingStudents || 0,
    };
  }
  if (!submissions.length) {
    return {
      state: 'not-started',
      label: 'Not submitted',
      detail: expected ? `Waiting for ${expected} learner${expected === 1 ? '' : 's'}.` : 'No learner submissions yet.',
      submissions: 0,
      expected,
      pendingGrades: 0,
      missingStudents: expected,
    };
  }
  if (readiness.missingStudents) {
    return {
      state: 'incomplete',
      label: 'Still writing',
      detail: `${submissions.length}/${expected} learners submitted. ${readiness.missingStudents} missing.`,
      submissions: submissions.length,
      expected,
      pendingGrades: readiness.pendingGrades || 0,
      missingStudents: readiness.missingStudents,
    };
  }
  if (readiness.pendingGrades) {
    return {
      state: 'needs-marking',
      label: 'Needs marking',
      detail: `${readiness.pendingGrades} grade${readiness.pendingGrades === 1 ? '' : 's'} pending.`,
      submissions: submissions.length,
      expected,
      pendingGrades: readiness.pendingGrades,
      missingStudents: 0,
    };
  }
  return {
    state: 'marked',
    label: 'Marked',
    detail: `${submissions.length}/${expected || submissions.length} learners marked. Results hidden until released.`,
    submissions: submissions.length,
    expected,
    pendingGrades: 0,
    missingStudents: 0,
  };
}

function filterAssignmentEvidenceForRoster(rows, rosterId) {
  return (rows || []).filter(row => row && row.rosterId === rosterId);
}

// ── Verdict cache: per-question list of gradings, some teacher-confirmed ───
function loadVerdicts(id) {
  try { return JSON.parse(fs.readFileSync(verdictsPath(String(id)), 'utf8')); } catch { return {}; }
}
function saveVerdicts(id, v) {
  fs.mkdirSync(DIR, { recursive: true });
  writeJsonAtomic(verdictsPath(id), v);
}

function normalizeAnswer(text) {
  return String(text || '').toLowerCase().trim().replace(/[^\w\s]/g, '').replace(/\s+/g, ' ');
}

// Only reuse a CONFIRMED verdict, and only on an exact normalized-text match —
// never guesses off a fuzzy/semantic match. Returns null on a miss (caller
// falls back to a fresh AI grading call).
function findConfirmedVerdict(id, questionId, answerText) {
  const v = loadVerdicts(id);
  const list = v[questionId] || [];
  const norm = normalizeAnswer(answerText);
  if (!norm) return null;
  return list.find(e => e.confirmed && e.normalizedAnswer === norm) || null;
}

// Store a grading result keyed on the exact normalized answer text for this
// question. `confirmed` starts false for a fresh AI verdict — it only becomes
// reusable once a teacher confirms/corrects it (see confirmVerdict below).
function recordVerdict(id, questionId, { answerText, marksAwarded, verdict, rationale, confirmed = false, source = 'ai' }) {
  const v = loadVerdicts(id);
  const list = v[questionId] || (v[questionId] = []);
  const norm = normalizeAnswer(answerText);
  let entry = list.find(e => e.normalizedAnswer === norm);
  if (entry) Object.assign(entry, { marksAwarded, verdict, rationale, confirmed, source });
  else list.push({ normalizedAnswer: norm, marksAwarded, verdict, rationale, confirmed, source });
  saveVerdicts(id, v);
  return entry;
}

function assessmentQuestionKey(question) {
  return JSON.stringify([
    question.kind, String(question.question || '').normalize('NFC').trim().replace(/\s+/g, ' '),
    question.marks, question.options, question.correctIndex, question.answerKey, question.activity
  ]);
}

function assessmentQuestionSetKey(record) {
  const questions = (record.content?.questions || []).map(assessmentQuestionKey).sort();
  return crypto.createHash('sha256').update(JSON.stringify(questions)).digest('hex');
}

function listTeacherAssignments(teacherId, { includeDeletion = false } = {}) {
  fs.mkdirSync(DIR, { recursive: true });
  return fs.readdirSync(DIR)
    .filter(isAssignmentFile)
    .map(f => { try { return JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); } catch { return null; } })
    .filter(a => a && a.teacherId === teacherId)
    .map(a => ({
      needsAssessmentControls:a.type==='quiz',
      ...(a.type === 'assessment' ? { questionSetKey: assessmentQuestionSetKey(a) } : {}),
      id: a.id, type: a.type, title: a.title, subject: a.subject, topic: a.topic, grade: a.grade,
      assessmentType: a.assessmentType || null, totalMarks: a.totalMarks || null,
      sectionCount: Array.isArray(a.sections) ? a.sections.length : null,
      version: a.version || null, status: a.status || null, finalisedAt: a.finalisedAt || null,
      ...(a.activityTemplate ? { activityTemplate: a.activityTemplate } : {}),
      ...(a.lessonPolicy ? { lessonPolicy: a.lessonPolicy.mode } : {}),
      assessmentSeriesId: a.assessmentSeriesId || null, copiedFromAssessmentId: a.copiedFromAssessmentId || null,
      copyNeedsReview: !!a.copyNeedsReview,
      lessonWorkspaceId: a.lessonWorkspaceId || null, unitId: a.unitId || null, unitName: a.unitName || null,
      delivery: a.delivery || null,
      createdAt: a.createdAt, roomCode: a.roomCode, rosterId: a.rosterId, cutoffAt: a.cutoffAt,
      resultsReleased: isReleased(a),
      teacherMarked: !!a.teacherMarked || (a.type === 'assessment' && isReleased(a)),
      teacherMarkedAt: a.teacherMarkedAt || a.finalisedAt || null,
      schoolSystemCaptured: !!a.schoolSystemCaptured,
      schoolSystemCapturedAt: a.schoolSystemCapturedAt || null,
      submissions: loadSubmissions(a.id).filter(sub=>!isAbsent(a,sub.studentId)).length,
      marking: assessmentMarkingSummary(a),
      contentEditable: assessmentContentEditable(a) || legacyContentEditable(a),
      ...(includeDeletion ? { deletionBlockedReason: assignmentDeletionBlock(a) } : {}),
    }))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

function reassignRoster(teacherId, fromRosterId, toRosterId, rosterSnapshot) {
  if (!fs.existsSync(DIR) || !fromRosterId || !toRosterId || fromRosterId === toRosterId) return [];
  const changed = [];
  for (const file of fs.readdirSync(DIR).filter(isAssignmentFile)) {
    const filePath = path.join(DIR, file);
    let record;
    try { record = JSON.parse(fs.readFileSync(filePath, 'utf8')); } catch { continue; }
    if (record.teacherId !== teacherId || record.rosterId !== fromRosterId) continue;
    record.rosterId = toRosterId;
    if (record.type === 'assessment' && Array.isArray(rosterSnapshot) && rosterSnapshot.length) {
      record.rosterSnapshot = normalizeRosterSnapshot(rosterSnapshot);
    }
    writeJsonAtomic(filePath, record);
    changed.push(record.id);
  }
  return changed;
}

// Assessment cohorts are snapshots so membership cannot drift after
// publication. A name correction is safe to carry into those snapshots because
// it leaves the student identity and cohort membership unchanged.
function renameAssessmentStudent(teacherId, rosterId, studentId, name) {
  const wanted = normalizeStudentId(studentId);
  let updated = 0;
  for (const summary of listTeacherAssignments(teacherId)) {
    if (summary.type !== 'assessment' || summary.rosterId !== rosterId) continue;
    const record = getAssignment(summary.id);
    if (!record || !Array.isArray(record.rosterSnapshot)) continue;
    const student = record.rosterSnapshot.find(item => normalizeStudentId(item.id) === wanted);
    if (!student || student.name === name) continue;
    student.name = name;
    writeJsonAtomic(recPath(record.id), record);
    updated += 1;
  }
  return updated;
}

module.exports = {
  setSchoolSystemCaptured, setTeacherScopeTasks, acknowledgeTeacherScopeTasks,
  isAbsent, setAttendance, addAssessmentLearners,
  enableQuizAssessmentControls, legacyContentEditable, updateLegacyContent, createAssignment, createAssessment, copyAssessmentToRoster, normalizeAssessment, getAssignment, updateAssignmentCutoff, updateAssessmentRoster, updateAssessmentContent, assessmentContentEditable, getRoomCode,
  publishedAssessmentGenerationContext, currentLessonWindow, lessonEligible, manageLesson, setLessonTask, checkLessonAccess, makeupWindowFor, makeupLearners, openMakeupWindow, closeMakeupWindow,
  releaseResults, setTeacherMarked, isReleased,
  pendingAIMarks, acceptAllAIMarks, assessmentIsFinalised, saveSubmission, saveNewSubmission, getSubmissions, getSubmission, reassignRoster,
  assessmentReleaseReadiness, assessmentMarkingSummary, loadDrafts, getDraft, saveDraft, saveDraftGrade, deliveryState, learnerSectionProgress, learnerQuestionProgress, questionAnswerProgress, updateDelivery, draftProgress, presentationSlides,
  sanitizeLearnerAnswers, incompleteAssessmentAnswers, filterAssignmentEvidenceForRoster,
  findConfirmedVerdict, recordVerdict, normalizeAnswer, normalizeStudentId, renameAssessmentStudent,
  listTeacherAssignments, deleteEmptyAssignment, assessmentQuestionKey, assessmentQuestionSetKey,
};
