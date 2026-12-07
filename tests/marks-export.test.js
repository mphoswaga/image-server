// The marks spreadsheet a teacher exports for reporting.
//
// Opened and read back rather than trusted, because a marks file is the one
// artifact here where a quiet mistake follows a child: a mark landing in the
// wrong student's row, or a missing assessment column shifting every mark one
// to the left, would be copied into a report card by a teacher with no reason
// to doubt it.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const XLSX = require('xlsx');
const { toWorkbook, fillSchoolTemplate } = require('../gradebook.js');

// Read the exported file back as a grid, the way a teacher's eye reads it.
function gridOf(buffer) {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  return { sheetName: wb.SheetNames[0], rows: XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' }) };
}

const GRADEBOOK = {
  name: 'Grade 5 ICT',
  assessments: [
    { id: 'a1', title: 'Spreadsheets quiz', average: 0.8 },
    { id: 'a2', title: 'Exit ticket', average: 0.5 },
  ],
  rows: [
    { studentId: 'VS001', name: 'Ama',   cells: { a1: { mark: 8, max: 10 }, a2: { mark: 1, max: 2 } }, average: 0.833 },
    { studentId: 'VS002', name: 'Bongi', cells: { a1: { mark: 9, max: 10 } },                          average: 0.9 },
    { studentId: 'VS003', name: 'Chidi', cells: {},                                                    average: null },
  ],
  classAverage: 0.78,
};

function workbookBuffer(rows) {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Worksheet');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

test('every student and every assessment reaches the file', async () => {
  const { sheetName, rows } = gridOf(toWorkbook(GRADEBOOK));
  assert.equal(sheetName, 'Marks');

  assert.deepEqual(rows[0], ['Student', 'Spreadsheets quiz', 'Exit ticket', 'Average %']);
  assert.equal(rows[1][0], 'Ama');
  assert.equal(rows[2][0], 'Bongi');
  assert.equal(rows[3][0], 'Chidi');
});

test('a mark stays in its own student\'s row and its own column', async () => {
  // The failure that matters: a missing mark shifting the rest one cell left,
  // so Bongi's quiz score lands under "Exit ticket" and gets reported as such.
  const { rows } = gridOf(toWorkbook(GRADEBOOK));
  const byName = Object.fromEntries(rows.slice(1).filter(r => r[0]).map(r => [r[0], r]));

  assert.deepEqual(byName['Ama'].slice(0, 3), ['Ama', '8/10', '1/2']);
  // Bongi sat the quiz but not the exit ticket: the gap must stay a gap.
  assert.deepEqual(byName['Bongi'].slice(0, 3), ['Bongi', '9/10', '']);
  // Chidi sat nothing at all, and must still appear rather than being dropped.
  assert.deepEqual(byName['Chidi'].slice(0, 3), ['Chidi', '', '']);
});

test('averages are whole percentages, not raw fractions', async () => {
  // 0.833 printed into a report card as "0.833%" would be nonsense, and a
  // teacher copying it would not stop to check.
  const { rows } = gridOf(toWorkbook(GRADEBOOK));
  const ama = rows.find(r => r[0] === 'Ama');
  assert.equal(ama[3], 83);
  const bongi = rows.find(r => r[0] === 'Bongi');
  assert.equal(bongi[3], 90);
  const chidi = rows.find(r => r[0] === 'Chidi');
  assert.equal(chidi[3], '', 'no marks means no average, not zero');
});

test('the class average row is present and labelled', async () => {
  const { rows } = gridOf(toWorkbook(GRADEBOOK));
  const footer = rows.find(r => r[0] === 'Class average');
  assert.ok(footer, 'the summary row a teacher looks for first');
  assert.equal(footer[1], '80%');
  assert.equal(footer[2], '50%');
  assert.equal(footer[3], 78);
});

test('an empty class exports a usable file rather than failing', async () => {
  const { rows } = gridOf(toWorkbook({ name: 'Empty', assessments: [], rows: [], classAverage: null }));
  assert.deepEqual(rows[0], ['Student', 'Average %']);
});

test('school mark template is filled by username without moving comments', async () => {
  const template = workbookBuffer([
    ['no', 'username', 'fullname', 'final_grade', 'comment'],
    ['Stt', 'Tên đăng nhập', 'Họ và tên học sinh', 'Điểm đạt được', 'Nhận xét'],
    [1, 'VS001', 'Different visible name', '', ''],
    [2, 'VS002', 'Bongi', '', 'Keep this note'],
    [3, 'VS003', 'Chidi', '', ''],
    [4, 'VS999', 'Missing Student', '', ''],
  ]);
  const result = await fillSchoolTemplate(GRADEBOOK, template, { maximum: 50 });
  const { rows } = gridOf(result.buffer);

  assert.equal(result.filled, 2);
  assert.equal(result.skippedNoMark, 1);
  assert.equal(result.unmatched.length, 1);
  assert.equal(rows[2][3], 41.65);
  assert.equal(rows[3][3], 45);
  assert.equal(rows[3][4], 'Keep this note');
  assert.equal(rows[4][3], '');
  assert.equal(rows[5][3], '');
});

test('school mark template does not guess identity from a name', async () => {
  const template = workbookBuffer([
    ['no', 'username', 'fullname', 'final_grade', 'comment'],
    [1, '', 'Ama', '', ''],
    [2, 'UNKNOWN', 'Bongi', '', ''],
  ]);
  await assert.rejects(fillSchoolTemplate(GRADEBOOK, template, { maximum: 50 }), /No marks could be filled/);
});

test('exports original assessment marks rather than percentages or a mixed average', async () => {
  const template = workbookBuffer([['username', 'fullname', 'final_grade'], ['VS001', 'Ama', ''], ['VS002', 'Bongi', '']]);
  const result = await fillSchoolTemplate(GRADEBOOK, template, { assessmentId: 'a1' });
  assert.deepEqual(gridOf(result.buffer).rows.slice(1).map(r => r[2]), [8, 9]);
  await assert.rejects(fillSchoolTemplate(GRADEBOOK, template), /maximum score/);
  await assert.rejects(fillSchoolTemplate(GRADEBOOK, template, { assessmentId: 'other-class' }), /this class/);
});

test('changing the selected assignment exports only its own marks and leaves missing results blank', async () => {
  const template = workbookBuffer([['no', 'username', 'fullname', 'final_grade', 'comment'], [1, 'VS001', 'Ama', '', 'Keep'], [2, 'VS002', 'Bongi', '', '']]);
  const first = await fillSchoolTemplate(GRADEBOOK, template, { assessmentId: 'a1' });
  const second = await fillSchoolTemplate(GRADEBOOK, template, { assessmentId: 'a2' });
  assert.deepEqual(gridOf(first.buffer).rows.slice(1).map(r => r[3]), [8, 9]);
  assert.deepEqual(gridOf(second.buffer).rows.slice(1).map(r => r[3]), [1, '']);
  assert.equal(second.skippedNoMark, 1);
  assert.equal(gridOf(second.buffer).rows[1][4], 'Keep');
});

test('preserves every workbook part and all non-mark cells exactly', async () => {
  const PizZip = require('pizzip');
  const template = workbookBuffer([['username', 'fullname', 'final_grade', 'comment'], ['VS001', 'Nguyễn Đức Trí', '', 'Keep this note']]);
  const before = new PizZip(template);
  before.file('customXml/item1.xml', '<school>Keep metadata exactly</school>');
  const original = before.generate({ type: 'nodebuffer' });
  const result = await fillSchoolTemplate(GRADEBOOK, original, { assessmentId: 'a1' });
  const after = new PizZip(result.buffer);
  assert.deepEqual(Object.keys(after.files).sort(), Object.keys(before.files).sort());
  for (const name of Object.keys(before.files)) {
    if (before.files[name].dir) continue;
    if (name === 'xl/worksheets/sheet1.xml') {
      const stripMark = xml => xml.replace(/<c\b[^>]*r="C2"[^>]*(?:\/>|>[\s\S]*?<\/c>)/, 'MARK');
      assert.equal(stripMark(after.file(name).asText()), stripMark(before.file(name).asText()));
    } else assert.deepEqual(after.file(name).asNodeBuffer(), before.file(name).asNodeBuffer(), name);
  }
  assert.deepEqual(gridOf(result.buffer).rows[1], ['VS001', 'Nguyễn Đức Trí', 8, 'Keep this note']);
});

test('zero marks export, missing marks and duplicate IDs never become invented grades', async () => {
  const template = workbookBuffer([['username', 'final_grade'], ['VS001', ''], ['VS002', ''], ['VS003', '']]);
  const gb = { ...GRADEBOOK, rows: [
    { studentId: 'VS001', cells: { a1: { mark: 0, max: 50 } } },
    { studentId: 'VS002', cells: { a1: { mark: 40, max: 50 } } },
    { studentId: 'VS002', cells: { a1: { mark: 45, max: 50 } } },
    { studentId: 'VS003', cells: {} },
  ] };
  const result = await fillSchoolTemplate(gb, template, { assessmentId: 'a1' });
  assert.equal(result.filled, 1);
  assert.equal(result.unmatched.length, 1);
  assert.equal(result.skippedNoMark, 1);
  assert.deepEqual(gridOf(result.buffer).rows.slice(1).map(r => r[1]), [0, '', '']);
});

test('school self-closing blank cells stay valid and do not consume adjacent cells or rows', async () => {
  const Zip = require('pizzip');
  const { DOMParser } = require('@xmldom/xmldom');
  const { patchWorkbookMarks } = require('../school-template');
  const zip = new Zip(workbookBuffer([['username', 'final_grade', 'comment'], ['VS001', '', ''], ['VS002', '', '']]));
  const entry = 'xl/worksheets/sheet1.xml';
  const original = '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'
    + '<row r="1"><c r="A1" t="inlineStr"><is><t>username</t></is></c><c r="B1" t="inlineStr"><is><t>final_grade</t></is></c></row>'
    + '<row r="2"><c r="A2" t="inlineStr"><is><t>VS001</t></is></c><c r="B2" s="0"/><c r="C2" s="0"/></row>'
    + '<row r="3"><c r="A3" t="inlineStr"><is><t>VS002</t></is></c><c r="B3" s="0" /><c r="C3" s="0"/></row>'
    + '</sheetData></worksheet>';
  zip.file(entry, original);
  const input = zip.generate({ type: 'nodebuffer' });
  const result = patchWorkbookMarks(input, new Map([['Worksheet', new Map([['B2', 41], ['B3', 48]])]]));
  const actual = new Zip(result).file(entry).asText();
  new DOMParser({ onError(level, message) { throw new Error(message); } }).parseFromString(actual, 'application/xml');
  assert.equal(actual, original.replace('<c r="B2" s="0"/>', '<c r="B2" s="0"><v>41</v></c>').replace('<c r="B3" s="0" />', '<c r="B3" s="0" ><v>48</v></c>'));
  assert.deepEqual(gridOf(result).rows.slice(1), [['VS001', 41], ['VS002', 48]]);
  zip.file(entry, original.replace('<c r="B2" s="0"/>', '<c r="B2" s="0"><v>41</v>'));
  assert.throws(() => patchWorkbookMarks(zip.generate({ type: 'nodebuffer' }), new Map([['Worksheet', new Map([['B2', 41]])]])), /XML|parse|closing/i);
});

test('school template refuses duplicate target IDs and prefilled marks', async () => {
  const headers = ['username', 'final_grade'];
  await assert.rejects(fillSchoolTemplate(GRADEBOOK, workbookBuffer([headers,['VS001',''],['VS001','']]), {assessmentId:'a1'}), /duplicate student ID/);
  await assert.rejects(fillSchoolTemplate(GRADEBOOK, workbookBuffer([headers,['VS001',0]]), {assessmentId:'a1'}), /already contains a value/);
});
