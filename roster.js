// Class roster management. Each teacher can have multiple named rosters.
// Stored at DATA_DIR/users/<teacherId>/rosters/<id>.json.
// A roster contains a list of { id, name } entries — "id" is the opaque
// Student ID (e.g. STU-99432); "name" is the real name that stays on the
// teacher's side only, never in the game results database. PIN/account
// state lives in student-account.js — one account per Student ID, global
// across every roster it appears in (not per-class).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DATA_DIR, writeJsonAtomic } = require('./storage');

// The other half of identifying a student: what to CALL them.
//
// normalizeStudentId makes an identity key — upper-cased, spaces removed — so
// that "ama okafor" and "Ama Okafor" are one person across attempts. That is
// right for a key and wrong for a name: used as one, a teacher opens their
// results and reads AMAOKAFOR.
//
// So a student who is not on a roster has their typed name kept as written,
// and only the key is normalised. Roster-backed classes ignore this entirely —
// there the real name comes from the roster.
function displayNameFrom(typed, fallback) {
  const name = String(typed || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  return name || fallback;
}

function normalizeStudentId(value) {
  return String(value || '').trim().replace(/\s+/g, '').toUpperCase();
}

function rosterDir(teacherId) {
  return path.join(DATA_DIR, 'users', teacherId, 'rosters');
}

function rosterPath(teacherId, id) {
  return path.join(rosterDir(teacherId), id + '.json');
}

// Parse a CSV string (studentId,name — header row optional).
// Returns [{ id, name }].
function parseCSV(text) {
  const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const out = [];

  // A header naming a gender column tells us the file really has three
  // columns, and then a plain split is safe. Without one we are guessing, and
  // the guess has to stay conservative: "S4,Okafor, Ama" is a name with a
  // comma in it, not a gender called "Ama".
  const headerCells = (lines[0] || '').split(',').map(c => c.replace(/^"|"$/g, '').trim().toLowerCase());
  const headed = headerCells[0] === 'studentid' || headerCells[0] === 'id';
  const genderIdx = headed ? headerCells.findIndex(c => c === 'gender' || c === 'sex') : -1;
  for (const line of lines) {
    const comma = line.indexOf(',');
    if (comma === -1) continue;
    const rawId = line.slice(0, comma).trim();
    let rest = line.slice(comma + 1).trim().replace(/^"|"$/g, '');
    let gender = '';

    if (genderIdx > 0) {
      // The header told us the shape, so every value is taken as written —
      // including ones that are neither male nor female.
      const cells = line.split(',').map(c => c.replace(/^"|"$/g, '').trim());
      gender = normalizeGender(cells[genderIdx]);
      const nameIdx = genderIdx === 1 ? -1 : 1;
      rest = nameIdx > 0 ? (cells[nameIdx] || '') : '';
    } else {
      // No header to go on. Only split off a tail that is unmistakably a
      // gender, so a name containing a comma survives intact.
      const lastComma = rest.lastIndexOf(',');
      if (lastComma !== -1) {
        const tail = normalizeGender(rest.slice(lastComma + 1).replace(/^"|"$/g, ''));
        if (tail === 'male' || tail === 'female') {
          gender = tail;
          rest = rest.slice(0, lastComma).trim().replace(/^"|"$/g, '');
        }
      }
    }
    const name = rest;
    if (!rawId || rawId.toLowerCase() === 'studentid' || rawId.toLowerCase() === 'id') continue;
    const id = normalizeStudentId(rawId);
    if (id) out.push({ id, name: name || id, ...(gender ? { gender } : {}) });
  }
  return out;
}

// Imports from the teacher dashboard and accepted shares use the same class identity.
function classNameKey(name) {
  const label = String(name || '').trim().normalize('NFC').toLowerCase().replace(/\s+/g, ' ');
  const section = /^(?:grade\s*)?(\d{1,2})\s*([a-z])\s*(\d{1,2})$/.exec(label);
  return section ? section.slice(1).join('') : label;
}

function importRoster(teacherId, input) {
  const name = String(input.name || 'Class roster').trim();
  const matches = listRosters(teacherId).filter(row => classNameKey(row.name) === classNameKey(name));
  if (matches.length > 1) throw Error('Several existing rosters have this name. Give the separate cohorts distinct names before importing.');
  return saveRoster(teacherId, input, matches.length ? getRoster(teacherId, matches[0].id) : null);
}

function saveRoster(teacherId, { name, students, csvText, organizationId }, existing = null) {
  fs.mkdirSync(rosterDir(teacherId), { recursive: true });
  const inputStudents = csvText ? parseCSV(csvText) : (Array.isArray(students) ? students : []);
  const seen = new Set();
  const parsedStudents = [];
  for (const s of inputStudents) {
    const id = normalizeStudentId(s && s.id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const gender = normalizeGender(s && s.gender);
    const schoolStudentId = String(s.schoolStudentId || '').trim().slice(0, 200);
    parsedStudents.push({ id, name: String((s && s.name) || id).trim() || id, ...(gender ? { gender } : {}),
      ...(schoolStudentId ? { schoolStudentId } : {}) });
  }
  if (!parsedStudents.length) throw new Error('No valid students found. Use format: studentId,name');
  if (existing) {
    const members = new Map(existing.students.map(student => [normalizeStudentId(student.id), student]));
    if (members.size && !parsedStudents.some(student => members.has(student.id))) {
      throw Error('A class with this name already exists with different student IDs. Check the IDs or give a separate cohort a distinct name.');
    }
    const schoolIds = new Map(existing.students.filter(s => s.schoolStudentId).map(s => [normalizeStudentId(s.schoolStudentId), normalizeStudentId(s.id)]));
    for (const student of parsedStudents) {
      const current = members.get(student.id);
      const schoolId = normalizeStudentId(student.schoolStudentId);
      if (schoolId && ((schoolIds.has(schoolId) && schoolIds.get(schoolId) !== student.id) ||
          (current?.schoolStudentId && normalizeStudentId(current.schoolStudentId) !== schoolId))) {
        throw Error('Student IDs conflict with the existing roster. Check the ID columns before importing.');
      }
      if (schoolId) schoolIds.set(schoolId, student.id);
      members.set(student.id, current ? { ...student, ...current,
        name: usableHumanName(current.name, current.id) || usableHumanName(student.name, student.id) || current.name
      } : student);
    }
    const updated = { ...existing, students: [...members.values()] };
    writeJsonAtomic(rosterPath(teacherId, existing.id), updated);
    return updated;
  }
  const id = crypto.randomUUID().split('-')[0];
  const record = {
    id,
    name: String(name || 'Class roster').trim(),
    students: parsedStudents,
    ...(organizationId ? { organizationId: String(organizationId) } : {}),
    createdAt: new Date().toISOString(),
  };
  writeJsonAtomic(rosterPath(teacherId, id), record);
  return record;
}

function usableHumanName(value, studentId) {
  const name = String(value || '').replace(/\s+/g, ' ').trim();
  if (!name || normalizeStudentId(name) === normalizeStudentId(studentId)) return '';
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(name)) return '';
  return name;
}

// A school may upload the same stable Student ID in several teachers' class
// lists. If one upload contains only the learner email and another contains a
// real name, carry the real name across that EducScope organization. Roster
// IDs, Student IDs, PINs, submissions, marks and class ownership stay intact.
function reconcileOrganizationStudentNames(organizationId) {
  const wantedOrg = String(organizationId || '').trim();
  if (!wantedOrg) return [];
  const usersDir = path.join(DATA_DIR, 'users');
  if (!fs.existsSync(usersDir)) return [];
  const records = [];
  for (const teacherId of fs.readdirSync(usersDir)) {
    const dir = rosterDir(teacherId);
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir).filter(name => name.endsWith('.json'))) {
      try {
        const record = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
        if (String(record.organizationId || '') !== wantedOrg) continue;
        records.push({ teacherId, record });
      } catch {}
    }
  }

  const canonical = new Map();
  for (const { record } of records) {
    for (const student of record.students || []) {
      const id = normalizeStudentId(student.id);
      const human = usableHumanName(student.name, id);
      if (id && human && !canonical.has(id)) canonical.set(id, human);
    }
  }

  const corrections = [];
  for (const { teacherId, record } of records) {
    let changed = false;
    for (const student of record.students || []) {
      const id = normalizeStudentId(student.id);
      const preferred = canonical.get(id);
      if (!preferred || usableHumanName(student.name, id)) continue;
      student.name = preferred;
      changed = true;
      corrections.push({ teacherId, rosterId: record.id, studentId: student.id, name: preferred });
    }
    if (changed) writeJsonAtomic(rosterPath(teacherId, record.id), record);
  }
  return corrections;
}

