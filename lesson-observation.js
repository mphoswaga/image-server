// Practical planning guidance distilled from the school's September 2026 CPD
// and observation rubric. This is a planning aid, not an observation score.
// Keep it independent of template fields and out of assessed-content teaching.
const OBSERVATION_GUIDANCE_VERSION = 5;

function observationPromptBlock(purpose = 'lesson') {
  const common = `
OBSERVABLE LEARNING AND SAFE PLANNING:
Use the supplied objectives, subject, age, teaching model, resources and class context. Preserve the school's headings and their order. Preserve supplied success criteria and add observable criteria for any uncovered learning objective; objectives take priority. Integrate practical actions into existing fields; do not append an observation checklist, component scores or a new prescribed lesson format.
Plan opportunities for student learning, never claim that students have already achieved them or that an observation rating is guaranteed. Do not invent learner identities, diagnoses, attainment, prior results, classroom facilities or school policies. Where context is missing, propose conditional support and identify resources the teacher must prepare.
Make timing feasible within the requested period, including transitions and checks. A reserved game interval is part of the total, not extra time. Do not put all Gradual Release stages into time occupied by the game. Allocate realistic teaching and independent practice time, and keep the plenary brief. Write timings once in teachingEvidence, not again in section prose. Adapt the amount of activity to the time rather than packing in every strategy. In a sequence, apply this guidance within each period, building on previous learning.
Plan respectful participation, a brief task-relevant behaviour expectation, efficient materials/grouping/transition routines and safe accessible use of space. Offer age-appropriate student responsibility rather than requiring the teacher to manage every action. Do not assume technology is available; when it is needed, include a practical alternative if it fails.
Leave the teacher's Reflection/post-lesson reflection field blank. Never fabricate completed reflection or observation evidence. The planned assessment evidence should help the teacher later identify what worked, who needs support and what to change.
`;
  if (purpose !== 'lesson') return common + `
ASSESSMENT INTEGRITY TAKES PRIORITY:
For this ${purpose} session, retain independent assessed work, approved access arrangements, clear procedures, observable student products and collection/recording of evidence. Student responsibility must stay within permitted assessment conditions. Do not introduce peer discussion, answer checking, hints, modelling or reteaching of assessed content to satisfy observation guidance. Any feedback or future teaching based on results belongs after the assessment, subject to its conditions.
`;
  return common + `
WRITE CLASSROOM-READY LESSON STEPS:
Purpose and coherence: connect the opening to relevant prior knowledge using a concrete diagnostic task. Explain what students will learn and why in child-friendly language; have them explain or demonstrate what success means. Revisit the supplied success criteria during practice and at the close, not only at the start.
Thinking and dialogue: include a small number of exact, subject-specific questions requiring explanation, comparison, prediction or justification, with plausible expected reasoning and a likely misconception. Allow thinking time before inviting responses. Plan an equitable way for all students to respond, then a purposeful peer exchange where students explain, question or build on an idea. Supply an age-appropriate language stem where useful. Participation is an opportunity, not a claim that everyone will speak or understand.
Meaningful task: specify what students actually solve, create, investigate or explain, the materials/example, the observable product and how it demonstrates the objective. Give enough instructions for another teacher to run it. Games must elicit reasoning and learning evidence rather than reward only speed or clicks. Offer relevant choice or deeper challenge without adding unrelated busywork.
Assessment and response: plan checks during learning and at the end, each tied to a success criterion. For a key checkpoint give the exact question/task, the response or work to look for, how evidence is gathered from all learners, and a specific if/then response. If a misconception appears, state the alternative explanation/example or scaffold to use and a new short check to see whether it helped. If students are ready, give a connected extension. Replace part of the planned practice when reteaching is needed so timing still works. 'Circulate', 'check understanding' and 'support as needed' alone are insufficient.
Access and challenge: base adaptations on supplied learner needs and strengths. If these are unknown, phrase options conditionally: for learners who need language support, a concrete visual/vocabulary/rehearsal scaffold; for learners ready for more, a reasoning or transfer challenge. Keep the same learning goal and high expectations. Allow suitable spoken, drawn, practical or written ways to demonstrate understanding when the objective permits; do not label groups by fixed ability.
Feedback and ownership: plan one manageable opportunity for students to check work against a specific criterion, identify a gap, request or give constructive feedback and make an improvement. Describe the revision they make, not just 'self-assess'. Include a closing independent demonstration or exit response that informs the next lesson. Plan student help-seeking and self-regulation without assuming these routines already exist.
FINAL INTERNAL REVIEW BEFORE RETURNING THE PLAN:
Check that the steps contain concrete student thinking, a usable question with expected reasoning, an all-learner check with a specific responsive action, feasible support/challenge, and a student self-check followed by improvement. Resolve omissions in the relevant existing sections. Verify content accuracy, objective alignment, age suitability and realistic total time. Do not print this review or add rubric labels to the plan. Quality comes from coherent student learning, not from forcing all thirteen rubric components into every activity.
`;
}

