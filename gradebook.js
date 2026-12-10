// Cross-assessment marks aggregation: pulls a teacher's assignments and games
// together into one class gradebook (students × assessments), plus the numbers
// teachers actually ask for — per-student and per-assessment averages, a class
// average, and who hasn't done each thing yet.
//
// A gradebook is per class (roster). Free-form assignments/games (no rosterId)
// have no fixed student list, so they're excluded — they can't be gradebooked.
const XLSX = require('xlsx');
const ExcelJS = require('exceljs');
const { patchWorkbookMarks } = require('./school-template');
const games = require('./games');
const assignments = require('./assignments');
const roster = require('./roster');
function gradebookGames(userId) {
  const entries = games.listTeacherGames(userId, { includeDeleted: true }).flatMap(game => {
    const entries = (!game.deletedAt && game.mode !== 'colonyquest') || game.plays ? [game] : [];
    for (const run of games.colonyQuestMarkRuns(game.id)) {
      const learners = new Map();
      for (const answer of run.answers || []) {
        const id = games.normalizeStudentId(answer.studentId);
        if (!id || typeof answer.correct !== 'boolean') continue;
        const result = learners.get(id) || { studentId: id, name: answer.studentName, score: 0, total: 0, at: run.at };
        result.total++; if (answer.correct) result.score++;
        learners.set(id, result);
      }
      if (!learners.size) continue;
      entries.push({ ...game, id: game.id + ':smartboard:' + run.startedAt, lessonTitle: game.lessonTitle + ' · Smartboard', createdAt: run.startedAt,
        rosterId: run.rosterIds?.[0] || game.rosterId, rosterIds: run.rosterIds || games.getRosterIds(game), smartboardResults: [...learners.values()] });
    }
    return entries;
  });
  const moon = require('./moonquest').createStore();
  for (const session of moon.sessions().filter(s => s.teacherId === userId && !s.test && s.rosterId)) {
    const report = moon.report(session.id, userId);
    const results = report.summary.learners.filter(s => s.assessed > 0).map(s => ({ studentId: s.id, name: s.name, score: s.finalCorrect, total: s.assessed, at: session.createdAt, rosterId: session.rosterId }));
    if (!results.length) continue;
    entries.push({ id: 'moonquest:' + session.id, rosterId: session.rosterId, rosterIds: [session.rosterId], lessonTitle: session.game.title + ' · MoonQuest', subject: session.game.subject, createdAt: new Date(session.createdAt).toISOString(), defaultWeight: 0, smartboardResults: results });
  }
  return entries;
}
const gameMarks = game => game.smartboardResults || games.getResults(game.id);
const FINAL_ASSESSMENT_GRADE_SOURCES = new Set(['auto', 'teacher', 'ai-confirmed']);

// Releasing controls only what learners can see. A complete, valid item-level
// mark is official teacher evidence as soon as it is saved, so LessonScope and
// TeacherScope analysis must not downgrade it merely because it is hidden from
// learners. This helper is retained for record locking and release history.
function isFinalisedAssessment(record) {
  if (!record) return false;
  if (record.type !== 'assessment') return true;
  return record.resultsReleased === true
    && record.status === 'finalised'
    && Boolean(String(record.finalisedAt || '').trim());
}

function isAssessmentOnRecord(record) {
  if (!record || record.type !== 'assessment') return true;
  return record.teacherMarked === true || isFinalisedAssessment(record);
}

// Return one canonical score for a submission, or null while any assessment
// item still needs a teacher decision. Assessment totals are rebuilt from the
// item grades rather than trusting a possibly stale submission total, except
// for historical totals already released under the legacy quiz rules.
// Legacy quizzes allowed teachers to release their stored totals without
// rewriting every AI item as teacher-confirmed. Preserve that prior approval
// when shared assessment controls are added; never grandfather newer work.
function historicalReleasedQuizResult(record,sub){
  const migration=record.legacyQuiz,original=migration?.original;
  if(original?.type!=='quiz')return null;
  const upgradedAt=Date.parse(migration.upgradedAt),submittedAt=Date.parse(sub.submittedAt),cutoff=Date.parse(original.cutoffAt);
  if(!Number.isFinite(upgradedAt)||!Number.isFinite(submittedAt)||submittedAt>upgradedAt)return null;
  if(!original.resultsReleased&&!(Number.isFinite(cutoff)&&cutoff<=upgradedAt))return null;
  const before=original.content?.questions||[],after=record.content?.questions||[];
  if(!before.length||before.length!==after.length||before.some((q,i)=>q.id!==after[i].id||Number(q.marks)!==Number(after[i].marks)))return null;
  const mark=Number(sub.totalMarks),max=Number(sub.maxMarks),total=before.reduce((sum,q)=>sum+Number(q.marks),0);
  if(sub.totalMarks==null||sub.maxMarks==null||!Number.isFinite(mark)||!Number.isFinite(max)||max<=0||mark<0||mark>max||max!==total||Number(record.totalMarks)!==total)return null;
  return {mark,max};
}