function assignOrganization(teacherId, organizationId) {
  const value = String(organizationId || '').trim();
  if (!value) return 0;
  const dir = rosterDir(teacherId);
  if (!fs.existsSync(dir)) return 0;
  let updated = 0;
  for (const file of fs.readdirSync(dir).filter(name => name.endsWith('.json'))) {
    try {
      const record = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
      if (String(record.organizationId || '') === value) continue;
      record.organizationId = value;
      writeJsonAtomic(rosterPath(teacherId, record.id), record);
      updated += 1;
    } catch {}
  }
  return updated;
}

function getRoster(teacherId, id) {
  try { return JSON.parse(fs.readFileSync(rosterPath(teacherId, id), 'utf8')); }
  catch { return null; }
}

function getRosterOrMerged(teacherId, id) {
  const direct = getRoster(teacherId, id);
  if (direct) return direct;
  for (const entry of listRosters(teacherId)) {
    const record = getRoster(teacherId, entry.id);
    if (record?.mergedRosterIds?.includes(id)) return record;
  }
  return null;
}

function addStudent(teacherId, rosterId, input) {
  const record = /^[a-zA-Z0-9_-]+$/.test(rosterId) && getRoster(teacherId, rosterId);
  if (!record) return null;
  const id = typeof input.id === 'string' && normalizeStudentId(input.id);
  const name = typeof input.name === 'string' && input.name.replace(/\s+/g, ' ').trim();
  if (!id || id.length > 200 || !name || name.length > 80)
    throw new Error('Enter a student ID (up to 200 characters) and a name (up to 80 characters).');
  if (record.students.some(s => normalizeStudentId(s.id) === id))
    throw Object.assign(new Error('This student ID is already in this class.'), { status: 409 });
  const former = (record.formerStudents || []).find(s => normalizeStudentId(s.id) === id);
  const schoolId = input.schoolStudentId || former?.schoolStudentId || '';
  if (typeof schoolId !== 'string' || schoolId.length > 200) throw new Error('Enter a valid school student ID.');
  const schoolStudentId = schoolId.trim();
  if (schoolStudentId && record.students.some(s => normalizeStudentId(s.schoolStudentId) === normalizeStudentId(schoolStudentId)))
    throw Object.assign(new Error('This school student ID is already in this class.'), { status: 409 });
  if (input.gender && !['male', 'female'].includes(input.gender)) throw new Error('Choose a gender from the list.');
  const student = { ...former, id, name };
  delete student.removedAt;
  if (schoolStudentId) student.schoolStudentId = schoolStudentId;
  if (input.gender) student.gender = input.gender;
  if (former) record.formerStudents = record.formerStudents.filter(s => normalizeStudentId(s.id) !== id);
  record.students.push(student);
  writeJsonAtomic(rosterPath(teacherId, rosterId), record);
  return student;
}

