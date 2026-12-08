const { outcomePrompt, cleanOutcome, reflectionSchema, reflectionIssues, includeReflectionQuestions } = require('./lesson-learning');
// Generates a lesson plan that mirrors the teacher's uploaded template format,
// filled in from the pasted objectives. Output is a list of {heading, content}
// sections so it can be rendered, edited, and then drive slide creation.
const { client: aiClient } = require('./ai-client');
const { gradeProfile } = require('./grade');
const { observationPromptBlock, teachingEvidenceSchema, integrateTeachingEvidence, OBSERVATION_GUIDANCE_VERSION } = require('./lesson-observation');
const { getTeachingModel, normalizeTeachingModelId, modelPromptBlock } = require('./teaching-models');
const {
  ASSESSMENT_DRAFT_SCHEMA, normalizeLessonPurpose, normalizeAssessmentOptions,
  normalizeAssessmentDraft, assessmentDraftIssues, fallbackDraft, assessmentPromptBlock, assessmentOnlyPrompt,
  classworkAssessmentPrompt,
} = require('./assessment-draft');

// How much of an uploaded template reaches the prompt. Exported so the upload
// endpoint can warn when a template exceeds it instead of silently dropping the end.
const TEMPLATE_PROMPT_LIMIT = 6000;

const lessonDesign = require('./lesson-design');
const { reviewObjectives, objectivesList } = require('./lesson-objective-review');
const { repairCheckpointTimings } = require('./lesson-timing-repair');

const MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';
// Objective coverage and feasible schedules require the stronger planning model.
const LESSON_MODEL = process.env.OPENAI_LESSON_MODEL || 'gpt-4.1';

function planSchema(model, sequence = null, structuredSequence = false, includeAssessment = false, includeTeachingEvidence = false) {
  const lessonCount = Math.min(10, Math.max(2, parseInt(sequence && sequence.lessonCount, 10) || 3));
  const sectionProperties = {
    heading: { type: 'string' },
    content: { type: 'string' },
    stageId: { type: 'string', enum: model.stages.map(stage => stage.id) },
  };
  const sectionRequired = ['heading', 'content', 'stageId'];
  if (structuredSequence) {
    sectionProperties.lesson = { type: 'integer', enum: Array.from({ length: lessonCount }, (_, index) => index + 1) };
    sectionRequired.push('lesson');
  }
  const properties = {
    learningOutcome: { type: 'string', description: outcomePrompt() },
    successCriteria: {
      description: 'Preserve supplied criteria and append any missing observable criteria so EVERY learning objective is covered.',
      type: 'array',
      items: { type: 'string' },
    },
    sections: {
      type: 'array',
      items: {
        type: 'object',
        properties: sectionProperties,
        required: sectionRequired,
        additionalProperties: false,
      },
    },
  };
  const required = ['learningOutcome', 'successCriteria', 'sections'];
  if (includeTeachingEvidence && !includeAssessment) {
    properties.teachingEvidence = teachingEvidenceSchema();
    properties.teachingEvidence.minItems = structuredSequence ? lessonCount : 1;
    properties.teachingEvidence.maxItems = structuredSequence ? lessonCount : 1;
    properties.teachingEvidence.items.properties.lesson.enum = structuredSequence ? Array.from({length:lessonCount},(_,i)=>i+1) : [1];
    required.push('teachingEvidence');
  }
  if (includeAssessment) {
    properties.assessmentDraft = ASSESSMENT_DRAFT_SCHEMA;
    required.push('assessmentDraft');
  }
  return {
    type: 'object',
    properties,
    required,
    additionalProperties: false,
  };
}

function sequencePromptBlock(sequence, hasTemplate, structuredSequence = false, lessonPurpose = 'lesson') {
  if (!sequence || !sequence.enabled) return '';
  const purpose = normalizeLessonPurpose(lessonPurpose);
  const lessonCount = Math.min(10, Math.max(2, parseInt(sequence.lessonCount, 10) || 3));
  const periodMinutes = Math.min(180, Math.max(5, parseInt(sequence.periodMinutes, 10) || 35));
  const periodRequirements = purpose === 'project'
    ? 'Every lesson must include its project phase, concrete student work, teacher observation, a visible checkpoint or submission check, and the resources needed for that phase. Students do the assessed work; do not add teacher modelling or guided practice.'
    : purpose === 'test'
      ? 'Every lesson must include administration and timing, access arrangements, independent student work, teacher supervision, and collection or submission. Do not add teaching, modelling, guided practice, hints, worked examples or answer checks.'
      : `Every lesson must include a timing breakdown totalling ${periodMinutes} minutes, teacher actions, student practice, a check for understanding, and useful resources or homework in the relevant school fields.`;
  if (structuredSequence) {
    return `\nWEEKLY LESSON SEQUENCE:
Create exactly ${lessonCount} connected lessons for the same week, each lasting exactly ${periodMinutes} minutes.
For EVERY school template heading, return one separate section for EACH lesson. Repeat the heading exactly and set its "lesson" property to the period number (1 through ${lessonCount}).
For example, a template with 8 authored fields must produce ${lessonCount * 8} sections: all 8 fields for lesson 1, all 8 for lesson 2, and so on.
Do not combine several lessons in one section. Do not write "continued" and do not put "Lesson N" markers inside content; the app adds those after validating the complete sequence.
${periodRequirements}
The lessons must build on each other and must not repeat the same lesson ${lessonCount} times.
Keep every school heading exactly as supplied, including punctuation and timing notes.\n`;
  }
  return `\nWEEKLY LESSON SEQUENCE:
This is not one isolated lesson. Create exactly ${lessonCount} connected lessons for the same week.
Each lesson is exactly ${periodMinutes} minutes.
Clearly label the content for each period as:
Lesson 1 of ${lessonCount} (${periodMinutes} minutes)
Lesson 2 of ${lessonCount} (${periodMinutes} minutes)
...up to Lesson ${lessonCount} of ${lessonCount} (${periodMinutes} minutes).
${purpose === 'lesson' ? `Every lesson must include: objective for that period, a minute-by-minute or stage-by-stage timing breakdown that totals ${periodMinutes} minutes, teacher actions, student practice/activity, check for understanding, and resources or homework where useful.` : periodRequirements}
The lessons must build on each other across the week. Do not repeat the same lesson ${lessonCount} times.
${hasTemplate ? 'Keep the school template headings exactly as given, but inside the relevant content fields separate the work into Lesson 1, Lesson 2, and so on with timings.' : 'Use clear headings and subheadings so the teacher can see the separate lessons.'}\n`;
}

function sequenceStepPromptBlock(sequence, lessonNumber, previousLessonPlanText = '', lessonPurpose = 'lesson') {
  if (!sequence || !sequence.enabled || !lessonNumber) return '';
  const purpose = normalizeLessonPurpose(lessonPurpose);
  const lessonCount = Math.min(10, Math.max(2, parseInt(sequence.lessonCount, 10) || 3));
  const periodMinutes = Math.min(180, Math.max(5, parseInt(sequence.periodMinutes, 10) || 35));
  const step = Math.min(lessonCount, Math.max(1, parseInt(lessonNumber, 10) || 1));
  const previous = String(previousLessonPlanText || '').slice(0, 96000).trim();
  const periodRequirements = purpose === 'project'
    ? 'Include the concrete student project work for this phase, teacher observation, a visible checkpoint or submission check, and useful resources. Students perform the assessed skills; do not add teacher modelling or guided practice.'
    : purpose === 'test'
      ? 'Include administration and timing, access arrangements, independent student work, teacher supervision, and collection or submission. Do not add teaching, modelling, guided practice, hints, worked examples or answer checks.'
      : 'Include teacher actions, student practice, a check for understanding, and useful resources or homework in the relevant fields.';
  return `\nSTAGED WEEKLY LESSON SEQUENCE:
Create ONLY Lesson ${step} of ${lessonCount}. Do not create, outline, preview, or append any other lesson in this response.
This lesson lasts exactly ${periodMinutes} minutes. Its activities and timing must total ${periodMinutes} minutes.
The complete sequence covers the same objectives across the week, but this response must contain a complete, classroom-ready plan for period ${step} only.
${step > 1 ? `Build naturally on the earlier lesson plans below. Advance the learning instead of repeating them.\n\n--- EARLIER LESSONS START ---\n${previous || 'No earlier lesson summary was supplied.'}\n--- EARLIER LESSONS END ---` : 'Establish the foundations that later lessons can build on.'}
${periodRequirements}
Do not put "Lesson ${step}" into school template headings; the app labels the step outside the plan.\n`;
}