function teacherSubmissionResult(record, sub) {
  if (!record || !sub || assignments.isAbsent(record,sub.studentId)) return null;
  if (record.type !== 'assessment') {
    const mark = Number(sub.totalMarks) || 0;
    const max = Number(sub.maxMarks) || 0;
    return { mark, max };
  }
  const questions = record.content && Array.isArray(record.content.questions)
    ? record.content.questions
    : [];
  if (!questions.length) return null;

  let mark = 0;
  let itemTotal = 0;
  for (const question of questions) {
    const grade = (sub.grades || {})[question.id];
    const awarded = Number(grade && grade.marksAwarded);
    const available = Number(question.marks);
    if (!grade || !FINAL_ASSESSMENT_GRADE_SOURCES.has(grade.source))return historicalReleasedQuizResult(record,sub);
    if (grade.marksAwarded == null || grade.marksAwarded === ''
      || !Number.isFinite(awarded) || !Number.isFinite(available)
      || available <= 0 || awarded < 0 || awarded > available) return null;
    mark += awarded;
    itemTotal += available;
  }

  const configuredTotal = Number(record.totalMarks);
  if (Number.isFinite(configuredTotal) && configuredTotal > 0 && configuredTotal !== itemTotal) return null;
  return { mark, max: configuredTotal > 0 ? configuredTotal : itemTotal };
}

function assignmentRecord(summary) {
  return assignments.getAssignment(summary.id) || summary;
}

function objectiveEvidenceForSubmission(record, sub) {
  if (!record || record.type !== 'assessment') return [];
  const objectiveText = new Map((record.objectives || []).map(objective => [objective.id, objective.text]));
  return (record.content && Array.isArray(record.content.questions) ? record.content.questions : []).flatMap(question => {
    const grade = (sub.grades || {})[question.id] || {};
    if (!FINAL_ASSESSMENT_GRADE_SOURCES.has(grade.source)) return [];
    const teacherConfirmed = grade.source === 'teacher' || grade.source === 'ai-confirmed';
    return (question.objectiveIds || []).map(objectiveId => ({
      objectiveId, objective: objectiveText.get(objectiveId) || objectiveId,
      sectionId: question.sectionId || null, section: question.sectionTitle || null,
      itemId: question.id, item: question.question, evidenceType: question.kind,
      score: Number(grade.marksAwarded) || 0, total: question.marks,
      percentage: question.marks > 0 ? Math.round(((Number(grade.marksAwarded) || 0) / question.marks) * 100) : 0,
      teacherConfirmed, automaticallyMarked: grade.source === 'auto',
      source: grade.source, at: record.finalisedAt || sub.submittedAt || record.createdAt,
    }));
  });
}

function boundedText(value, max = 700) {
  return String(value == null ? '' : value).trim().slice(0, max);
}

function submittedAnswer(sub, question, index) {
  const answers = sub && sub.answers;
  if (Array.isArray(answers)) return answers[index];
  if (answers && typeof answers === 'object') return answers[question.id];
  return undefined;
}

function answerDisplay(question, answer) {
  if (answer === undefined || answer === null || answer === '') return '';
  if (question.kind === 'mcq' && Array.isArray(question.options)) {
    const selectedIndex = Number(answer);
    if (Number.isInteger(selectedIndex) && selectedIndex >= 0 && selectedIndex < question.options.length) {
      return boundedText(question.options[selectedIndex], 500);
    }
  }
  if (question.kind === 'codequest' && Array.isArray(answer)) return boundedText(answer.map(block => block.op).join(' → '), 500);
  if (question.kind === 'data-table' && Array.isArray(answer)) return boundedText(question.activity.inputs.map((input, index) => input.label + ': ' + (answer[index] ?? 'No response')).join('; '), 500);
  return boundedText(answer, 500);
}

// Question-level evidence is deliberately separate from objective evidence:
// every covered item survives the LessonScope -> TeacherScope sync, even when
// a teacher did not map that item to a tracker objective. Unmarked responses
// remain coverage-only evidence and therefore cannot inflate progress.
function distributeAssessmentAdjustment(items, adjustment) {
  const direction = Math.sign(adjustment);
  let remaining = Math.round(Math.abs(adjustment) * 100);
  const eligible = items.filter(item => item.score > 0 && (direction < 0 || item.score < item.total))
    .map(item => ({ ...item, change: 0, room: Math.round((direction < 0 ? item.score : item.total - item.score) * 100) }));
  if (eligible.reduce((sum, item) => sum + item.room, 0) < remaining) return null;
  while (remaining > 0) {
    for (const item of eligible) {
      const step = Math.min(100, remaining, item.room);
      item.change += step;
      item.room -= step;
      remaining -= step;
    }
  }
  return eligible.filter(item => item.change).map(({ itemId, item, score, total, change }) => ({
    itemId, item, score, total, reportedScore: Math.round(score * 100 + direction * change) / 100,
  }));
}