function removeStudent(teacherId, rosterId, studentId) {
  if (typeof rosterId !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(rosterId)) throw new Error('Class not found.');
  const record = getRoster(teacherId, rosterId);
  if (!record) throw new Error('Class not found.');
  const wanted = normalizeStudentId(studentId);
  const student = record.students.find(s=>normalizeStudentId(s.id)===wanted);
  if (!student) throw new Error('Learner not found in this class.');
  record.formerStudents = [...(record.formerStudents || []).filter(s=>normalizeStudentId(s.id)!==wanted), { ...student, removedAt: new Date().toISOString() }];
  record.students = record.students.filter(s=>normalizeStudentId(s.id)!==wanted);
  writeJsonAtomic(rosterPath(teacherId, rosterId), record);
  return { id: student.id, name: student.name };
}

function transferHistory(teacherId) {
  try { return JSON.parse(fs.readFileSync(path.join(DATA_DIR,'users',teacherId,'student-transfers.json'),'utf8')); }
  catch(error) { if(error.code==='ENOENT')return []; throw error; }
}

// Move membership only. Historical assessments and global accounts keep their IDs.
function moveStudent(teacherId, sourceId, studentId, targetId, actorName = teacherId) {
  if (![sourceId, targetId].every(id => typeof id === 'string' && /^[a-zA-Z0-9_-]+$/.test(id)))
    throw new Error('Choose a valid class.');
  if (sourceId === targetId) throw new Error('Choose a different class.');
  const source = getRoster(teacherId, sourceId);
  const target = getRoster(teacherId, targetId);
  if (!source || !target) throw new Error('Class not found.');
  const wanted = normalizeStudentId(studentId);
  const student = source.students.find(s => normalizeStudentId(s.id) === wanted);
  if (!student) throw new Error('Learner not found in the original class. Refresh and try again.');
  if (target.students.some(s => normalizeStudentId(s.id) === wanted))
    throw new Error('This learner is already in the destination class. No changes were made.');
  const previousClasses = [...(student.previousClasses || []).filter(c => c.id !== sourceId), { id: source.id, name: source.name }];
  const moved = { ...student, previousClasses };
  // Destination first: a failed write must never remove the only membership.
  writeJsonAtomic(rosterPath(teacherId, targetId), { ...target, students: [...target.students, moved] });
  try {
    writeJsonAtomic(rosterPath(teacherId, sourceId), { ...source, students: source.students.filter(s => normalizeStudentId(s.id) !== wanted) });
    const history=transferHistory(teacherId);
    history.push({id:crypto.randomUUID(),at:new Date().toISOString(),studentId:student.id,studentName:student.name,
      fromId:source.id,fromName:source.name,toId:target.id,toName:target.name,actorId:teacherId,actorName:String(actorName||teacherId)});
    writeJsonAtomic(path.join(DATA_DIR,'users',teacherId,'student-transfers.json'),history);

  } catch (error) {
    writeJsonAtomic(rosterPath(teacherId, targetId), target);
    writeJsonAtomic(rosterPath(teacherId, sourceId), source);
    throw error;
  }
  return { student: moved, sourceName: source.name, targetName: target.name };
}