function buildPrompt({ subject, topic, grade, tone, objectives, successCriteria = [], templateText, unitBlock, sourceMaterialText, planningFrameworkText = '', teachingModel, sequence, structuredSequence = false, sequenceLessonNumber = null, previousLessonPlanText = '', lessonPurpose = 'lesson', assessmentOptions = {} }) {
  const pretty = topic.replace(/-/g, ' ');
  const depth = gradeProfile(grade).content.depth;
  const model = getTeachingModel(teachingModel);
  const purpose = normalizeLessonPurpose(lessonPurpose);
  const unitSection = unitBlock ? `\n${unitBlock}\n` : '';
  const defaultSections = purpose === 'project'
    ? 'Project Overview, Learning Objectives, Project Launch, Project Work and Checkpoints, Submission and Plenary, Resources and Differentiation, Assessment'
    : purpose === 'test'
      ? 'Test Overview, Learning Objectives, Test Procedures, Independent Test, Submission and Collection, Access Arrangements, Assessment and Marking'
      : '';
  const templateBlock = templateText
    ? `The school's LESSON PLAN TEMPLATE is below. Reproduce its section headings and their order EXACTLY as they appear — same names, same sequence (e.g. Starter, Main Activity, Plenary, Exit Card, Resources, etc.). Fill each section with content written specifically for THIS lesson.

--- TEMPLATE START ---
${templateText.slice(0, TEMPLATE_PROMPT_LIMIT)}
--- TEMPLATE END ---`
    : purpose !== 'lesson'
      ? `No template was provided. Use these purpose-specific sections in this exact order: ${defaultSections}.`
      : model.id === 'standard'
      ? 'No template was provided. Use a standard, well-structured lesson plan with these sections in order: Lesson Overview, Learning Objectives, Starter / Hook, Main Teaching, Guided Practice / Activity, Plenary / Exit Card, Resources & Differentiation.'
      : `No template was provided. Use one section for each important stage of the selected teaching model, in this order: ${model.stages.map(stage => stage.label).join(', ')}. Include a short lesson overview and learning objectives where they fit naturally.`;
  const sourceBlock = sourceMaterialText
    ? `\nThe teacher uploaded OPTIONAL SOURCE MATERIALS below (textbook extract, notes, PDF text, spreadsheet data, or similar). Use these to make the lesson accurate to what students are supposed to learn. Prefer this material over generic examples when it is relevant, but do not copy long passages verbatim and do not mention uploaded files to students.\n\n--- SOURCE MATERIALS START ---\n${String(sourceMaterialText).slice(0, 5000)}\n--- SOURCE MATERIALS END ---\n`
    : '';
  const frameworkBlock = planningFrameworkText
    ? `\nThe teacher approved the PLANNING FRAMEWORK below. It guides the quality of teaching, student thinking, assessment and reflection. Apply requirements where they are relevant to this lesson without changing supplied curriculum objectives, inventing school rules, adding new template headings, or mechanically forcing every strategy into every lesson.\n\n--- PLANNING FRAMEWORK START ---\n${String(planningFrameworkText).slice(0, 7000)}\n--- PLANNING FRAMEWORK END ---\n`
    : '';
  const sequenceBlock = sequenceLessonNumber
    ? sequenceStepPromptBlock(sequence, sequenceLessonNumber, previousLessonPlanText, purpose)
    : sequencePromptBlock(sequence, !!templateText, structuredSequence, purpose);
  const outputShapeRule = structuredSequence
    ? 'Output one section per template heading PER LESSON, in lesson order, each as {heading, content, stageId, lesson}. The lesson number must match the period the content belongs to.'
    : 'Output one section per template heading, in the same order, each as {heading, content, stageId}.';
  const templateRule = templateText
    ? (structuredSequence
      ? 'A school template is provided, so it decides the fields outright: for every lesson output every authored template heading exactly once and in template order. Do not add, rename, merge or omit fields.'
      : 'A school template is provided, so it decides the sections outright: output exactly its headings, exactly once each, in its order — no extras, no renames, nothing merged or split, even if the teaching method would suggest a different arrangement.')
    : purpose === 'lesson'
      ? 'There is no school template, so create clear headings that follow the selected model stages in order.'
      : `There is no school template, so use the purpose-specific ${purpose} headings listed above in that exact order.`;
  const suppliedCriteria = (Array.isArray(successCriteria) ? successCriteria : [])
    .map(value => String(value || '').trim()).filter(Boolean);
  const criteriaBlock = suppliedCriteria.length
    ? `The teacher/school supplied these SUCCESS CRITERIA. Preserve their wording and order in successCriteria. LEARNING OBJECTIVES TAKE PRIORITY: check every objective, and append an observable "I can..." criterion for any objective not covered. Do not let supplied criteria narrow or replace the objectives. Avoid duplicate criteria:\n${suppliedCriteria.join('\n')}`
    : `No success criteria were supplied. Create concise, observable success criteria covering EVERY learning objective; use as many as needed. Every item must begin "I can..." and describe evidence a student can demonstrate by the end of ${sequence?.enabled ? 'the complete sequence' : 'this lesson'}; do not use vague verbs such as understand, know, or learn.`;
  const modelDetailRule = model.id === 'gradual_release'
    ? `GRADUAL RELEASE REQUIREMENT:
In the main teaching/activity field, begin with "Teaching model: Gradual Release" and use these labels exactly: "I Do", "We Do", "You Do Together", and "You Do Alone". Under every label give concrete teacher actions, concrete student actions, the example/task or materials, and a check for understanding or transition. Do not reduce a phase to a single generic sentence. The closing/plenary must provide the Exit and Reflect phase.`
    : '';
  const modelBlock = purpose === 'lesson'
    ? modelPromptBlock(model, { structureFromTemplate: !!templateText })
    : `Selected planning approach: ${model.label}.
The ${purpose} purpose overrides instructional actions from this approach. Do not import teacher explanation, modelling, guided practice, worked examples or checks that reveal assessed content. Use stageId only as the closest organisational tag for each unchanged school-template row.`;
  const purposeBlock = purpose === 'lesson'
    ? '\nLESSON PURPOSE: Normal taught lesson. The teacher introduces and teaches new content, then students practise and demonstrate learning.\n'
    : purpose === 'project'
      ? `\nLESSON PURPOSE: PROJECT SESSION.
The school template headings and front matter stay exactly as supplied, but the teaching strategy changes. This is assessed project work, not a normal teacher-led lesson. Name the concrete product, performance, investigation or solution students will create from the supplied topic and objectives. The teacher's launch is brief: explain the outcome, working conditions, phases and success criteria, then students do the work. Do not pad the launch with a generic discussion, a recap of the topic, or students sharing prior experiences. Do not teach or demonstrate the skills being assessed during the project session.
Organise the content around student action: understand the brief, plan, create or investigate, reach visible checkpoints, revise from permitted feedback, submit or present, and reflect. State what students produce at every stage and what the teacher observes or records while circulating. Make younger pupils' directions concrete and staged; increase independence, choice and complexity for older pupils. A project plenary must include the teacher checking the submission list and confirming that every student has submitted; it may then add a presentation, progress reflection or next-step checkpoint. Differentiation gives access support without completing the work, lowering the assessed standard or revealing answers. Resources name the actual materials, devices, references and student preparation needed for this project. Preparation resources must teach or rehearse prerequisite knowledge and skills before the assessment without completing the assessed product for students.\n`
      : `\nLESSON PURPOSE: TEST SESSION.
The school template headings and front matter stay exactly as supplied, but the teaching strategy changes. The teacher may introduce procedures and expectations before the test, then does not teach, prompt, explain answers or lead checks while students work. Write administration, timing, access arrangements, independent student work, teacher supervision, collection and marking steps. Preparation resources belong before the test and must cover prerequisite knowledge without reproducing live questions or answers.\n`;

  return `You are an experienced teacher writing a complete lesson plan.

Subject: ${subject}
Topic: ${pretty}
Grade level: ${grade}
Tone: ${tone}
${modelBlock}
${purposeBlock}
${unitSection}
${sourceBlock}${frameworkBlock}
${sequenceBlock}
Learning objectives provided by the teacher (the plan MUST address these):
${objectives}

${criteriaBlock}

${observationPromptBlock(purpose)}

${templateBlock}
${assessmentPromptBlock(purpose, assessmentOptions)}

Rules:
  - ${outputShapeRule}
  - stageId MUST be one of: ${model.stages.map(stage => stage.id).join(', ')}. This is only a tag saying which part of the method a section serves — mapping a heading to a stage must NEVER change that heading's name, wording or position.
  - ${templateRule}
  - Fill EVERY requested section with useful content for this specific ${purpose}. Never return an empty or whitespace-only content field except Phonics when it is irrelevant and Reflection because the teacher completes it after teaching.
  - Never repeat a sentence or block of instructions. Each line must add new information.
  - "content": write as short bullet points, ONE idea per line, separated by newlines. Plain text ONLY — no markdown symbols (no **, no #, no backticks) and do NOT manually number the lines. Keep each line concise and classroom-ready.
- VOCABULARY: whenever you list key words or vocabulary, give each one a short, clear definition on the same line (e.g. "Cooperate: to work together to get something done") — never list a term without explaining what it means.
- GAMES & ACTIVITIES: whenever the plan includes a game or activity, spell it out so another teacher could run it without guessing — state the goal (how to "win" / what success looks like), the materials needed, and the step-by-step rules of how to play. Never just name an activity.
- SUCCESS CRITERIA: return the lesson's final criteria in the top-level successCriteria array. They must be usable in the downloaded plan even when the school template excluded this field from AI-authored headings.
- ${purpose === 'test'
    ? 'Make test administration specific: state what the teacher does before, during and after the test, what students do independently, and how work is collected and marked. Do not include a mini-lesson, modelling, guided practice, hints, worked examples, solutions or answer checks.'
    : purpose === 'project'
      ? 'Make every project phase student-led: state the concrete work students produce, the checkpoint they reach, and the evidence the teacher observes or records while circulating. Do not include teacher modelling, demonstrations or guided practice of assessed skills.'
      : modelDetailRule || 'Make every phase specific: state what the teacher does, what students do, the concrete task, and how progress or understanding is checked.'}
- ${depth}
  - Make the plan fully address the objectives above and be appropriate for ${grade}.
  - ${purpose === 'lesson'
    ? (templateText
      ? `The teaching should feel like ${model.label} in HOW each section is written — the teacher actions, student actions, practice and checks. The section headings and their order come from the school's template ONLY; never add, rename or reorder a section to fit the method.`
      : `The lesson must visibly feel like ${model.label}; do not merely mention the model in a note. The activities, teacher actions, student actions, checks, and closing must follow its sequence.`)
    : templateText
      ? `The school template still owns every heading and its order. Fill those rows with ${purpose}-appropriate actions even when a heading sounds instructional; never turn it into teaching, modelling or guided practice.`
      : `Follow the purpose-specific ${purpose} flow above rather than the selected teaching model's instructional sequence.`}`;
}

function strictTemplateHeadings(templateText) {
  const lines = String(templateText || '').replace(/\r/g, '').split('\n').map(line => line.trim()).filter(Boolean);
  if (!lines.length || !lines.every(line => line.endsWith(':') && line.length <= 180)) return [];
  return lines.map(line => line.replace(/:\s*$/, '').trim()).filter(Boolean);
}

function normalizedPlanLine(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function isAllowedBlankPlanSection(section) {
  const heading = normalizedPlanLine(section && section.heading);
  return heading === 'phonics' || heading.startsWith('phonics ') || heading === 'reflection' || heading.startsWith('reflection ') || heading.startsWith('post lesson reflection');
}

function isPlaceholderPlanContent(content) {
  const normalized = normalizedPlanLine(content);
  if (!normalized) return true;
  return /^(?:not set|not generated|not applicable|n a|none|tbc|tbd|placeholder|left blank|fill (?:this|it) in|type (?:what|the)|to be (?:added|completed|confirmed)|complete (?:this|later))(?:\s|$)/.test(normalized);
}

function projectClosingSection(section) {
  const heading = normalizedPlanLine(section && section.heading);
  return /\b(?:plenary|exit|closing|close|wrap up)\b/.test(heading)
    || /\bshare\b.*\breflect\b/.test(heading)
    || /\b(?:final|submission)\b.*\bcheck\b/.test(heading);
}

function planContentLines(sections, { excludeHeadings = null } = {}) {
  return (Array.isArray(sections) ? sections : []).flatMap(section => {
    if (excludeHeadings && excludeHeadings.test(String(section && section.heading || ''))) return [];
    return String(section && section.content || '').replace(/\r/g, '').split(/\n+|(?<=[.!?])\s+/)
      .map(line => line.trim()).filter(Boolean);
  });
}

function projectInstructionViolation(sections) {
  return planContentLines(sections, { excludeHeadings: /resources?|preparation/i }).find(line => {
    if (/\b(?:before|prior to)\b[^.!?]{0,100}\b(?:project|assessment|session)\b/i.test(line)) return false;
    return /^(?:the\s+)?(?:teacher\s*(?::|—|-)?\s*(?:will\s+)?)?(?:teach(?:es)?\b|demonstrat(?:e|es)\b|model(?:s)?\b|show(?:s)?\s+(?:students?|learners?|pupils?)\s+how|explain(?:s)?\s+how|lead(?:s)?\s+guided practice|guide(?:s)?\s+(?:students?|learners?|pupils?)\s+through)/i.test(line)
      || /^(?:introduce|review|recap)\s+(?:the\s+)?(?:lesson\s+)?(?:\w+\s+){0,2}(?:concept|content|skills?|methods?|shortcuts?|vocabulary|topic)\b/i.test(line);
  });
}

function testInstructionViolation(sections) {
  return (Array.isArray(sections) ? sections : []).flatMap(section => {
    const heading = normalizedPlanLine(section && section.heading);
    return String(section && section.content || '').replace(/\r/g, '').split(/\n+|(?<=[.!?])\s+/)
      .map(line => ({ heading, line: line.trim() })).filter(item => item.line);
  }).find(({ heading, line }) => {
    const lowered = line.toLowerCase()
      .replace(/\b(?:does not|do not|will not|must not|never)\s+(?:teach|model|demonstrate|prompt|explain|give|provide|reveal)[^,;.]*/g, '')
      .replace(/\bwithout\s+(?:teaching|modelling|modeling|demonstrating|prompting|explaining|giving|providing|revealing)[^,;.]*/g, '')
      .replace(/\bno\s+(?:mini[ -]?lesson|guided practice|worked examples?|model answers?|hints?|answers?|solutions?)\b/g, '')
      .trim();
    const administrativeAction = /\b(?:test|assessment)?\s*(?:instructions?|procedures?|rules?|conditions?|expectations?|timing|duration|permitted materials?|access arrangements?|accommodations?|submission|collection|room code|login|begin|start|stop|submit)\b/.test(lowered);
    return /\b(?:mini[ -]?lesson|guided practice|worked example|model answer)\b/.test(lowered)
      || /^(?:the\s+)?teacher\s*(?::|—|-)?\s*(?:will\s+)?(?:teach(?:es)?|demonstrat(?:e|es)|model(?:s)?)\b/.test(lowered)
      || (/^(?:the\s+)?teacher\s*(?::|—|-)?\s*(?:will\s+)?(?:explain(?:s)?|show(?:s)?|instruct(?:s)?)\b/.test(lowered) && !administrativeAction)
      || (/\b(?:mini lesson|model|guided practice|teacher input|explanation)\b/.test(heading)
        && /^(?:teach|demonstrate|model|explain|show|guide|practise|practice|review|recap)\b/.test(lowered)
        && !administrativeAction)
      || /\b(?:teacher|invigilator)\b[^.!?]{0,80}\b(?:review|recap)\b[^.!?]{0,80}\b(?:topic|content|concept|skill|method|questions?|answers?)\b/.test(lowered)
      || /\b(?:guide|lead)\b[^.!?]{0,80}\bpractice\b/.test(lowered)
      || /\b(?:give|provide|offer|reveal|show)\b[^.!?]{0,60}\b(?:a\s+)?(?:hint|answer|solution)\b/.test(lowered)
      || /\b(?:correct answer|answer is|solution is|answer key\s*:)/.test(lowered)
      || /\b(?:explain|show)\b[^.!?]{0,60}\bhow to\b[^.!?]{0,60}\b(?:answer|solve|calculate|complete)\b/.test(lowered);
  });
}

function assessmentPreparationResourceIssue(sections) {
  const list = Array.isArray(sections) ? sections : [];
  const namedResources = list.filter(section => /\b(?:resources?|preparation|revision|study materials?|reference materials?)\b/i.test(String(section && section.heading || '')));
  // Some school templates have no dedicated Resources row. In that case the
  // preparation support still has to appear in one of the existing fields; the
  // template headings and order remain untouched.
  const allLines = (namedResources.length ? namedResources : list).flatMap(section => String(section && section.content || '')
    .replace(/\r/g, '').split(/\n+|(?<=[.!?])\s+/).map(line => line.trim()).filter(Boolean));
  const preparationLines = namedResources.length ? allLines : allLines.filter(line => /\b(?:before|prior to|ahead of|in preparation for|pre-assessment|pre assessment)\b/i.test(line));
  const text = preparationLines.join('\n').toLowerCase();
  const disclosureText = text.replace(/\b(?:without|do not|does not|must not|never)\s+(?:reproduc(?:e|ing)|includ(?:e|ing)|provid(?:e|ing)|show(?:ing)?|expos(?:e|ing)|us(?:e|ing))\b[^.;\n]*/g, '');
  const exposesAssessment = /\b(?:answer key|correct answers?|model answers?|marking (?:guide|scheme)|worked solutions?|teacher[- ]only answers?)\b/.test(disclosureText)
    || /\b(?:live|actual|final|current)\s+(?:test|assessment|project)?\s*(?:questions?|answers?|solutions?|rubric|criteria)\b/.test(disclosureText)
    || /\b(?:completed|finished|ready-made|fully worked)\s+(?:assessed\s+)?(?:project|product|task|investigation|response|letter|document)\b/.test(disclosureText);
  if (exposesAssessment) return 'preparation resources expose live assessment content, answers or a completed assessed product';

  const beforeAssessment = /\b(?:before|prior to|ahead of|in preparation for|pre-assessment|pre assessment)\b/.test(text);
  const preparationAction = /\b(?:practise|practice|rehearse|rehearsal|review|revise|revision|study|prepare|preparation|refresh)\b/.test(text);
  const learningSupport = /\b(?:activity|exercise|task|quiz|questions?|guide|checklist|reference|prompt card|cue card|vocabulary|glossary|flashcards?|handout|worksheet|tutorial|video|example|sample|knowledge|concepts?|skills?|techniques?|methods?)\b/.test(text);
  if (!beforeAssessment || !preparationAction || !learningSupport) {
    return 'preparation resources must include a before-assessment review, rehearsal or reference activity';
  }
  return '';
}

function dedupeSectionLines(sections) {
  return (Array.isArray(sections) ? sections : []).map(section => {
    const seen = new Set();
    const content = String(section && section.content || '').replace(/\r/g, '').split('\n').filter(line => {
      const normalized = normalizedPlanLine(line);
      if (!normalized || normalized.length < 12) return true;
      if (seen.has(normalized)) return false;
      seen.add(normalized);
      return true;
    }).join('\n').trim();
    return { ...section, content };
  });
}

function restoreOptionalTemplateSections(raw, templateText, structuredSequence = false) {
  if (structuredSequence) return raw;
  const expected = strictTemplateHeadings(templateText);
  const sections = Array.isArray(raw && raw.sections) ? raw.sections : [];
  if (!expected.length || !sections.length) return raw;
  const used = new Set();
  const ordered = [];
  for (const heading of expected) {
    const index = sections.findIndex((section, sectionIndex) => !used.has(sectionIndex)
      && normalizedPlanLine(section && section.heading) === normalizedPlanLine(heading));
    if (index >= 0) {
      used.add(index);
      ordered.push({ ...sections[index], heading });
      continue;
    }
    if (!isAllowedBlankPlanSection({ heading })) return raw;
    ordered.push({ heading, content: '', stageId: 'teach' });
  }
  sections.forEach((section, index) => { if (!used.has(index)) ordered.push(section); });
  return { ...(raw || {}), sections: ordered };
}

function projectPlenaryHasSubmissionConfirmation(content) {
  const text = String(content || '').toLowerCase();
  const submitted = /\b(?:all|every)\b[^\n.]{0,120}\b(?:submit|submitted|submission|handed in|uploaded)\b/.test(text)
    || /\b(?:submit|submitted|submission|handed in|uploaded)\b[^\n.]{0,120}\b(?:all|every)\b/.test(text);
  const teacherCheck = /teacher[^\n.]{0,140}\b(?:check|checks|confirm|confirms|verify|verifies|ensure|ensures)\b/.test(text);
  return submitted && teacherCheck;
}

function ensureProjectSubmissionConfirmation(raw, lessonPurpose = 'lesson') {
  if (normalizeLessonPurpose(lessonPurpose) !== 'project') return raw;
  const sections = Array.isArray(raw && raw.sections) ? raw.sections.map(section => ({ ...section })) : [];
  const plenaries = sections
    .map((section, index) => ({ section, index }))
    .filter(({ section }) => projectClosingSection(section));
  if (!plenaries.length) return raw;
  const requiredLine = 'Teacher checks the LessonScope submission list and confirms that every student has submitted before the class finishes.';
  for (const { section, index } of plenaries) {
    if (projectPlenaryHasSubmissionConfirmation(section.content)) continue;
    sections[index].content = [String(section.content || '').trim(), requiredLine].filter(Boolean).join('\n');
  }
  return { ...(raw || {}), sections };
}

function repairGeneratedPlan(raw, { lessonPurpose = 'lesson', templateText = '', structuredSequence = false } = {}) {
  return ensureProjectSubmissionConfirmation(
    restoreOptionalTemplateSections(raw, templateText, structuredSequence),
    lessonPurpose,
  );
}

function lessonPlanIssues(raw, { lessonPurpose = 'lesson', templateText = '', structuredSequence = false } = {}) {
  const purpose = normalizeLessonPurpose(lessonPurpose);
  const sections = Array.isArray(raw && raw.sections) ? raw.sections : [];
  const issues = [];
  if (!sections.length) return ['lesson-plan sections are missing'];
  const blankHeadings = sections.filter(section => !isAllowedBlankPlanSection(section) && !String(section && section.content || '').trim()).map(section => String(section && section.heading || 'unnamed section'));
  if (blankHeadings.length) issues.push(`these sections are empty: ${blankHeadings.join(', ')}`);
  if (purpose !== 'lesson') {
    const placeholderHeadings = sections.filter(section => !isAllowedBlankPlanSection(section)
      && String(section && section.content || '').trim()
      && isPlaceholderPlanContent(section.content)).map(section => String(section && section.heading || 'unnamed section'));
    if (placeholderHeadings.length) issues.push(`these sections still contain placeholder content: ${placeholderHeadings.join(', ')}`);
  }

  const expected = structuredSequence ? [] : strictTemplateHeadings(templateText);
  if (expected.length) {
    const actual = sections.map(section => String(section && section.heading || '').trim());
    if (actual.length !== expected.length || expected.some((heading, index) => normalizedPlanLine(actual[index]) !== normalizedPlanLine(heading))) {
      issues.push(`template fields must be returned once each in this exact order: ${expected.join(', ')}`);
    }
  }

  const seenLines = new Set();
  const repeated = new Set();
  for (const section of sections) {
    for (const line of String(section && section.content || '').replace(/\r/g, '').split('\n')) {
      const normalized = normalizedPlanLine(line);
      if (normalized.length < 20) continue;
      if (/^(teaching model gradual release|teaching model: gradual release|i do|we do|you do together|you do alone)$/i.test(normalized)) continue;
      if (seenLines.has(normalized)) repeated.add(line.trim());
      seenLines.add(normalized);
    }
  }
  if (repeated.size) issues.push(`repeated instructions must be removed: ${[...repeated].slice(0, 3).join(' | ')}`);

  const text = sections.map(section => String(section && section.content || '')).join('\n').toLowerCase();
  if (purpose === 'project') {
    const projectAction = /(?:students?|learners?|pupils?|candidates?)\s*(?::|—|-)?\s*(?:will\s+)?(?:create|produce|design|build|draft|investigate|complete|prepare|compose|construct|make|revise|present|submit|write|edit|solve|perform|apply|assemble|program|calculate|draw|record|research|test|evaluate|refine|upload)/;
    const findSectionText = pattern => String((sections.find(section => pattern.test(String(section && section.heading || ''))) || {}).content || '').toLowerCase();
    const launchText = findSectionText(/intro|starter|hook|launch/i);
    const activityText = findSectionText(/activit|main|create|project work|task/i);
    const plenarySections = sections.filter(projectClosingSection);
    const plenaryText = plenarySections.map(section => String(section && section.content || '')).join('\n').toLowerCase();
    if (!/\b(project|product|performance|investigation|solution|artefact|artifact)\b/.test(text)) issues.push('the plan does not identify the assessed project outcome');
    if (!projectAction.test(text)) issues.push('the plan does not state what students independently produce or do');
    if (!/\b(checkpoint|milestone|revise|feedback|submit|submission|present|presentation|reflect|reflection)\b/.test(text)) issues.push('the plan has no project checkpoint, revision, submission, presentation or reflection');
    if (!/teacher\s*(?::|—|-)?\s*(?:will\s+)?(?:circulates?|observes?|monitors?|facilitates?|checks?|records?|grades?|assesses?)/.test(text)) issues.push('the teacher is not positioned as a project facilitator and assessor');
    if (launchText && !(/\b(project|product|performance|investigation|solution|artefact|artifact|outcome)\b/.test(launchText) || /\b(?:project|task|assessment) brief\b/.test(launchText))) issues.push('the project launch is a generic lesson introduction instead of explaining the assessed outcome');
    if (activityText && !projectAction.test(activityText)) issues.push('the main activity is teacher-led instead of students creating the project work');
    if (!plenarySections.length) {
      issues.push('the project plan has no plenary or closing section for submission confirmation');
    } else if (!projectPlenaryHasSubmissionConfirmation(plenaryText)) {
      issues.push('the project plenary does not require the teacher to confirm that every student submitted');
    }
    const taughtDuringProject = projectInstructionViolation(sections);
    if (taughtDuringProject) issues.push('the project session teaches or demonstrates assessed skills instead of letting students perform them');
    if (launchText && /\b(?:brief discussion|prior knowledge|share[^.!?]{0,80}(?:experience|already know)|what [^.!?]{0,50} is and why|introduce (?:the )?(?:lesson )?objectives?)\b/.test(launchText)) {
      issues.push('the project launch uses a generic lesson discussion instead of the task brief, phases and success criteria');
    }
    const resourceIssue = assessmentPreparationResourceIssue(sections);
    if (resourceIssue) issues.push(resourceIssue);
  }
  if (purpose === 'test') {
    if (!/\b(independent|independently)\b/.test(text)) issues.push('the test plan does not state that students work independently');
    if (!/\b(supervise|supervises|supervision|invigilate|invigilation|monitor|monitors)\b/.test(text)) issues.push('the test plan does not explain teacher supervision');
    if (!/\b(submit|submission|collect|collection)\b/.test(text)) issues.push('the test plan does not explain collection or submission');
    if (!/\b(procedure|instructions?|conditions?|expectations?|timing|duration|access arrangements?|accommodations?|permitted materials?|room code|login)\b/.test(text)) issues.push('the test plan does not explain test procedures or access arrangements');
    if (!/\b(mark|marks|marked|marking|grade|grades|graded|grading|score|scores|scoring)\b/.test(text)) issues.push('the test plan does not explain marking or score recording');
    if (testInstructionViolation(sections)) issues.push('the test plan contains teaching, modelling, guided practice, hints or answers instead of administration only');
    const resourceIssue = assessmentPreparationResourceIssue(sections);
    if (resourceIssue) issues.push(resourceIssue);
  }
  return issues;
}

function objectiveLines(objectives) {
  return String(objectives || '').replace(/\r/g, '').split('\n')
    .map(line => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter(Boolean);
}

function criterionFromObjective(objective) {
  let text = String(objective || '').trim()
    .replace(/^\s*(?:\d+[A-Z]+(?:\.\d+)+|[A-Z]{0,5}\d+(?:\.\d+)*)\s*[:.)•–—-]?\s*/i, '')
    .replace(/[.!?]+$/, '');
  const colon = text.indexOf(':');
  if (colon >= 0 && text.slice(colon + 1).trim()) text = text.slice(colon + 1).trim();
  text = text.replace(/^(?:students?\s+(?:will|can|should)\s+|learners?\s+(?:will|can|should)\s+)/i, '');
  if (/^understand\b/i.test(text)) text = text.replace(/^understand\b/i, 'explain');
  if (/^know\b/i.test(text)) text = text.replace(/^know\b/i, 'describe');
  if (!text) return '';
  return `I can ${text.charAt(0).toLowerCase()}${text.slice(1)}.`;
}

function deriveSuccessCriteria(objectives, limit = 5) {
  return objectivesList(objectives).map(criterionFromObjective).filter(Boolean).slice(0, limit);
}

function normalizeGeneratedCriteria(criteria, objectives) {
  const generated = (Array.isArray(criteria) ? criteria : [])
    .map(value => String(value || '').replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter(Boolean)
    .map(value => {
      const sentence = /^i can\b/i.test(value) ? value : `I can ${value.charAt(0).toLowerCase()}${value.slice(1)}`;
      return /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
    });
  return generated.length ? generated : deriveSuccessCriteria(objectives);
}

function ensureGradualReleaseVisible(sections) {
  const list = Array.isArray(sections) ? sections.map(section => ({ ...section })) : [];
  const activityIndex = list.findIndex(section => /activit|main teaching|teacher steps|lesson development/i.test(String(section.heading || '')));
  if (activityIndex < 0) return list;
  const section = list[activityIndex];
  let content = String(section.content || '').trim();
  if (!/^teaching model:\s*gradual release/im.test(content)) content = `Teaching model: Gradual Release\n${content}`.trim();
  const required = [
    ['I Do', 'Teacher: Model the target skill with a worked example and verbalise each decision.\nStudents: Watch, listen, and respond to a quick check.'],
    ['We Do', 'Teacher: Guide a shared example with prompts and immediate feedback.\nStudents: Suggest each step and explain their reasoning.'],
    ['You Do Together', 'Teacher: Monitor paired practice and address misconceptions.\nStudents: Complete a supported example together and compare their process with the success criteria.'],
    ['You Do Alone', 'Teacher: Set an independent task and collect evidence of learning.\nStudents: Complete the task independently and self-check against the success criteria.'],
  ];
  for (const [label, fallback] of required) {
    if (!new RegExp(`(?:^|\\n)${label.replace(/ /g, '\\s+')}\\s*(?:[:(]|$)`, 'im').test(content)) {
      content += `\n${label}\n${fallback}`;
    }
  }
  list[activityIndex] = { ...section, content: content.trim() };
  return list;
}

function assessmentPhaseLines(lessonPurpose, options = {}, assessmentDraft = null) {
  const purpose = normalizeLessonPurpose(lessonPurpose);
  if (purpose === 'lesson') return [];
  const opts = normalizeAssessmentOptions(options);
  const typeNames = { mcq: 'multiple-choice', 'short-answer': 'short-answer', 'extended-response': 'extended-response', practical: purpose === 'project' ? 'Project practical' : 'Practical' };
  const draftSections = Array.isArray(assessmentDraft && assessmentDraft.sections)
    ? assessmentDraft.sections.filter(section => section && Array.isArray(section.items) && section.items.length)
    : [];
  if (draftSections.length) {
    return draftSections.map((section, index) => {
      const type = typeNames[section.type] || String(section.type || 'assessment section').replace(/-/g, ' ');
      const title = String(section.title || type).trim();
      const itemCount = section.items.length;
      const marks = section.items.reduce((sum, item) => sum + (Number(item && item.marks) || 0), 0);
      const countLabel = `${itemCount} ${section.type === 'practical'
        ? (itemCount === 1 ? 'criterion' : 'criteria')
        : section.type === 'mcq'
          ? (itemCount === 1 ? 'question' : 'questions')
          : (itemCount === 1 ? 'item' : 'items')}`;
      if (section.type === 'mcq') {
        return `Assessment phase ${index + 1} — ${title} (LessonScope ${type}): Students independently answer ${countLabel} (${marks} marks). Teacher starts the section, supervises without displaying or explaining the questions, and confirms submissions.`;
      }
      if (section.type === 'practical') {
        return purpose === 'project'
          ? `Assessment phase ${index + 1} — ${title} (${type}): Students complete ${countLabel} (${marks} marks). Teacher displays only safe stage directions, circulates without giving answers, and records evidence in LessonScope.`
          : `Assessment phase ${index + 1} — ${title} (${type}): Students complete ${countLabel} (${marks} marks). Teacher announces only timing, permitted materials and submission instructions, supervises without prompting, and records marks in LessonScope.`;
      }
      return `Assessment phase ${index + 1} — ${title} (${type}): Students complete ${countLabel} independently in LessonScope (${marks} marks). Teacher supervises without explaining answers and marks the responses after submission.`;
    });
  }

  const otherTypes = opts.questionTypes.filter(type => type !== 'mcq');
  const remainingMarks = opts.questionTypes.includes('mcq') && otherTypes.length ? opts.totalMarks - opts.mcqCount : null;
  return opts.questionTypes.map((type, index) => {
    if (type === 'mcq') {
      return `Assessment phase ${index + 1} — LessonScope multiple-choice: Students independently answer ${opts.mcqCount} questions${otherTypes.length ? ` (${opts.mcqCount} marks)` : ''}. Teacher starts the section, supervises without displaying or explaining the questions, and confirms submissions.`;
    }
    if (type === 'practical') {
      return purpose === 'project'
        ? `Assessment phase ${index + 1} — Project practical: Students complete the assessed task${remainingMarks != null && otherTypes.length === 1 ? ` (${remainingMarks} marks)` : ''}. Teacher displays only safe stage directions, circulates without giving answers, and records evidence in LessonScope.`
        : `Assessment phase ${index + 1} — Practical: Students complete the assessed task${remainingMarks != null && otherTypes.length === 1 ? ` (${remainingMarks} marks)` : ''}. Teacher announces only timing, permitted materials and submission instructions, supervises without prompting, and records marks in LessonScope.`;
    }
    return `Assessment phase ${index + 1} — ${typeNames[type]}: Students complete this section independently in LessonScope. Teacher supervises without explaining answers and marks the responses after submission.`;
  });
}

function ensureAssessmentFlowVisible(sections, lessonPurpose, options = {}, assessmentDraft = null) {
  const purpose = normalizeLessonPurpose(lessonPurpose);
  if (purpose === 'lesson') return Array.isArray(sections) ? sections : [];
  const list = Array.isArray(sections) ? sections.map(section => ({ ...section })) : [];
  if (!list.length) return list;
  const lines = assessmentPhaseLines(purpose, options, assessmentDraft);
  if (!lines.length) return list;
  let target = list.findIndex(section => /assessment|evaluat|marking/i.test(String(section.heading || '')));
  if (target >= 0) {
    // The assessment row is the teacher-facing source of truth. Replace model
    // prose here so stale counts or allocations cannot contradict the editable
    // assessment draft that will be published and shown in the slide flow.
    list[target].content = lines.join('\n');
    return list;
  }
  target = list.findIndex(section => /main activit|learner activit|student activit|procedure/i.test(String(section.heading || '')));
  if (target < 0) target = list.findIndex(section => /plan|create|practi|task|lesson/i.test(String(section.heading || '')));
  if (target < 0) target = list.length - 1;
  list[target].content = [String(list[target].content || '').trim(), ...lines].filter(Boolean).join('\n');
  return list;
}

function finalizeLessonPlan(raw, { objectives = '', suppliedSuccessCriteria = [], teachingModelId = 'standard', lessonPurpose = 'lesson' } = {}) {
  const supplied = (Array.isArray(suppliedSuccessCriteria) ? suppliedSuccessCriteria : [])
    .map(value => String(value || '').trim()).filter(Boolean);
  const key=v=>v.toLowerCase().replace(/[.!?]+$/,'').trim();
  const rawCriteria=Array.isArray(raw?.successCriteria)?raw.successCriteria:[];
  const remaining=rawCriteria.filter(v=>typeof v==='string'&&!supplied.some(s=>key(s)===key(v)));
  const generated=rawCriteria.length&&remaining.length===0?[]:normalizeGeneratedCriteria(remaining,objectives);
  const additions=generated.filter(v=>!supplied.some(s=>key(s)===key(v)));
  const successCriteria = supplied.length ? [...supplied,...(lessonPurpose==='lesson'?additions:[])] : generated;
  const addedSuccessCriteria=supplied.length&&lessonPurpose==='lesson'?additions:[];
  const sections = dedupeSectionLines(normalizeLessonPurpose(lessonPurpose) === 'lesson' && teachingModelId === 'gradual_release'
    ? ensureGradualReleaseVisible(raw && raw.sections)
    : (Array.isArray(raw && raw.sections) ? raw.sections : []));
  return { ...(raw || {}), learningOutcome: cleanOutcome(raw?.learningOutcome), sections, successCriteria, addedSuccessCriteria };
}

function placeholderPlan(objectives, teachingModel, lessonPurpose = 'lesson') {
  const model = getTeachingModel(teachingModel);
  const purpose = normalizeLessonPurpose(lessonPurpose);
  const stageAt = index => model.stages[Math.min(index, model.stages.length - 1)].id;
  if (purpose === 'project') {
    return {
      sections: [
        { heading: 'Project Overview', stageId: stageAt(0), content: 'Students complete an assessed project product based on the supplied objectives.' },
        { heading: 'Learning Objectives', stageId: stageAt(0), content: objectives || 'Students demonstrate the supplied project objectives through their finished product.' },
        { heading: 'Project Launch', stageId: stageAt(0), content: 'Teacher launches the project brief, outcome, working conditions, phases and success criteria.' },
        { heading: 'Project Work and Checkpoints', stageId: stageAt(2), content: 'Students create and revise the required product through visible checkpoints.\nTeacher circulates, observes progress and records assessment evidence without demonstrating the assessed skills.' },
        { heading: 'Submission and Plenary', stageId: stageAt(4), content: 'Teacher checks the LessonScope submission list and confirms that every student has submitted before the class finishes.' },
        { heading: 'Resources and Differentiation', stageId: stageAt(2), content: 'Before the project, students use an unassessed practice activity and a prerequisite-skills reference checklist to rehearse on a separate sample. Provide the project brief, required materials, a stage checklist and access support while keeping the assessed outcome unchanged.' },
        { heading: 'Assessment', stageId: stageAt(3), content: 'Teacher grades the submitted product against the approved criteria and records evidence in LessonScope.' },
      ],
    };
  }
  if (purpose === 'test') {
    return {
      sections: [
        { heading: 'Test Overview', stageId: stageAt(0), content: 'Students complete the configured assessment under formal test conditions.' },
        { heading: 'Learning Objectives', stageId: stageAt(0), content: objectives || 'Students independently demonstrate the supplied assessment objectives.' },
        { heading: 'Test Procedures', stageId: stageAt(1), content: 'Teacher states the test instructions, permitted materials, timing and access arrangements before the assessment starts.' },
        { heading: 'Independent Test', stageId: stageAt(2), content: 'Students work independently while the teacher supervises the room and records procedural concerns.' },
        { heading: 'Submission and Collection', stageId: stageAt(4), content: 'Students submit their work when instructed.\nTeacher confirms collection before dismissing the class.' },
        { heading: 'Preparation Resources', stageId: stageAt(0), content: 'Before the test, students use a revision worksheet and an unassessed rehearsal activity to review the prerequisite knowledge and skills on separate material.' },
        { heading: 'Access Arrangements', stageId: stageAt(2), content: 'Teacher applies approved accommodations without changing the assessed standard.' },
        { heading: 'Assessment and Marking', stageId: stageAt(3), content: 'Teacher marks the collected work and records scores in LessonScope before releasing results.' },
      ],
    };
  }
  const contents = {
    launch: 'Connect to prior knowledge and introduce the lesson.',
    teach: 'Explain the new idea with a clear example.',
    practice: 'Guide students through practice, then let them try.',
    check: 'Check understanding and address misconceptions.',
    reflect: 'Summarise the learning and complete an exit check.',
  };
  if (model.id === 'standard') {
    return {
      sections: [
        { heading: 'Lesson Overview', stageId: 'launch', content: 'Placeholder overview (no OPENAI_API_KEY set).' },
        { heading: 'Learning Objectives', stageId: 'launch', content: objectives || 'Objectives go here.' },
        { heading: 'Starter', stageId: 'launch', content: 'Placeholder starter activity.' },
        { heading: 'Main Teaching', stageId: 'teach', content: 'Placeholder main teaching.' },
        { heading: 'Activity', stageId: 'practice', content: 'Placeholder activity.' },
        { heading: 'Plenary / Exit Card', stageId: 'reflect', content: 'Placeholder plenary.' },
      ],
    };
  }
  return {
    sections: model.stages.map((stage, index) => ({
      heading: stage.label,
      stageId: stage.id,
      content: index === 0 && objectives ? objectives : (contents[stage.id] || stage.purpose),
    })),
  };
}

const MCQ_ITEM_SCHEMA = ASSESSMENT_DRAFT_SCHEMA.properties.sections.items.properties.items.items;

function assessmentContext(input, assessmentOptions) {
  return {
    subject: input.subject,
    topic: input.topic,
    grade: input.grade,
    objectives: input.objectives,
    sourceMaterialText: input.sourceMaterialText,
    lessonPurpose: input.lessonPurpose,
    ...assessmentOptions,
  };
}

function normalizedAssessmentCandidate(raw, context) {
  if (!raw || !Array.isArray(raw.sections) || !raw.sections.length) return null;
  return normalizeAssessmentDraft(raw, context);
}

function trimExtraMcqItems(draft, requestedCount) {
  if (!draft || !Array.isArray(draft.sections)) return draft;
  let remaining = requestedCount;
  return {
    ...draft,
    sections: draft.sections.map(section => {
      if (section.type !== 'mcq') return section;
      const items = (section.items || []).slice(0, Math.max(0, remaining));
      remaining -= items.length;
      return { ...section, items };
    }).filter(section => section.type !== 'mcq' || section.items.length),
  };
}

async function generateMissingMcqItems(client, count, context, existingPrompts = []) {
  const items = [];
  const seenPrompts = existingPrompts.map(value => String(value || '').trim()).filter(Boolean);
  while (items.length < count) {
    const batchSize = Math.min(10, count - items.length);
    const keys = Array.from({ length: batchSize }, (_, index) => `item_${index + 1}`);
    const properties = Object.fromEntries(keys.map(key => [key, MCQ_ITEM_SCHEMA]));
    const prompt = `Create exactly ${batchSize} additional multiple-choice question${batchSize === 1 ? '' : 's'} for this assessment.
Subject: ${String(context.subject || '').trim()}
Topic: ${String(context.topic || '').replace(/-/g, ' ').trim()}
Grade level: ${String(context.grade || '').trim()}
Learning objectives:
${String(context.objectives || '').trim()}

${classworkAssessmentPrompt(context.classwork)}Return one different question in every required property (${keys.join(', ')}). Each item is worth 1 mark and needs 2-6 plausible options, one unambiguous correct zero-based correctIndex, and an empty answerKey. Do not repeat or rephrase any existing question below.
${seenPrompts.length ? `Existing questions:\n${seenPrompts.join('\n')}` : ''}
${context.sourceMaterialText ? `Relevant source material:\n${String(context.sourceMaterialText).slice(0, 5000)}` : ''}`;
    const response = await client.chat.completions.create({
      model: MODEL,
      max_tokens: Math.min(6000, 500 + batchSize * 450),
      messages: [{ role: 'user', content: prompt }],
      response_format: {
        type: 'json_schema',
        json_schema: {
          name: 'assessment_mcq_completion',
          strict: true,
          schema: { type: 'object', properties, required: keys, additionalProperties: false },
        },
      },
    });
    const text = response.choices[0]?.message?.content;
    if (!text) throw new Error('No additional assessment questions returned from the model');
    const parsed = JSON.parse(text);
    const generated = keys.map(key => parsed[key]);
    if (generated.some(item => !item || !String(item.prompt || '').trim())) throw new Error('An additional assessment question was incomplete');
    items.push(...generated);
    seenPrompts.push(...generated.map(item => item.prompt));
  }
  return items;
}

async function completeAssessmentMcqs(client, draft, context, options) {
  if (!draft || !options.questionTypes.includes('mcq')) return draft;
  let repaired = trimExtraMcqItems(draft, options.mcqCount);
  const current = repaired.sections.filter(section => section.type === 'mcq')
    .reduce((sum, section) => sum + (section.items || []).length, 0);
  if (current >= options.mcqCount) return normalizeAssessmentDraft(repaired, context);
  const existingPrompts = repaired.sections.filter(section => section.type === 'mcq')
    .flatMap(section => (section.items || []).map(item => item.prompt));
  const additions = await generateMissingMcqItems(client, options.mcqCount - current, context, existingPrompts);
  let target = repaired.sections.find(section => section.type === 'mcq');
  if (!target) {
    target = {
      title: 'Multiple choice', type: 'mcq', instructions: 'Choose the best answer.',
      objectiveIndexes: objectiveLines(context.objectives).map((_, index) => index), items: [],
    };
    const desiredIndex = Math.max(0, options.questionTypes.indexOf('mcq'));
    repaired.sections.splice(Math.min(desiredIndex, repaired.sections.length), 0, target);
  }
  target.items = [...(target.items || []), ...additions];
  return normalizeAssessmentDraft(repaired, context);
}

async function repairAssessmentDraft(client, initialDraft, context, options) {
  let bestDraft = normalizedAssessmentCandidate(initialDraft, context);
  let bestIssues = assessmentDraftIssues(bestDraft, options);
  const onlyMcqCountNeedsRepair = issues => issues.length > 0
    && issues.every(issue => issue === 'mcq section is missing'
      || /expected \d+ multiple-choice items but received \d+/.test(issue)
      || issue === 'each multiple-choice item must be worth exactly 1 mark'
      || /^phase \d+ \(mcq\) must be worth \d+ marks but received \d+$/.test(issue)
      || /^expected \d+ total marks but received \d+$/.test(issue));

  if (onlyMcqCountNeedsRepair(bestIssues)) {
    try {
      const completed = await completeAssessmentMcqs(client, bestDraft, context, options);
      const issues = assessmentDraftIssues(completed, options);
      if (!issues.length) return completed;
      bestDraft = completed;
      bestIssues = issues;
    } catch (err) {
      console.error('Targeted assessment question completion failed:', err.message);
    }
  }

  let previousIssues = bestIssues;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const correction = previousIssues.length
      ? `\n\nThe previous assessment failed these checks: ${previousIssues.join('; ')}. Correct every issue, especially the exact item count.`
      : '';
    const response = await client.chat.completions.create({
      model: MODEL,
      max_tokens: 12000,
      messages: [{ role: 'user', content: assessmentOnlyPrompt(context) + correction }],
      response_format: { type: 'json_schema', json_schema: { name: 'assessment_draft', strict: true, schema: ASSESSMENT_DRAFT_SCHEMA } },
    });
    const text = response.choices[0]?.message?.content;
    if (!text) throw new Error('No assessment draft returned from the model');
    const parsed = JSON.parse(text);
    let candidate = normalizedAssessmentCandidate(parsed, context);
    if (candidate && options.questionTypes.includes('mcq')) candidate = await completeAssessmentMcqs(client, candidate, context, options);
    if (candidate && options.practicalCount) {
      try { candidate = await require('./assessment-practical-repair').completePracticalPhase(client, candidate, context, options, MODEL); }
      catch (error) { console.error('Targeted practical completion failed:', error.message); }
    }
    const issues = assessmentDraftIssues(candidate, options);
    if (!issues.length) return candidate;
    if (!bestDraft || issues.length < bestIssues.length) {
      bestDraft = candidate;
      bestIssues = issues;
    }
    previousIssues = issues;
  }
  const error = new Error(`assessment draft did not meet the required checks (${bestIssues.join('; ')})`);
  error.qualityIssues = bestIssues;
  throw error;
}

// Long unit lists need a stable allocation, not a fresh guess each period.
// Preserve the curriculum order; short lists and mixed teaching/reflection
// sequences keep their existing flexible progression.
function sequenceObjectiveFocus(objectives, count, number) {
  const lines = objectivesList(objectives);
  if (!count || !number || lines.length < count * 2) return null;
  return lines.slice(Math.floor((number - 1) * lines.length / count), Math.floor(number * lines.length / count));
}

async function generateLessonPlan({ subject, topic, grade = 'middle school', tone = 'clear and engaging', objectives, successCriteria = [], templateText, unitBlock = '', sourceMaterialText = '', planningFrameworkText = '', teachingModel = 'standard', sequence = null, structuredSequence = false, sequenceLessonNumber = null, previousLessonPlanText = '', lessonPurpose = 'lesson', assessmentTotalMarks = 50, assessmentStructure = 'balanced', assessmentDeliveryMode = 'live', assessmentBrief = '', assessmentQuestionTypes = [], assessmentMcqCount = 15, assessmentPhases = [], regenerate = false, lessonSettings = null, lessonIntent = 'teach', sequenceLessonPurposes = [], reflectionMcqCount = 8, explicitPeriodObjectives = false }) {
  if (lessonPurpose === 'lesson') objectives = objectivesList(objectives).join('\n');
  const reflecting = lessonPurpose === 'lesson' && lessonIntent === 'reflect';
  const reflectionCount = Math.max(1, Math.min(20, parseInt(reflectionMcqCount,10)||8));
  const teachingModelId = reflecting ? 'standard' : normalizeTeachingModelId(teachingModel);
  const model = getTeachingModel(teachingModelId);
  const settings = lessonSettings ? lessonDesign.normalize(lessonSettings, { lessonPurpose, lessonCount: sequence?.lessonCount || 1 }) : null;
  const designLesson = Number(sequenceLessonNumber) || 1;
  const hasPlannedGame = !!(settings?.game && (structuredSequence || settings.game.lesson === designLesson));
  const purpose = normalizeLessonPurpose(lessonPurpose);
  const assessmentOptions = normalizeAssessmentOptions({ assessmentTotalMarks, assessmentStructure, assessmentDeliveryMode, assessmentBrief, assessmentQuestionTypes, assessmentMcqCount, assessmentPhases });
  const cleanSequence = sequence && sequence.enabled ? {
    enabled: true,
    lessonCount: Math.min(10, Math.max(2, parseInt(sequence.lessonCount, 10) || 3)),
    periodMinutes: Math.min(180, Math.max(5, parseInt(sequence.periodMinutes, 10) || 35)),
  } : null;
  const cleanLessonNumber = cleanSequence && sequenceLessonNumber != null
    ? Math.min(cleanSequence.lessonCount, Math.max(1, parseInt(sequenceLessonNumber, 10) || 1))
    : null;
  const periodObjectives = !explicitPeriodObjectives && purpose === 'lesson' && !reflecting && cleanLessonNumber && !sequenceLessonPurposes.includes('reflect')
    ? sequenceObjectiveFocus(objectives, cleanSequence.lessonCount, cleanLessonNumber) : null;
  if (!process.env.OPENAI_API_KEY) {
    if (reflecting) throw new Error('AI generation is unavailable. Your existing lesson is unchanged; retry when generation is available.');
    console.log('No OPENAI_API_KEY set — using placeholder lesson plan.');
    const placeholder = placeholderPlan(objectives, teachingModelId, purpose);
    if (cleanSequence && structuredSequence && !cleanLessonNumber) {
      placeholder.sections = Array.from({ length: cleanSequence.lessonCount }, (_, lessonIndex) =>
        placeholder.sections.map(section => ({ ...section, lesson: lessonIndex + 1 }))
      ).flat();
    }
    const assessmentDraft = fallbackDraft({ subject, topic, grade, objectives, lessonPurpose: purpose, assessmentTotalMarks: assessmentOptions.totalMarks, assessmentStructure: assessmentOptions.structure, assessmentDeliveryMode: assessmentOptions.deliveryMode, assessmentBrief: assessmentOptions.brief, assessmentQuestionTypes: assessmentOptions.questionTypes, assessmentMcqCount: assessmentOptions.mcqCount, assessmentPhases: assessmentOptions.phaseRequirements });
    const finalized = finalizeLessonPlan(placeholder, { objectives, suppliedSuccessCriteria: successCriteria, teachingModelId, lessonPurpose: purpose });
    finalized.sections = ensureAssessmentFlowVisible(finalized.sections, purpose, assessmentOptions, assessmentDraft);
    return { ...finalized, teachingModelId, lessonPurpose: purpose, assessmentDraft, sequence: cleanSequence, sequenceLessonNumber: cleanLessonNumber };
  }
  const { wrap } = require('./cache');
  const cachedOrGenerated = await wrap('lesson-plan', {
    subject: String(subject || '').toLowerCase().trim(),
    topic: String(topic || '').toLowerCase().trim(),
    grade: String(grade || 'middle school').trim(),
    tone: String(tone || 'clear and engaging').trim(),
    objectives: String(objectives || '').trim(),
    successCriteria: (Array.isArray(successCriteria) ? successCriteria : []).map(String).map(value => value.trim()).filter(Boolean),
    templateText: String(templateText || '').slice(0, TEMPLATE_PROMPT_LIMIT).trim(),
    unitBlock: String(unitBlock || '').slice(0, 2000).trim(),
    sourceMaterialText: String(sourceMaterialText || '').slice(0, 5000).trim(),
    planningFrameworkText: String(planningFrameworkText || '').slice(0, 7000).trim(),
    teachingModelId,
    lessonPurpose: purpose,
    assessmentOptions,
    lessonPlanQualityVersion: 14,
    lessonIntent, sequenceLessonPurposes, reflectionMcqCount, explicitPeriodObjectives,
    planningModel: purpose === 'lesson' ? LESSON_MODEL : MODEL,
    observationGuidanceVersion: OBSERVATION_GUIDANCE_VERSION,
    lessonSettings: settings,
    sequence: cleanSequence,
    structuredSequence: !!(cleanSequence && structuredSequence && !cleanLessonNumber),
    sequenceLessonNumber: cleanLessonNumber,
    previousLessonPlanText: String(previousLessonPlanText || '').slice(0, 96000).trim(),
    regenerate,
  }, async () => {
    const client = aiClient();
    let basePrompt = buildPrompt({ subject, topic, grade, tone, objectives, successCriteria, templateText, unitBlock, sourceMaterialText, planningFrameworkText, teachingModel: teachingModelId, sequence: cleanSequence, structuredSequence: !!(cleanSequence && structuredSequence && !cleanLessonNumber), sequenceLessonNumber: cleanLessonNumber, previousLessonPlanText, lessonPurpose: purpose, assessmentOptions });
    basePrompt += '\n' + outcomePrompt();
    if (purpose === 'lesson' && !cleanLessonNumber) basePrompt += '\nOBJECTIVE COVERAGE: The single detailed teachingEvidence checkpoint is NOT the only assessment in the lesson. Within the teaching/practice sections, explicitly connect EVERY supplied objective to a concrete learner task and an observable response that the teacher checks. Use the objective codes where available. For a unit review, organise related objectives into concise review tasks or stations, with the exact question/action, expected response and how every learner shows it. A single task can cover several objectives only when its observable responses genuinely demonstrate each one. Include research, practical and diagram tasks where required, not only oral recall. Do not hide these checks in the objectives list, success criteria or resources. Keep them within the requested time; do not claim all objectives are checked by one generic exit question.';
    if (cleanSequence && cleanLessonNumber) basePrompt += '\nSEQUENCE COVERAGE SCOPE: Select a manageable, coherent subset of objectives for this period (typically two to four main objectives in a 35-minute period, with related enquiry skills embedded where genuinely practised), guided by its position in the sequence and previous lessons. State this period\'s focus and its objective codes in the Lesson Overview. The full objective list and success criteria describe the whole sequence, not tasks to cram into this lesson. Explicitly state that remaining objectives are reserved for subsequent periods (without outlining those periods). Distribute all supplied objectives across the connected sequence; do not attempt the entire unit in each short lesson. Earlier approved lessons count towards coverage. Use the final period to address remaining gaps and consolidate. Keep concrete teaching, learner practice and checks for each objective addressed in this period.';
    if (explicitPeriodObjectives) basePrompt += '\nThe supplied objectives belong exclusively to this lesson. Cover all of them here. Earlier lesson content is context only; do not import its objectives or require coverage of other lessons.';
    if (periodObjectives) basePrompt += '\nREQUIRED PERIOD ALLOCATION: Teach, practise and individually check exactly these core objectives in this period:\n' + periodObjectives.join('\n') + '\nOther objectives in the whole-unit list are assigned to other periods. Do not introduce extra topics or turn their success criteria into activities now. Supporting safety and prerequisite reminders are allowed. Preserve the whole-sequence criteria separately. On the last period, also close any genuine gaps from the earlier plans.';
    if (sequenceLessonPurposes.length && purpose === 'lesson') basePrompt += '\nSequence intentions (apply only to the current period): ' + sequenceLessonPurposes.slice(0,10).map((intent,i) => `Lesson ${i+1}: ${intent === 'reflect' ? 'check understanding and reflect on previously taught objectives' : 'teach and practise'}`).join('; ');
    if (reflecting) basePrompt += `\nTHIS PERIOD IS A FORMATIVE CHECK AND REFLECTION LESSON. This overrides the normal teach-new-content flow. Use the earlier approved lessons and supplied objectives; do not introduce new assessed content. Plan a brief starter/recap without giving question answers, an independent check of ${Math.max(1,Math.min(20,Number(reflectionMcqCount)||8))} multiple-choice questions, then review misconceptions, allow corrections with explanations, and finish with a different short recheck. Return every actual MCQ, distinct options, zero-based correctIndex, explanation and a supplied objective link in reflectionCheck. Do not duplicate the questions or answer key in sections: the app appends them to the main activity. Plan the independent-check timings there. Keep answers hidden until everyone has submitted their initial attempt. Include time for student reflection against success criteria. Initial independent answers and post-feedback corrections are distinct evidence, not a formal test score. If an objective requires a practical demonstration, include a brief independent practical check as well; multiple-choice answers alone cannot establish that skill. Preserve school headings. Teaching evidence checks and responsive support belong AFTER the independent check. The outcome describes demonstrating the previously taught knowledge, not learning new content.`;
    const draftContext = assessmentContext({ subject, topic, grade, objectives, sourceMaterialText, lessonPurpose: purpose }, assessmentOptions);
    const schema = planSchema(model, cleanSequence, !!(cleanSequence && structuredSequence && !cleanLessonNumber), purpose !== 'lesson', purpose === 'lesson');
    if (reflecting) { schema.properties.reflectionCheck = reflectionSchema(reflectionCount); schema.required.push('reflectionCheck'); }
    if (hasPlannedGame) { schema.properties.gamePlacement = lessonDesign.placementSchema(); schema.required.push('gamePlacement'); }
    const exactHeadings = !templateText && purpose === 'lesson' && model.id === 'standard'
      ? ['Lesson Overview', 'Learning Objectives', 'Starter / Hook', 'Main Teaching', 'Guided Practice / Activity', 'Plenary / Exit Card', 'Resources & Differentiation']
      : strictTemplateHeadings(templateText);
    if (exactHeadings.length) {
      schema.properties.sections.items.properties.heading.enum = exactHeadings;
      const count = exactHeadings.length * (cleanSequence && structuredSequence && !cleanLessonNumber ? cleanSequence.lessonCount : 1);
      schema.properties.sections.minItems = count;
      schema.properties.sections.maxItems = count;
      const activityHeadings = exactHeadings.filter(h => !/reflection|resources|objectives|overview|phonics/i.test(h));
      if (schema.properties.teachingEvidence && activityHeadings.length) {
        schema.properties.teachingEvidence.items.properties.sectionHeading.enum = activityHeadings;
        schema.properties.teachingEvidence.items.properties.timings.items.properties.sectionHeading.enum = activityHeadings;
      }
      if (hasPlannedGame && activityHeadings.length) schema.properties.gamePlacement.properties.sectionHeading.enum = activityHeadings;
    }
    if (hasPlannedGame) {
      schema.properties.gamePlacement.properties.startMinute.enum = [settings.game.startMinute];
      schema.properties.gamePlacement.properties.durationMinutes.enum = [settings.game.durationMinutes];
    }
    let lastIssues = [];
    let previousDraft = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      const correction = lastIssues.length ? `\n\nYour previous draft failed these required checks: ${lastIssues.join('; ')}. Correct every issue in the new response.` : '';
      const response = await client.chat.completions.create({
        model: purpose === 'lesson' ? LESSON_MODEL : MODEL,
        max_tokens: reflecting || (cleanSequence && structuredSequence && !cleanLessonNumber) ? 12000 : (purpose === 'lesson' ? Math.min(12000, Math.max(6000, objectivesList(objectives).length * 450)) : 12000),
        messages: [
          { role: 'system', content: observationPromptBlock(purpose) + (purpose === 'lesson' ? '\nReturn teachingEvidence with exactly one checkpoint per lesson. Use lesson=1 for a single or staged lesson; for a structured sequence use the matching section.lesson. sectionHeading must exactly match an existing teaching/practice section. Provide a concrete question, expectedReasoning, an allLearnerCheck response method, a specific ifThenResponse to a likely misconception (and extension when ready), a new recheck task, and studentReview describing a criterion-based self-check and actual revision. These will be inserted into the chosen section, so allocate time within its activity and do not duplicate them in section content. Do not put these in Reflection, Resources, Objectives or Overview. Each field must be substantive, topic-specific and classroom-ready, not generic advice.' : '') + correction },
          { role: 'user', content: basePrompt + lessonDesign.prompt(settings, structuredSequence && settings?.game ? settings.game.lesson : designLesson) + require('./game-teaching-guide').gamePrompt(settings?.game && (structuredSequence || settings.game.lesson === designLesson) ? settings.game : null) },
          ...(previousDraft ? [{role:'assistant',content:previousDraft},{role:'user',content:correction+' Return the complete corrected plan.'}] : []),
        ],
        response_format: { type: 'json_schema', json_schema: { name: 'lesson_plan', strict: true, schema } },
      });
      const text = response.choices[0]?.message?.content;
      if (!text) throw new Error('No lesson plan returned from the model');
      previousDraft = text;
      const parsed = repairGeneratedPlan(JSON.parse(text), {
        lessonPurpose: purpose,
        templateText,
        structuredSequence: !!(cleanSequence && structuredSequence && !cleanLessonNumber),
      });
      const planIssues = lessonPlanIssues(parsed, { lessonPurpose: purpose, templateText, structuredSequence: !!(cleanSequence && structuredSequence && !cleanLessonNumber) });
      if (purpose === 'lesson') {
        if (reflecting) {
          lastIssues = reflectionIssues(parsed.reflectionCheck, reflectionCount);
          if (lastIssues.length) continue;
          const reflected = includeReflectionQuestions(parsed);
          if (reflected.issues.length) { lastIssues=reflected.issues; continue; }
          parsed.sections = reflected.plan.sections;
        }
        const timingOptions = { sequenceLessonNumber: cleanLessonNumber, periodMinutes: settings?.durationMinutes || (cleanSequence && cleanSequence.periodMinutes) };
        const timedPlan = attempt === 3
          ? await repairCheckpointTimings(client, parsed, timingOptions, { model: LESSON_MODEL, settings })
          : parsed;
        const integrated = integrateTeachingEvidence(timedPlan, timingOptions);
        const gameResult = lessonDesign.integrateGame(integrated.plan, settings, designLesson, !!(structuredSequence && !cleanLessonNumber));
        const candidate = finalizeLessonPlan(gameResult.plan, {
          objectives, suppliedSuccessCriteria: successCriteria, teachingModelId, lessonPurpose: purpose,
        });
        const coverageIssues = await reviewObjectives(client, candidate, {
          objectives: periodObjectives && cleanLessonNumber < cleanSequence.lessonCount ? periodObjectives.join('\n') : objectives, settings,
          sequence: explicitPeriodObjectives || (periodObjectives && cleanLessonNumber < cleanSequence.lessonCount) ? null : cleanSequence, lessonNumber: cleanLessonNumber, previousLessonPlanText, model: LESSON_MODEL,
        });
        lastIssues = [...planIssues, ...integrated.issues, ...gameResult.issues, ...coverageIssues, ...(!cleanOutcome(candidate.learningOutcome) ? ['Provide a concise assessable learningOutcome.'] : [])];
        if (!lastIssues.length) return { ...candidate, teachingModelId, sequence: cleanSequence, sequenceLessonNumber: cleanLessonNumber };
        continue;
      }
      if (planIssues.length) {
        lastIssues = planIssues;
        continue;
      }
      try {
        const assessmentDraft = await repairAssessmentDraft(client, parsed.assessmentDraft, draftContext, assessmentOptions);
        return { ...parsed, assessmentDraft, teachingModelId, sequence: cleanSequence, sequenceLessonNumber: cleanLessonNumber };
      } catch (err) {
        lastIssues = Array.isArray(err.qualityIssues) && err.qualityIssues.length
          ? err.qualityIssues
          : [err.message || 'assessment draft could not be completed'];
      }
    }
    const issues = [...new Set(lastIssues)];
    const error = new Error(`The automatic ${purpose} plan did not meet the required quality checks (${issues.join('; ')}). Please generate it again.`);
    error.qualityIssues = issues;
    throw error;
  });
  const finalized = finalizeLessonPlan(cachedOrGenerated, { objectives, suppliedSuccessCriteria: successCriteria, teachingModelId, lessonPurpose: purpose });
  const assessmentDraft = normalizeAssessmentDraft(cachedOrGenerated.assessmentDraft, { subject, topic, grade, objectives, lessonPurpose: purpose, ...assessmentOptions });
  finalized.sections = ensureAssessmentFlowVisible(finalized.sections, purpose, assessmentOptions, assessmentDraft);
  return { ...finalized, teachingModelId, lessonPurpose: purpose, assessmentDraft, sequence: cleanSequence, sequenceLessonNumber: cleanLessonNumber };
}

// Render an accepted plan to a compact text block to feed into slide generation.
function planToText(plan) {
  return (plan.sections || []).map(s => `## ${s.heading}${s.stageId ? ` [stage: ${s.stageId}]` : ''}\n${s.content}`).join('\n\n');
}

module.exports = {
  TEMPLATE_PROMPT_LIMIT, generateLessonPlan, planToText, planSchema, sequenceObjectiveFocus,
  sequencePromptBlock, sequenceStepPromptBlock, buildPrompt,
  deriveSuccessCriteria, finalizeLessonPlan, ensureGradualReleaseVisible,
  ensureAssessmentFlowVisible, strictTemplateHeadings, dedupeSectionLines, lessonPlanIssues, isAllowedBlankPlanSection,
  restoreOptionalTemplateSections, ensureProjectSubmissionConfirmation, repairGeneratedPlan, repairAssessmentDraft,
};