function questionEvidenceForSubmission(record, sub) {
  if (!record || !sub) return [];
  const questions = record.content && Array.isArray(record.content.questions)
    ? record.content.questions
    : [];
  const objectiveText = new Map((record.objectives || []).map(objective => [objective.id, objective.text]));
  return questions.map((question, index) => {
    const answer = submittedAnswer(sub, question, index);
    const grade = (sub.grades || {})[question.id] || (sub.observationGrades || {})[question.id] || {};
    const available = Number(question.marks);
    let awarded = grade.marksAwarded === null || grade.marksAwarded === undefined || grade.marksAwarded === ''
      ? NaN
      : Number(grade.marksAwarded);
    let source = boundedText(grade.source, 80);
    let automaticallyMarked = source === 'auto';

    if (!Number.isFinite(awarded) && question.kind === 'mcq' && answer !== null && answer !== undefined && answer !== '' && Number.isInteger(Number(answer))) {
      awarded = Number(answer) === Number(question.correctIndex) ? available : 0;
      source = 'auto';
      automaticallyMarked = true;
    }
    const scored = Number.isFinite(available) && available > 0 && Number.isFinite(awarded);
    const score = scored ? Math.max(0, Math.min(available, awarded)) : null;
    const expectedAnswer = question.kind === 'mcq' && Array.isArray(question.options)
      ? question.options[Number(question.correctIndex)]
      : question.answerKey;
    const objectiveIds = Array.isArray(question.objectiveIds) ? question.objectiveIds : [];
    return {
      itemId: question.id || `question-${index + 1}`,
      item: boundedText(question.question, 700),
      sectionId: question.sectionId || null,
      section: question.sectionTitle || null,
      evidenceType: question.kind || 'text',
      ...(question.kind === 'data-table' && Array.isArray(grade.criteria) ? {
        fields: grade.criteria.flatMap((criterion, index) => {
          const input = question.activity?.inputs?.[index];
          if (!input || !Number.isFinite(criterion.awarded) || criterion.awarded < 0 ||
              criterion.max !== input.marks || criterion.awarded > input.marks) return [];
          return [{ id: String(index), label: boundedText(input.label, 300),
            response: boundedText(criterion.response ?? '', 500), score: criterion.awarded, total: input.marks,
            source: criterion.source || 'marked' }];
        })
      } : {}),
      objectiveIds,
      objectives: objectiveIds.map(id => objectiveText.get(id) || id),
      attempted: answer !== undefined && answer !== null && answer !== '' || scored,
      attemptCount: answer !== undefined && answer !== null && answer !== '' || scored ? 1 : 0,
      supportUsed: false,
      studentResponse: answerDisplay(question, answer),
      expectedAnswer: boundedText(expectedAnswer, 500),
      score,
      total: Number.isFinite(available) && available > 0 ? available : null,
      percentage: scored ? Math.round((score / available) * 100) : null,
      correct: scored ? score === available : null,
      teacherConfirmed: source === 'teacher' || source === 'ai-confirmed',
      automaticallyMarked,
      source: source || 'submitted',
      rationale: boundedText(grade.rationale, 500),
      ...(Array.isArray(grade.processEvidence) && grade.processEvidence.length ? { processEvidence: grade.processEvidence.slice(0, 4).map(note => boundedText(note, 250)) } : {}),
      at: record.finalisedAt || sub.submittedAt || record.createdAt,
    };
  }).filter(item => item.item);
}

function gameQuestionEvidence(game, result) {
  if (!game || !result || !Array.isArray(game.questions)) return [];
  return game.questions.map((question, index) => {
    const answer = Array.isArray(result.answers) ? result.answers[index]
      : result.answers && typeof result.answers === 'object' ? result.answers[index] ?? result.answers[`q${index}`] : undefined;
    const selectedIndex = Number(answer);
    const attempted = Number.isInteger(selectedIndex) && selectedIndex >= 0 && selectedIndex < (question.options || []).length;
    const correct = attempted ? selectedIndex === Number(question.correctIndex) : null;
    const fishAttempts = Array.isArray(result.fishquest && result.fishquest.attempts)
      ? result.fishquest.attempts.filter(item => Number(item.questionIndex) === index)
      : [];
    return {
      itemId: `question-${index + 1}`,
      item: boundedText(question.question, 700),
      evidenceType: 'mcq',
      attempted,
      attemptCount: fishAttempts.length || (attempted ? 1 : 0),
      supportUsed: fishAttempts.some(item => item.outcome === 'timeout'),
      studentResponse: attempted ? boundedText(question.options[selectedIndex], 500) : '',
      expectedAnswer: boundedText((question.options || [])[Number(question.correctIndex)], 500),
      score: attempted ? (correct ? 1 : 0) : null,
      total: attempted ? 1 : null,
      percentage: attempted ? (correct ? 100 : 0) : null,
      correct,
      teacherConfirmed: false,
      automaticallyMarked: true,
      source: 'auto',
      rationale: boundedText(question.explanation, 500),
      at: result.at || game.createdAt,
    };
  }).filter(item => item.item);
}