// Rename a class without touching its students.
//
// The id stays the same on purpose: game results, assignments and PINs all
// point at it, so a rename must not be a new roster wearing the old one's
// students. "2B4" becoming "Grade 2B4" is a correction, not a new class.
function renameRoster(teacherId, id, name) {
  const record = getRoster(teacherId, id);
  if (!record) return null;
  const next = String(name || '').trim().slice(0, 80);
  if (!next) return null;
  if (classNameKey(next) !== classNameKey(record.name) && listRosters(teacherId).some(r => r.id !== id && classNameKey(r.name) === classNameKey(next))) {
    throw Object.assign(Error('A roster with this class name already exists.'), {code:'ROSTER_EXISTS'});
  }
  record.name = next;
  writeJsonAtomic(rosterPath(teacherId, id), record);
  return record;
}

function setGradebookExcludedIds(teacherId, rosterId, excludedIds) {
  const record = getRoster(teacherId, rosterId);
  if (!record) return null;
  record.gradebookExcludedIds = [...new Set((Array.isArray(excludedIds) ? excludedIds : []).map(value => String(value || '').trim()).filter(Boolean))].slice(0, 200);
  record.gradebookWeights = record.gradebookWeights || {};
  for (const id of record.gradebookExcludedIds) record.gradebookWeights[id] = 0;
  writeJsonAtomic(rosterPath(teacherId, rosterId), record);
  return record.gradebookExcludedIds;
}

function setGradebookAdjustment(teacherId, rosterId, assessmentId, studentId, adjustment) {
  const record = getRoster(teacherId, rosterId);
  if (!record) return false;
  const adjustments = record.gradebookAdjustments ||= {};
  const key = JSON.stringify([assessmentId, studentId]);
  if (adjustment) adjustments[key] = adjustment;
  else delete adjustments[key];
  writeJsonAtomic(rosterPath(teacherId, rosterId), record);
  return true;
}

function setGradebookManualMark(teacherId, rosterId, assessmentId, studentId, mark) {
  const record = getRoster(teacherId, rosterId);
  if (!record) return false;
  const marks = record.gradebookManualMarks ||= {};
  const key = JSON.stringify([assessmentId, studentId]);
  if (mark) marks[key] = mark;
  else delete marks[key];
  writeJsonAtomic(rosterPath(teacherId, rosterId), record);
  return true;
}