const evidenceFields = ['sectionHeading', 'question', 'expectedReasoning', 'allLearnerCheck', 'ifThenResponse', 'recheck', 'studentReview'];
const evidenceDescriptions = {
  sectionHeading: 'Exact existing teaching or practice heading for this checkpoint.',
  question: 'Exact age-appropriate question requiring reasoning, not just recall.',
  expectedReasoning: 'A concrete correct explanation linked to the objective and the likely misconception to notice.',
  allLearnerCheck: 'An individual visible response from EVERY learner and how the teacher scans or records it simultaneously. Observing engagement, volunteers or a few partners is insufficient. Avoid serial whole-class presentations that cannot fit the allocated time.',
  ifThenResponse: 'If the specified misconception appears, give a concrete alternative example or scaffold; if secure, give a transfer challenge. Replace practice time rather than extending the lesson.',
  recheck: 'A specific different question or task to verify whether the adjustment helped, including expected evidence.',
  studentReview: 'Students themselves compare work already produced in this same activity with a named success criterion, identify a gap and make a specific revision. Not the teacher checking for them; do not refer to work they will only do in a later phase.',
};
function teachingEvidenceSchema() {
  return { type: 'array', items: { type: 'object', additionalProperties: false,
    properties: { lesson: { type: 'integer' }, ...Object.fromEntries(evidenceFields.map(key => [key, { type: 'string', description: evidenceDescriptions[key] }])),
      timings: { type: 'array', description: 'Allocate the full lesson duration once across existing activity headings, including transitions and closing. The checkpoint sectionHeading MUST appear exactly once as a timing entry with positive minutes; include the check within that activity. No time for metadata or reflection fields.', items: {
        type: 'object', additionalProperties: false, properties: { sectionHeading: { type: 'string', description: 'Copy an existing activity heading exactly. Omit Resources, Objectives, Overview and teacher Reflection fields entirely; do not add zero-minute entries.' }, minutes: { type: 'integer', minimum: 1, maximum: 180 } }, required: ['sectionHeading', 'minutes'],
      } },
    },
    required: ['lesson', ...evidenceFields, 'timings'],
  } };
}

function sectionIndexFor(sections, period, heading) {
  if (typeof heading !== 'string' || !heading.trim()) return -1;
  const inPeriod = sections.map((section, index) => ({ ...section, index }))
    .filter(section => (section.lesson || 1) === period);
  const exact = inPeriod.filter(section => section.heading === heading);
  if (exact.length) return exact.length === 1 ? exact[0].index : -1;
  const words = value => String(value).normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const normalized = words(heading);
  const equivalent = inPeriod.filter(section => words(section.heading) === normalized);
  return normalized && equivalent.length === 1 ? equivalent[0].index : -1;
}