const classNameKey = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const rosterStudentIds = record => new Set((record && record.students || []).map(student => roster.normalizeStudentId(student.id)).filter(Boolean));
function equivalentClassRosters(left, right) {
  if (!left || !right || classNameKey(left.name) !== classNameKey(right.name)) return false;
  const a = rosterStudentIds(left), b = rosterStudentIds(right);
  if (!a.size || !b.size) return false;
  let shared = 0;
  for (const id of a) if (b.has(id)) shared += 1;
  const union = new Set([...a, ...b]).size;
  return shared === a.size && shared === b.size
    || shared >= 5 && shared / Math.min(a.size, b.size) >= 0.8 && shared / union >= 0.7;
}

function relatedClassRosters(allRosters, selected) {
  const related = [selected];
  const included = new Set([selected.id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const candidate of allRosters) {
      if (included.has(candidate.id) || !related.some(item => equivalentClassRosters(item, candidate))) continue;
      included.add(candidate.id);
      related.push(candidate);
      changed = true;
    }
  }
  return related;
}

// The classes a teacher can open a gradebook for, with how much is in each.
function listClasses(userId) {
  const rosters = roster.listRosters(userId).map(item => roster.getRoster(userId, item.id)).filter(Boolean);
  const asgs = assignments.listTeacherAssignments(userId)
    .filter(assignment => assignment.type !== 'assessment' || assignment.teacherMarked || assignment.resultsReleased);
  const gms = gradebookGames(userId);
  const consumed = new Set();
  const classes = [];
  for (const r of rosters) {
    if (consumed.has(r.id)) continue;
    const group = relatedClassRosters(rosters, r);
    group.forEach(item => consumed.add(item.id));
    const rosterIds = new Set(group.map(item => item.id));
    const studentIds = new Set(group.flatMap(item => (item.students || []).map(student => sid(student.id))));
    const assignmentCount = new Set(asgs.filter(a => rosterIds.has(a.rosterId)).map(a => a.id)).size;
    const gameCount = new Set(gms.filter(g => [...rosterIds].some(id => games.hasRoster(g, id))).map(g => g.id)).size;
    classes.push({
      rosterId: r.id,
      rosterIds: [...rosterIds],
      name: r.name,
      students: studentIds.size,
      assignments: assignmentCount,
      games: gameCount,
    });
  }
  return classes.filter(c => c.assignments + c.games > 0 || c.students > 0);
}

// A percentage in [0,1] from a mark/max, guarding divide-by-zero.
const pctOf = (mark, max) => (max > 0 ? mark / max : 0);
const mean = arr => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
const sid = value => roster.normalizeStudentId(value);
const keyText = value => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const weightedMean = entries => {
  const usable = entries.filter(entry => entry && entry.pct != null && entry.weight > 0);
  const totalWeight = usable.reduce((sum, entry) => sum + entry.weight, 0);
  return totalWeight ? usable.reduce((sum, entry) => sum + entry.pct * entry.weight, 0) / totalWeight : null;
};

function manualMarkSections(record) {
  if (record.type !== 'assessment') return [];
  const sections = new Map();
  for (const question of record.content?.questions || []) {
    const maximum = Number(question.marks);
    if (!Number.isSafeInteger(maximum) || maximum <= 0) return [];
    const key = question.sectionId || 'assessment';
    const section = sections.get(key) || { title: question.sectionTitle || 'Assessment', max: 0 };
    section.max += maximum;
    sections.set(key, section);
  }
  const items = [...sections.values()];
  const maximum = items.reduce((sum, item) => sum + item.max, 0);
  return maximum > 0 && maximum === Number(record.totalMarks) ? items : [];
}

