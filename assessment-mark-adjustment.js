const dataTable = require('./assessment-data-table');

function answerKey(value) {
  if (value == null || typeof value === 'string' && !value.trim()) return null;
  function normalize(item) {
    if (typeof item === 'string') return item.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
    if (Array.isArray(item)) return item.map(normalize);
    if (item && typeof item === 'object') return Object.fromEntries(Object.keys(item).sort().map(key => [key, normalize(item[key])]));
    return item;
  }
  return JSON.stringify(normalize(value));
}

function response(question, submission, fieldIndex) {
  const value = submission.answers?.[question.id];
  if (fieldIndex !== undefined) return Array.isArray(value) ? value[fieldIndex] : null;
  if (question.kind === 'mcq') return question.options?.[value] ?? null;
  return value;
}

function changeGrade(question, submission, marks, fieldIndex) {
  const field = fieldIndex === undefined ? null : question.kind === 'data-table' && question.activity?.inputs?.[fieldIndex];
  if (fieldIndex !== undefined && (!Number.isInteger(fieldIndex) || !field)) throw new Error('Answer field not found.');
  const max = field ? field.marks : question.marks;
  if (!Number.isSafeInteger(marks) || marks < 0 || marks > max) throw new Error('Enter a whole mark from 0 to ' + max + '.');
  const previous = submission.grades?.[question.id] || {};
  const grade = {...previous, source:'teacher'};
  if (field) {
    const automatic = dataTable.grade(question.activity, submission.answers[question.id]);
    grade.criteria = automatic.criteria.map((criterion, index) => {
      const saved = previous.criteria?.[index];
      const awarded = index === fieldIndex ? marks : Number.isFinite(saved?.awarded) ? saved.awarded : criterion.awarded;
      return {...criterion, awarded, met:awarded === criterion.max,
        ...(index === fieldIndex ? {source:'teacher'} : saved?.source ? {source:saved.source} : {})};
    });
    grade.marksAwarded = grade.criteria.reduce((sum, criterion) => sum + criterion.awarded, 0);
    grade.rationale = grade.criteria.map(criterion => criterion.label + ': ' + criterion.awarded + '/' + criterion.max).join(' · ');
  } else grade.marksAwarded = marks;
  grade.verdict = grade.marksAwarded === question.marks ? 'correct' : grade.marksAwarded === 0 ? 'incorrect' : 'partial';
  return {...submission, grades:{...submission.grades, [question.id]:grade},
    totalMarks:Object.entries({...submission.grades, [question.id]:grade}).reduce((sum, [, item]) => sum + (Number(item.marksAwarded) || 0), 0)};
}

module.exports = {answerKey, response, changeGrade};