function setGradebookWeights(teacherId, rosterId, weights) {
  const record = getRoster(teacherId, rosterId);
  if (!record) return null;
  const source = weights && typeof weights === 'object' ? weights : {};
  const normalized = {};
  for (const [rawId, rawWeight] of Object.entries(source)) {
    const id = String(rawId || '').trim();
    const weight = Math.min(10, Math.max(0, Number(rawWeight)));
    if (!id || !Number.isFinite(weight)) continue;
    if (weight !== 1) normalized[id] = Math.round(weight * 100) / 100;
  }
  record.gradebookWeights = normalized;
  record.gradebookExcludedIds = Object.entries(normalized).filter(([, weight]) => weight === 0).map(([id]) => id);
  writeJsonAtomic(rosterPath(teacherId, rosterId), record);
  return record.gradebookWeights;
}

// Correct a learner's display name without changing their stable Student ID.
// Results, PINs, linked Google identity and cross-app evidence all use the ID,
// so a spelling correction must update this roster in place.
function renameStudent(teacherId, rosterId, studentId, name, gender) {
  const record = getRoster(teacherId, rosterId);
  if (!record) return null;
  const wanted = normalizeStudentId(studentId);
  const student = (record.students || []).find(item => normalizeStudentId(item.id) === wanted);
  if (!student) return null;
  const next = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!next) return null;
  student.name = next;
  if (gender !== undefined) {
    const normalizedGender = normalizeGender(gender);
    if (normalizedGender) student.gender = normalizedGender;
    else delete student.gender;
  }
  writeJsonAtomic(rosterPath(teacherId, rosterId), record);
  return { ...student };
}

function setSchoolStudentId(teacherId, rosterId, studentId, value) {
  const record = getRoster(teacherId, rosterId);
  const student = record?.students.find(item => normalizeStudentId(item.id) === normalizeStudentId(studentId));
  if (!student) return null;
  if (typeof value !== 'string' || value.length > 200) throw new Error('Enter a valid school student ID.');
  const schoolId = value.trim();
  if (schoolId && record.students.some(item => item !== student &&
    item.schoolStudentId?.toLowerCase() === schoolId.toLowerCase())) {
    throw new Error('This school student ID is already assigned to a learner in the class.');
  }
  if (schoolId) student.schoolStudentId = schoolId;
  else delete student.schoolStudentId;
  writeJsonAtomic(rosterPath(teacherId, rosterId), record);
  return { schoolStudentId: schoolId };
}

function setStudentGenders(teacherId, rosterId, studentIds, gender) {
  if (!['male', 'female', ''].includes(gender)) throw new Error('Choose Male, Female, or Not recorded.');
  if (!Array.isArray(studentIds) || !studentIds.length) throw new Error('Select at least one learner.');
  const record = getRoster(teacherId, rosterId);
  if (!record) return null;
  const ids = new Set(studentIds.map(normalizeStudentId));
  const students = record.students.filter(student => ids.has(normalizeStudentId(student.id)));
  if (students.length !== ids.size) throw new Error('One or more selected learners are not in this class. Refresh the roster.');
  for (const student of students) {
    if (gender) student.gender = gender;
    else delete student.gender;
  }
  writeJsonAtomic(rosterPath(teacherId, rosterId), record);
  return students.length;
}

function listRosters(teacherId) {
  const dir = rosterDir(teacherId);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter(f => f.endsWith('.json'))
    .map(f => {
      try {
        const r = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
        return { id: r.id, name: r.name, count: r.students.length, createdAt: r.createdAt };
      } catch { return null; }
    })
    .filter(Boolean)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

function deleteRoster(teacherId, id) {
  const p = rosterPath(teacherId, id);
  if (fs.existsSync(p)) fs.unlinkSync(p);
}

// Find a student by ID across all of a teacher's rosters.
// Returns { id, name, rosterId } or null.
function findStudent(teacherId, studentId) {
  studentId = normalizeStudentId(studentId);
  const dir = rosterDir(teacherId);
  if (!fs.existsSync(dir)) return null;
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) {
    try {
      const r = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      const s = r.students.find(s => normalizeStudentId(s.id) === studentId);
      if (s) return { id: s.id, name: s.name, rosterId: r.id };
    } catch {}
  }
  return null;
}