// The full students × assessments matrix for one class.
function buildGradebook(userId, rosterId) {
  const rs = roster.getRoster(userId, rosterId);
  if (!rs) return null;
  const allRosters = roster.listRosters(userId).map(item => roster.getRoster(userId, item.id)).filter(Boolean);
  const relatedRosters = relatedClassRosters(allRosters, rs);
  const rosterIds = new Set(relatedRosters.map(record => record.id));
  const studentsById = new Map();
  for (const record of relatedRosters) {
    for (const student of record.students || []) {
      const studentId = sid(student.id);
      if (!studentId) continue;
      const existing = studentsById.get(studentId);
      studentsById.set(studentId, existing ? { ...student, ...existing } : student);
    }
  }
  const students = [...studentsById.values()];
  const excludedIds = new Set(relatedRosters.flatMap(record => (record.gradebookExcludedIds || []).map(String)));
  const weights = {};
  for (const record of [...relatedRosters].reverse()) {
    for (const [id, weight] of Object.entries(record.gradebookWeights || {})) {
      const normalized = Math.min(10, Math.max(0, Number(weight)));
      if (id && Number.isFinite(normalized)) weights[String(id)] = normalized;
    }
  }
  for (const id of excludedIds) if (!(id in weights)) weights[id] = 0;
  const defaultWeights = {};
  const weightFor = id => {
    const key = String(id);
    return key in weights ? weights[key] : (defaultWeights[key] ?? 1);
  };

  const asgs = assignments.listTeacherAssignments(userId)
    .filter(a => rosterIds.has(a.rosterId))
    .map(a => ({ summary: a, record: assignmentRecord(a) }))
    .filter(({ record }) => isAssessmentOnRecord(record));
  // Smartboard marks use named learner turns only; team resources never become marks.
  const gms = gradebookGames(userId).filter(g => [...rosterIds].some(id => games.hasRoster(g, id)));

  for (const game of gms) if (game.defaultWeight !== undefined) defaultWeights[game.id] = game.defaultWeight;
  const assessments = [];
  const cells = {}; // studentId -> { assessmentId -> { mark, max, pct } }
  students.forEach(s => { cells[sid(s.id)] = {}; });

  for (const { summary: a, record } of asgs) {
    const assignmentRoster = relatedRosters.find(roster => roster.id === a.rosterId);
    const adjustments = assignmentRoster?.gradebookAdjustments || {};
    const manualMarks = assignmentRoster?.gradebookManualMarks || {};
    const sections = manualMarkSections(record);
    const manualMaximum = sections.length ? Number(record.totalMarks) : null;
    const eligibleLearners = rosterStudentIds(assignmentRoster);
    const byStu = Object.fromEntries(assignments.getSubmissions(a.id).map(x => [sid(x.studentId), x]));
    const pcts = [];
    students.forEach(s => {
      const studentId = sid(s.id);
      const sub = byStu[studentId];
      const result = teacherSubmissionResult(record, sub);
      const key = JSON.stringify([a.id, studentId]);
      if (!result) {
        const manual = manualMarks[key];
        if (!manual || !eligibleLearners.has(studentId) || manual.max !== manualMaximum) return;
        const { mark, max, note, updatedAt, version } = manual;
        const pct = pctOf(mark, max);
        cells[studentId][a.id] = { mark, max, pct, manual: { note, updatedAt, version } };
        pcts.push(pct);
        return;
      }
      const { mark: earnedMark, max } = result;
      const adjustment = adjustments[key] || 0;
      const mark = adjustment ? Math.round(Math.max(0, Math.min(max, earnedMark + adjustment)) * 100) / 100 : earnedMark;
      const pct = pctOf(mark, max);
      cells[studentId][a.id] = { mark, max, pct, ...(adjustment ? { earnedMark, adjustment } : {}) };
      pcts.push(cells[studentId][a.id].pct);
    });
    const weight = weightFor(a.id);
    assessments.push({ id: a.id, kind: 'assignment', type: a.type, title: a.title, weight, excluded: weight <= 0,
      provisional: false,
      teacherMarked: record.type === 'assessment' ? !!record.teacherMarked : true,
      officialRecordedAt: record.type === 'assessment' ? (record.teacherMarkedAt || null) : (record.createdAt || a.createdAt || null),
      learnerVisible: assignments.isReleased(record),
      at: record.type === 'assessment' ? (record.finalisedAt || record.createdAt || a.createdAt) : a.createdAt,
      ...(manualMaximum ? { manualMaximum, manualSections: sections, manualStudentIds: [...eligibleLearners] } : {}),
      average: mean(pcts), done: pcts.length });
  }

  for (const g of gms) {
    const byStu = Object.fromEntries(gameMarks(g)
      .filter(result => !result.rosterId || rosterIds.has(result.rosterId))
      .map(x => [sid(x.studentId), x]));
    const pcts = [];
    students.forEach(s => {
      const studentId = sid(s.id);
      const r = byStu[studentId];
      if (!r) return;
      const max = r.total || 0, pct = pctOf(r.score, max);
      cells[studentId][g.id] = { mark: r.score, max, pct };
      pcts.push(pct);
    });
    const weight = weightFor(g.id);
    assessments.push({ id: g.id, kind: 'game', type: 'game', title: g.lessonTitle, weight, excluded: weight <= 0, at: g.createdAt, average: mean(pcts), done: pcts.length });
  }

  assessments.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));

  const rows = students.map(s => {
    const studentId = sid(s.id);
    const c = cells[studentId];
    const weighted = Object.entries(c).map(([id, x]) => ({ pct: x.pct, weight: weightFor(id) }));
    const done = weighted.filter(entry => entry.pct != null && entry.weight > 0).length;
    return { studentId, name: s.name, cells: c, average: weightedMean(weighted), done };
  });

  const classAverage = mean(rows.map(r => r.average).filter(x => x != null));
  return { rosterId, rosterIds: [...rosterIds], name: rs.name, students, assessments, rows, classAverage, excludedIds: Object.keys(weights).filter(id => weights[id] === 0), weights };
}