function integrateTeachingEvidence(plan, { periodMinutes = null, sequenceLessonNumber = null } = {}) {
  const sections = (plan.sections || []).map(section => ({ ...section }));
  const evidence = plan.teachingEvidence;
  const periods = new Set(sections.map(section => section.lesson || 1));
  const seen = new Set();
  const issues = [];
  if (!Array.isArray(evidence)) return { plan, issues: ['Supply teachingEvidence for every lesson, as required by the response schema.'] };
  for (const item of evidence) {
    if (!item || typeof item !== 'object') {
      issues.push('Every teachingEvidence checkpoint must be a complete object.');
      continue;
    }
    // Staged generation returns one period without section.lesson. Accept its
    // real sequence number as an alias for the local period, never another period.
    const staged = Number.isInteger(sequenceLessonNumber) && sequenceLessonNumber > 1
      && sections.every(section => section.lesson == null) && evidence.length === 1;
    const period = staged && item.lesson === sequenceLessonNumber ? 1 : item.lesson;
    const index = sectionIndexFor(sections, period, item.sectionHeading);
    if (!periods.has(period) || seen.has(period)) {
      issues.push(`Use one checkpoint per lesson. Check the lesson number ${period}.`);
      continue;
    }
    if (index < 0 || /reflection|resources|objectives|overview|phonics/i.test(sections[index].heading)) {
      const available = sections.filter(s => (s.lesson || 1) === period && !/reflection|resources|objectives|overview|phonics/i.test(s.heading));
      issues.push(`Choose an existing teaching or practice heading for the lesson ${period} checkpoint. "${item.sectionHeading}" does not identify an eligible activity. Available headings: ${available.map(s => s.heading).join(', ')}.`);
      continue;
    }
    const missing = evidenceFields.filter(key => typeof item[key] !== 'string' || !item[key].trim());
    if (missing.length) {
      issues.push(`Complete the lesson ${period} checkpoint for "${sections[index].heading}". Missing: ${missing.join(', ')}.`);
      continue;
    }
    seen.add(period);
    const timed = new Set();
    let total = 0;
    for (const timing of Array.isArray(item.timings) ? item.timings : []) {
      if (!timing || typeof timing !== 'object') {
        issues.push('Each activity timing must identify its heading and minutes.');
        continue;
      }
      const target = sectionIndexFor(sections, period, timing.sectionHeading);
      if (target < 0 || timed.has(target) || !Number.isInteger(timing.minutes) || timing.minutes < 1 || timing.minutes > 180
        || /reflection|resources|objectives|overview|phonics/i.test(timing.sectionHeading)) {
        const reason = target < 0 ? 'does not exactly match an existing section' : timed.has(target) ? 'duplicates an already timed section' : /reflection|resources|objectives|overview|phonics/i.test(timing.sectionHeading) ? 'is an administrative or teacher-reflection field; remove this timing entry and allocate its minutes to an activity' : 'needs an integer duration from 1 to 180; omit unused fields instead of assigning zero';
        const allowed = sections.filter(section => (section.lesson || 1) === period && !/reflection|resources|objectives|overview|phonics/i.test(section.heading)).map(section => section.heading);
        issues.push(`Invalid timing "${timing.sectionHeading}" (${timing.minutes} minutes): ${reason}. Allowed headings: ${allowed.join('; ')}.`);
        continue;
      }
      if(periodMinutes && /plenary|closing|wrap.up/i.test(timing.sectionHeading) && timing.minutes>Math.max(10,Math.ceil(periodMinutes*.25))) issues.push('Keep the closing review brief and allocate more time to teaching and learner practice; do not put the remaining lesson into the plenary.');
      timed.add(target);
      total += timing.minutes;
      sections[target].content = `Time: ${timing.minutes} minutes (including transitions and learning checks).\n${sections[target].content}`;
    }
    if (!total || (periodMinutes && total !== periodMinutes)) {
      const practice = (Array.isArray(item.timings) ? item.timings : []).filter(t => t && Number.isInteger(t.minutes) && !/starter|hook|plenary|closing|wrap.up|reflection|resources|objectives|overview/i.test(t.sectionHeading)).sort((a,b)=>b.minutes-a.minutes)[0];
      const suggestion = practice && periodMinutes > total ? ` For example, change ${practice.sectionHeading} from ${practice.minutes} to ${practice.minutes + periodMinutes - total} minutes and keep the other stage durations, allocating the extra time to learner practice.` : '';
      issues.push(`Lesson ${period} activity timings currently total ${total} minutes but must total ${periodMinutes || 'the planned lesson duration'} minutes. Recalculate the complete schedule, including transitions; reserve game time and allocate the remaining time to teaching and practice.${suggestion}`);
    }
    if (!timed.has(index)) issues.push(`Allocate time to the activity containing the learning checkpoint: lesson ${period}, heading "${item.sectionHeading}". Add this exact heading to timings and redistribute existing minutes so the total remains ${periodMinutes || 'the planned duration'}.`);
    sections[index].content = [sections[index].content,
      `Learning checkpoint: ${item.question}`,
      `Look for: ${item.expectedReasoning}`,
      `Check every learner: ${item.allLearnerCheck}`,
      `Respond to evidence: ${item.ifThenResponse}`,
      `Check again: ${item.recheck}`,
      `Student self-check and improvement: ${item.studentReview}`,
    ].filter(Boolean).join('\n');
  }
  if ([...periods].some(period => !seen.has(period))) issues.push('Provide one complete teachingEvidence checkpoint for each lesson in the sequence.');
  const { teachingEvidence, ...rest } = plan;
  return { plan: { ...rest, sections }, issues };
}

module.exports = { observationPromptBlock, teachingEvidenceSchema, integrateTeachingEvidence, OBSERVATION_GUIDANCE_VERSION };