// Find a Student ID across EVERY teacher's rosters (a Student ID is only
// unique within one teacher's classes, not school-wide) — powers the
// no-login "my work" lookup: a student types their ID once and sees every
// class/roster it appears in, across however many teachers use this ID.
function findStudentAcrossAllTeachers(studentId) {
  studentId = normalizeStudentId(studentId);
  const usersDir = path.join(DATA_DIR, 'users');
  if (!fs.existsSync(usersDir)) return [];
  const matches = [];
  for (const teacherId of fs.readdirSync(usersDir)) {
    const dir = rosterDir(teacherId);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) {
      try {
        const r = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
        const s = r.students.find(s => normalizeStudentId(s.id) === studentId);
        if (s) matches.push({ teacherId, rosterId: r.id, rosterName: r.name, name: s.name });
      } catch {}
    }
  }
  return matches;
}

// Find student within a specific roster. Returns { id, name } or null.
function findStudentInRoster(teacherId, rosterId, studentId) {
  studentId = normalizeStudentId(studentId);
  const r = getRoster(teacherId, rosterId);
  if (!r) return null;
  return r.students.find(s => normalizeStudentId(s.id) === studentId) || null;
}

// ── File parsing (CSV + Excel) for roster import ────────────────────────────

const xlsx = require('xlsx');

// Header-name patterns that suggest a student-ID column.
const ID_PATTERNS = /^(student[\s_-]?(id|code|no|number)|stud[\s_-]?(id|code|no)|learner[\s_-]?(id|code|no|number)|pupil[\s_-]?(id|code|no)|roll[\s_-]?no|reg[\s_-]?no|admission[\s_-]?no|id|code|no|number)$/i;
// Header-name patterns that suggest a display-name column.
const NAME_PATTERNS = /^(full[\s_-]?name|first[\s_-]?name|last[\s_-]?name|given[\s_-]?name|student[\s_-]?name|learner[\s_-]?name|pupil[\s_-]?name|surname|name|display[\s_-]?name)$/i;

function detectIdCol(headers) {
  return headers.find(h => ID_PATTERNS.test(h.trim())) || null;
}

function detectNameCol(headers) {
  return headers.find(h => NAME_PATTERNS.test(h.trim())) || null;
}

// Parse a Buffer into { headers, rows, totalRows, detectedIdCol, detectedNameCol }.

function buildRosterTemplateWorkbook() {
  const rows = [
    ['Student ID', 'Student Name', 'Gender'],
    ['VSO12345', 'Nguyễn Văn An', 'Male'],
    ['VSO12346', 'Lê Thị Bình', 'Female'],
    ['VSO12347', 'Trần Minh Châu', ''],
  ];
  const wb = xlsx.utils.book_new();
  const ws = xlsx.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 18 }, { wch: 30 }, { wch: 14 }];
  ws['!autofilter'] = { ref: 'A1:C1' };
  ws['!freeze'] = { xSplit: 0, ySplit: 1, topLeftCell: 'A2', activePane: 'bottomLeft', state: 'frozen' };
  xlsx.utils.book_append_sheet(wb, ws, 'Roster template');

  const instructions = xlsx.utils.aoa_to_sheet([
    ['LessonScope roster template'],
    ['Use the first sheet named Roster template. Keep the first row exactly as Student ID, Student Name, Gender.'],
    ['Student ID is required. It should be the stable ID learners already know or the ID your school uses.'],
    ['Student Name is required for a friendly learner list. If it is blank, LessonScope can still use the Student ID as the display name.'],
    ['Gender is optional. Use Male, Female, or leave blank. Teachers can edit or bulk update gender later in LessonScope.'],
    ['Do not merge cells. Put one learner per row. Delete the sample learners before upload.'],
    ['This template is only the safest option. LessonScope still accepts many other Excel and CSV layouts.'],
  ]);
  instructions['!cols'] = [{ wch: 120 }];
  xlsx.utils.book_append_sheet(wb, instructions, 'How to use');
  return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