// Export the matrix as an .xlsx workbook (marks as "3/8", plus an average %).
function toWorkbook(gb) {
  const header = ['Student', ...gb.assessments.map(a => a.title), 'Average %'];
  const body = gb.rows.map(r => [
    r.name,
    ...gb.assessments.map(a => { const c = r.cells[a.id]; return c ? `${c.mark}/${c.max}` : ''; }),
    r.average != null ? Math.round(r.average * 100) : '',
  ]);
  const footer = ['Class average', ...gb.assessments.map(a => a.average != null ? Math.round(a.average * 100) + '%' : ''), gb.classAverage != null ? Math.round(gb.classAverage * 100) : ''];
  const ws = XLSX.utils.aoa_to_sheet([header, ...body, [], footer]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Marks');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

function schoolTemplateMaps(gb) {
  const byStudentId = new Map();
  const byName = new Map();
  const duplicateNames = new Set();
  const duplicateIds = new Set();
  for (const row of gb.rows || []) {
    const studentId = sid(row.studentId);
    if (studentId) {
      if (byStudentId.has(studentId)) duplicateIds.add(studentId);
      byStudentId.set(studentId, row);
    }
    const nameKey = keyText(row.name);
    if (!nameKey) continue;
    if (byName.has(nameKey)) duplicateNames.add(nameKey);
    byName.set(nameKey, row);
  }
  for (const key of duplicateNames) byName.delete(key);
  for (const key of duplicateIds) byStudentId.delete(key);
  return { byStudentId, byName };
}

function headerKey(value) {
  return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

function cellText(cell) {
  const value = cell && cell.value;
  if (value == null) return '';
  if (typeof value === 'object') {
    if (value.text != null) return String(value.text);
    if (value.result != null) return String(value.result);
    if (Array.isArray(value.richText)) return value.richText.map(part => part.text || '').join('');
  }
  return String(value);
}

function findSchoolTemplateColumns(sheet) {
  const aliases = {
    username: new Set(['username', 'student_id', 'studentid', 'learner_id', 'learnerid', 'student_code', 'studentcode', 'ma_hoc_sinh']),
    fullname: new Set(['fullname', 'full_name', 'student_name', 'studentname', 'learner_name', 'learnername', 'ho_va_ten_hoc_sinh', 'ho_ten']),
    final_grade: new Set(['final_grade', 'finalgrade', 'grade', 'mark', 'marks', 'score', 'diem_dat_duoc']),
    comment: new Set(['comment', 'comments', 'nhan_xet']),
  };
  const required = ['final_grade'];
  let best = null;
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (best || rowNumber > 20) return;
    const found = {};
    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const key = headerKey(cellText(cell));
      for (const [name, names] of Object.entries(aliases)) {
        if (names.has(key)) found[name] = colNumber;
      }
    });
    if (required.every(name => found[name]) && (found.username || found.fullname)) {
      best = { headerRow: rowNumber, ...found };
    }
  });
  return best;
}

function gradebookRowForTemplate(row, columns, maps) {
  const username = columns.username ? sid(cellText(row.getCell(columns.username))) : '';
  if (username && maps.byStudentId.has(username)) return { row: maps.byStudentId.get(username), match: 'student-id' };
  return null;
}

function isTemplateLabelRow(row, columns) {
  const values = [columns.username, columns.fullname, columns.final_grade, columns.comment]
    .map(col => col ? headerKey(cellText(row.getCell(col))) : '');
  return values.includes('username') || values.includes('fullname') || values.includes('final_grade')
    || values.includes('ten_dang_nhap') || values.includes('ho_va_ten_hoc_sinh') || values.includes('diem_dat_duoc');
}

