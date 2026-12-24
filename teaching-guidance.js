// Guidance for existing structured fields. Do not change the schema, request
// extra slides or add extra model calls. Teacher materials take precedence.
function guidance(subject, extras, topic) {
  if (
    !extras.teachingAnimations ||
    (extras.lessonPurpose && extras.lessonPurpose !== "lesson") ||
    extras.assessmentDraft
  )
    return "";
  const common =
    "For teacher modelling only, preserve the approved method, wording, examples and values. Where useful, use one concise representation with a short title. For a short worked process use worked.task plus 2–6 ordered worked.steps. For terms use vocab with exact definitions. For dated events use one chronological bullet per event, in the form YYYY — event. Keep any essential visual. For text-only demonstrations choose TEXT_HEAVY. In speakerNotes include a short prediction question, one plausible error to listen for and one specific correction. Finish with an independent check using a different example. Adapt language and challenge to the supplied grade. For early learners model with familiar objects, for middle grades elicit a reason and for older students test a counterexample. Include a scaffold and an extension in the notes, not as extra student slides. Never claim a learner made an error without evidence. Never move a student task or its answer into a demonstration.";
  let focus = "";
  if (/^math(s|ematics)?$/i.test(subject))
    focus =
      "For a simple calculation model, the example may contain the expression alone with ×, ÷, + or −. Keep the working in notes unless the plan requires it on the slide. Use the requested method and never alter an example to fit a layout.";
  else if (/comput|coding|\bict\b|digital literacy/i.test(subject))
    focus =
      "Use shortcuts for exact keyboard actions. For a simple variable trace use visual.type steps, visual.items containing the actual blocks, such as Set score to 2 then Change score by 5, one instruction per item. Retain any required programming language or syntax.";
  else if (/english|language|literacy|grammar|phonics/i.test(subject))
    focus =
      "For grammar modelling, put a complete short sentence in example and use one role — word bullet per target. Each target must be an exact unique word from the sentence. Never guess a role from spelling.";
  else if (extras.presentationStyle === "primary")
    focus =
      "For two contrasting examples use visual.type compare with two complete items. For a connected concept use visual.type concept. Use cycle only for a true repeating process.";
  const route = require("./teaching-topics").lookup(subject, topic);
  if (route) {
    focus +=
      " When the approved lesson models " +
      route.name +
      ": " +
      route.cue +
      " Keep the specific topic visible in the model title. A possible teacher prompt is: " +
      route.question +
      " Use only supplied or lesson-appropriate content. Do not force this format on other slides.";
  }
  return "\n" + common + " " + focus + "\n";
}
module.exports = { guidance };