// Supports .xlsx, .xls (via SheetJS) and CSV / TSV / plain text.
function parseRosterFile(buffer, filename) {
  const ext = (filename || '').split('.').pop().toLowerCase();
  let headers, rows;

  if (ext === 'xlsx' || ext === 'xls') {
    const wb = xlsx.read(buffer, { type: 'buffer' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const data = xlsx.utils.sheet_to_json(ws, { header: 1, defval: '' });
    if (!data.length) throw new Error('Spreadsheet appears to be empty.');
    headers = data[0].map(h => String(h == null ? '' : h).trim()).filter(h => h !== '');
    if (!headers.length) throw new Error('Could not read column headers from the spreadsheet.');
    rows = data.slice(1)
      .map(row => {
        const obj = {};
        headers.forEach((h, i) => { obj[h] = String(row[i] == null ? '' : row[i]).trim(); });
        return obj;
      })
      .filter(r => headers.some(h => r[h]));
  } else {
    // CSV / TSV / TXT
    const text = buffer.toString('utf8');
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (!lines.length) throw new Error('File is empty.');
    const sep = lines[0].includes('\t') ? '\t' : ',';
    headers = lines[0].split(sep).map(h => h.replace(/^"|"$/g, '').trim());
    rows = lines.slice(1).map(line => {
      const cells = line.split(sep).map(c => c.replace(/^"|"$/g, '').trim());
      const obj = {};
      headers.forEach((h, i) => { obj[h] = cells[i] || ''; });
      return obj;
    }).filter(r => headers.some(h => r[h]));
  }

  // Schools label this column half a dozen ways. Detected but never assumed:
  // the teacher confirms it, and (none) is a valid answer.
  const detectedGenderCol = headers.find(h => /^(gender|sex)$/i.test(String(h).trim())) || null;
  const detectedIdCol = detectIdCol(headers) || headers[0] || null;
  const detectedNameCol = detectNameCol(headers) || (headers.length > 1 ? headers[1] : null);

  return { headers, rows, totalRows: rows.length, detectedIdCol, detectedNameCol, detectedGenderCol };
}

// Convert parsed rows to [{ id, name }] using teacher-confirmed column choices.
// Gender as schools actually record it.
//
// Normalised to 'male'/'female' for the common spellings, because a class
// list is rarely consistent — M, m, Male, boy, and B all turn up in the same
// file. Anything else is kept as it was written rather than forced into one
// of two buckets: schools record other values, and a system that silently
// rewrites a child's record is worse than one that stores what it was told.
//
// Blank stays blank. Not recording it is a valid answer and the commonest one.
const MALE = new Set(['m', 'male', 'boy', 'b', 'man']);
const FEMALE = new Set(['f', 'female', 'girl', 'g', 'woman']);
function normalizeGender(value) {
  const raw = String(value == null ? '' : value).trim();
  if (!raw) return '';
  const key = raw.toLowerCase();
  if (MALE.has(key)) return 'male';
  if (FEMALE.has(key)) return 'female';
  return raw.slice(0, 40);
}

function buildStudentsFromMapping(rows, idCol, nameCol, genderCol, schoolIdCol) {
  const out = [];
  for (const row of rows) {
    const id = normalizeStudentId(row[idCol]);
    const name = nameCol ? (row[nameCol] || '').trim() : '';
    const gender = genderCol ? normalizeGender(row[genderCol]) : '';
    const schoolStudentId = schoolIdCol ? String(row[schoolIdCol] ?? '').trim() : '';
    if (id) out.push({ id, name: name || id, ...(gender ? { gender } : {}), ...(schoolStudentId ? { schoolStudentId } : {}) });
  }
  return out;
}

module.exports = {
  transferHistory, addStudent, removeStudent, moveStudent, displayNameFrom, normalizeGender, setStudentGenders, renameRoster, renameStudent, setGradebookExcludedIds, setGradebookWeights, setGradebookAdjustment, setGradebookManualMark, setSchoolStudentId, assignOrganization, reconcileOrganizationStudentNames,
  importRoster, saveRoster, getRoster, getRosterOrMerged, listRosters, deleteRoster,
  findStudent, findStudentInRoster, findStudentAcrossAllTeachers, parseCSV,
  parseRosterFile, buildStudentsFromMapping, buildRosterTemplateWorkbook, normalizeStudentId,
};