async function fillSchoolTemplate(gb, templateBuffer, options = {}) {
  const assessmentId = String(options.assessmentId || '');
  if (assessmentId && !(gb.assessments || []).some(a => a.id === assessmentId)) {
    throw new Error('Select an assessment from this class.');
  }
  const maximum = Number(options.maximum);
  if (!assessmentId && (!Number.isFinite(maximum) || maximum <= 0)) {
    throw new Error('Enter the school assignment maximum score before exporting an average.');
  }
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(templateBuffer);
  const maps = schoolTemplateMaps(gb);
  let filled = 0;
  let skippedNoMark = 0;
  const unmatched = [];
  const matchedBy = { studentId: 0, name: 0 };
  const touchedSheets = [];
  const seenTemplateIds = new Set();
  const edits = new Map();

  for (const sheet of workbook.worksheets) {
    const columns = findSchoolTemplateColumns(sheet);
    if (!columns) continue;
    let sheetFilled = 0;
    sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber <= columns.headerRow) return;
      if (isTemplateLabelRow(row, columns)) return;
      const identityText = [columns.username, columns.fullname].map(col => col ? cellText(row.getCell(col)).trim() : '').filter(Boolean).join(' / ');
      if (!identityText) return;
      const templateId = columns.username ? sid(cellText(row.getCell(columns.username))) : '';
      if (templateId && seenTemplateIds.has(templateId)) throw new Error('The school template contains a duplicate student ID. Check row ' + rowNumber + '.');
      if (templateId) seenTemplateIds.add(templateId);
      const match = gradebookRowForTemplate(row, columns, maps);
      if (!match) {
        unmatched.push(identityText);
        return;
      }
      const cell = assessmentId ? match.row.cells?.[assessmentId] : null;
      const mark = assessmentId ? cell?.mark : (match.row.average == null ? null : Math.round(match.row.average * maximum * 100) / 100);
      if (mark == null) {
        skippedNoMark++;
        return;
      }
      const limit = assessmentId ? cell.max : maximum;
      if (!Number.isFinite(mark) || !Number.isFinite(limit) || limit <= 0 || mark < 0 || mark > limit) {
        throw new Error('A mark is outside its maximum score. Check the assessment before exporting.');
      }
      const target = row.getCell(columns.final_grade);
      if (target.value != null && target.value !== '') {
        throw new Error('Choose a blank marks template. Grade cell ' + target.address + ' already contains a value.');
      }
      if (!edits.has(sheet.name)) edits.set(sheet.name, new Map());
      edits.get(sheet.name).set(target.address, mark);
      filled++;
      sheetFilled++;
      matchedBy[match.match === 'student-id' ? 'studentId' : 'name']++;
    });
    if (sheetFilled) touchedSheets.push(sheet.name);
  }

  if (!touchedSheets.length) {
    throw new Error('No marks could be filled. Check that the template has username / Student ID and final_grade columns, and that the selected assessment has marks for those IDs.');
  }

  const buffer = patchWorkbookMarks(templateBuffer, edits);
  return { buffer, filled, skippedNoMark, unmatched, matchedBy, sheets: touchedSheets };
}

// ── Shared helpers for the external (/api/v1) API ──────────────────────────
// A single student's assessment history across games AND assignments, as a
// flat list of comparable rows. `teacherIds` scopes the search (one teacher
// for an OAuth token, all teachers for an admin key). Also surfaces the
// student's display name (rosters are the only place names live).
function gatherStudentResults(teacherIds, studentId) {
  studentId = sid(studentId);
  const rows = [];
  let name = null;
  for (const tid of teacherIds) {
    for (const g of gradebookGames(tid)) {
      for (const r of gameMarks(g)) {
        if (sid(r.studentId) !== studentId) continue;
        if (r.name && !name) name = r.name;
        rows.push({ kind: 'game', assessmentId: g.id, title: g.lessonTitle, subject: g.subject || null, topic: g.topic || null,
          mark: r.score, max: r.total, percentage: r.total > 0 ? Math.round((r.score / r.total) * 100) : 0, at: r.at });
      }
    }
    for (const a of assignments.listTeacherAssignments(tid)) {
      const record = assignmentRecord(a);
      for (const sub of assignments.getSubmissions(a.id)) {
        if (sid(sub.studentId) !== studentId) continue;
        const result = teacherSubmissionResult(record, sub);
        if (!result) continue;
        if (sub.name && !name) name = sub.name;
        rows.push({ kind: 'assignment', type: a.type, assessmentId: a.id, title: a.title, subject: a.subject || null, topic: a.topic || null,
          assessmentType: record.assessmentType || null, version: record.version || null,
          rosterId: record.rosterId || a.rosterId || null,
          lessonWorkspaceId: record.lessonWorkspaceId || a.lessonWorkspaceId || null,
          unitId: record.unitId || a.unitId || null,
          unitName: record.unitName || a.unitName || null,
          finalisedAt: record.finalisedAt || null,
          provisional: false,
          learnerVisible: assignments.isReleased(record),
          objectiveEvidence: objectiveEvidenceForSubmission(record, sub),
          questionEvidence: questionEvidenceForSubmission(record, sub),
          mark: result.mark, max: result.max, percentage: result.max > 0 ? Math.round((result.mark / result.max) * 100) : 0,
          at: record.type === 'assessment' ? (record.finalisedAt || sub.submittedAt || record.createdAt) : (sub.submittedAt || a.createdAt) });
      }
    }
  }
  // roster name fallback (a student may have results under a display name only)
  if (!name) {
    for (const tid of teacherIds) {
      for (const rs of roster.listRosters(tid)) {
        const full = roster.getRoster(tid, rs.id);
        const s = full && full.students.find(x => sid(x.id) === studentId);
        if (s) { name = s.name; break; }
      }
      if (name) break;
    }
  }
  rows.sort(require('./activity-time').newestActivityFirst);
  return { name, rows };
}

// A performance summary purpose-built for report-comment generation: an
// overall average plus per-subject strengths and weaknesses (which topics the
// student does best/worst in), across games and assignments together.
function summarizeStudent(rows) {
  const pct = arr => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null);
  const overall = {
    averagePercentage: pct(rows.map(r => r.percentage)),
    assessmentsCompleted: rows.length,
    gamesPlayed: rows.filter(r => r.kind === 'game').length,
    assignmentsCompleted: rows.filter(r => r.kind === 'assignment').length,
  };
  const bySubjectMap = {};
  for (const r of rows) {
    const subj = r.subject || 'general';
    (bySubjectMap[subj] ||= { subject: subj, pcts: [], topics: {} });
    bySubjectMap[subj].pcts.push(r.percentage);
    const t = r.topic || r.title || 'general';
    (bySubjectMap[subj].topics[t] ||= []).push(r.percentage);
  }
  const bySubject = Object.values(bySubjectMap).map(s => {
    const topicAvgs = Object.entries(s.topics).map(([topic, ps]) => ({ topic, percentage: pct(ps) }));
    topicAvgs.sort((a, b) => b.percentage - a.percentage);
    return {
      subject: s.subject,
      averagePercentage: pct(s.pcts),
      assessments: s.pcts.length,
      strongest: topicAvgs[0] || null,
      weakest: topicAvgs.length > 1 ? topicAvgs[topicAvgs.length - 1] : null,
    };
  }).sort((a, b) => b.averagePercentage - a.averagePercentage);
  return { overall, bySubject };
}

// Per-teacher list of assignment result rows (mirrors the games shape used by
// the existing /api/v1 endpoints), so assignments can be folded in alongside.
function assignmentProgressRows(teacherId, { includePending = false } = {}) {
  const out = [];
  for (const a of assignments.listTeacherAssignments(teacherId)) {
    const record = assignmentRecord(a);
    for (const sub of assignments.getSubmissions(a.id)) {
      const onRecord = isAssessmentOnRecord(record);
      const result = onRecord ? teacherSubmissionResult(record, sub) : null;
      if (!result && !includePending) continue;
      const finalised = isFinalisedAssessment(record);
      const objectiveEvidence = result ? objectiveEvidenceForSubmission(record, sub) : [];
      const questionEvidence = questionEvidenceForSubmission(record, sub);
      out.push({
        kind: 'assignment', type: a.type, assignmentId: a.id, rosterId: a.rosterId || null,
        studentId: sub.studentId, subject: a.subject || null, topic: a.topic || null, title: a.title,
        assessmentType: record.assessmentType || null, version: record.version || null,
        lessonWorkspaceId: record.lessonWorkspaceId || a.lessonWorkspaceId || null,
        unitId: record.unitId || a.unitId || null,
        unitName: record.unitName || a.unitName || null,
        finalisedAt: record.finalisedAt || null,
        teacherMarked: record.type === 'assessment' ? !!record.teacherMarked : true,
        officialRecordedAt: record.type === 'assessment' ? (record.teacherMarkedAt || null) : (sub.submittedAt || record.createdAt || null),
        provisional: false,
        learnerVisible: assignments.isReleased(record),
        status: result ? (finalised || assignments.isReleased(record) ? 'released' : 'marked')
          : !onRecord ? 'awaiting-teacher-confirmation' : 'awaiting-marking',
        teacherScopeQuestionIds: record.teacherScopeQuestionIds,
        objectiveEvidence,
        questionEvidence,
        mode: a.type === 'homework' ? 'homework' : 'classwork', activityId: `assignment:${a.id}`,
        score: result ? result.mark : null, total: result ? result.max : (record.totalMarks || sub.maxMarks || null),
        percentage: result && result.max > 0 ? Math.round((result.mark / result.max) * 100) : null,
        at: record.type === 'assessment' ? (record.finalisedAt || sub.submittedAt || record.createdAt) : (sub.submittedAt || a.createdAt),
      });
    }
  }
  return out;
}

function assignmentResultRows(teacherId) {
  return assignmentProgressRows(teacherId);
}

module.exports = { distributeAssessmentAdjustment, listClasses, buildGradebook, toWorkbook, fillSchoolTemplate, gatherStudentResults, summarizeStudent, assignmentResultRows, assignmentProgressRows, teacherSubmissionResult, isFinalisedAssessment, isAssessmentOnRecord, questionEvidenceForSubmission, gameQuestionEvidence };
