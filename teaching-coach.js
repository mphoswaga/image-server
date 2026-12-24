// Teaching moves, not claims about a learner. Checks are separate practice
// examples. Never insert practice answers into the source slides.
const { gradeProfile } = require("./grade");
const { lookup, subjectName } = require("./teaching-topics");
const { topicVisual } = require("./teaching-topic-visuals");
const { layout } = require("./teaching-layout");

const moves = {
  Mathematics: [
    "Show the quantities with counters or a sketch.",
    "Explain why each step keeps the value correct.",
    "Change one quantity and predict how the result changes.",
    "Listen for a correct answer reached with the wrong operation.",
  ],
  English: [
    "Read the sentence aloud. Point to one word that helps.",
    "Explain how the word changes the meaning.",
    "Replace the word, then read both versions aloud.",
    "Check whether the learner can explain the word in this sentence.",
  ],
  Science: [
    "Point to one thing you can observe.",
    "Explain what the evidence suggests.",
    "Predict what would happen if one condition changed.",
    "Ask which part was observed and which part was inferred.",
  ],
  Geography: [
    "Locate one feature and name it.",
    "Explain the pattern using a feature of the place.",
    "Compare with a second location. What might differ?",
    "Check whether one local example is being treated as a global rule.",
  ],
  History: [
    "Identify who or what the source describes.",
    "Put the events in order and point to evidence.",
    "Find a second possible explanation for the change.",
    "Events in sequence do not by themselves prove a cause.",
  ],
  ICT: [
    "Point to the part or instruction you would use first.",
    "Demonstrate it, then describe what changed.",
    "Predict the result with a different input and test it.",
    "Check that learners distinguish an instruction from its result.",
  ],
  Languages: [
    "Say the word together with a gesture.",
    "Use it in a short exchange with a partner.",
    "Change the speaker or setting and adapt the sentence.",
    "Listen for a literal translation that changes the meaning.",
  ],
  Music: [
    "Tap a slow pulse together.",
    "Perform the pattern and describe one feature.",
    "Repeat at another tempo without changing the pattern.",
    "Check that the pulse continues through a rest.",
  ],
  "Art and Design": [
    "Point to one visible feature.",
    "Describe how this choice affects the picture.",
    "Change one feature and compare the effect.",
    "Separate what the artist did from how it makes you feel.",
  ],
  "Design and Technology": [
    "Identify the need and one constraint.",
    "Show how one feature meets the need.",
    "Change the material and propose a fair test.",
    "A design can look attractive and still miss its purpose.",
  ],
  "Global Perspectives": [
    "Underline one claim.",
    "Find evidence that supports the claim.",
    "Explain how someone with another perspective might respond.",
    "Check whether an opinion has been mistaken for evidence.",
  ],
  "Physical Education": [
    "Show the first movement slowly in your own space.",
    "Describe the movement in order.",
    "Explain how the movement could be adapted for a partner.",
    "Check control before increasing speed.",
  ],
  Drama: [
    "Freeze in a pose that shows the intention.",
    "Show how voice or movement communicates the intention.",
    "Perform the same moment from another point of view.",
    "Ask the audience what they actually observed.",
  ],
  "Business and Economics": [
    "Name the decision and who makes it.",
    "Explain one cost and one benefit.",
    "Change one constraint and defend a different decision.",
    "Check that revenue and profit are distinguished where relevant.",
  ],
  "Religious Education": [
    "Identify the practice or belief being discussed.",
    "Explain its meaning for someone who follows it.",
    "Compare two interpretations respectfully.",
    "Avoid treating one example as the experience of everyone.",
  ],
};
const generic = [
  "Model the first step together.",
  "Explain the example in your own words.",
  "Make a new example and justify it.",
  "Ask for a reason before accepting an answer.",
];
function check(question, choices, key, why, watch, hint) {
  return { question, choices, key, why, watch, hint };
}
function diagnostic(p) {
  const s = p.steps?.[0];
  switch (p.kind) {
    case "Clock":
      return check(
        "The minute hand points to 9. How many minutes past the hour is that?",
        ["9 minutes", "45 minutes", "15 minutes"],
        1,
        "Each big number adds five minutes. Nine groups of five make 45.",
        "Choosing 9 may mean the clock number was read as minutes.",
        "Start at 12 and count in fives as you point.",
      );
    case "Place value":
      return check(
        "What is the value of 6 in 462?",
        ["6", "600", "60"],
        2,
        "The 6 is in the tens place. Six tens make 60.",
        "A choice of 6 may mean the digit and its value are being confused.",
        "Build six bundles of ten and two single ones.",
      );
    case "Coordinates":
      return check(
        "From (0, 0), move 3 squares right and 2 up. Where are you?",
        ["(3, 2)", "(2, 3)", "(3, 0)"],
        0,
        "The first number gives the horizontal position. The second gives the vertical position.",
        "A reversed pair suggests checking the order of the axes.",
        "Trace the horizontal move before moving up.",
      );
    case "Equal groups":
      return check(
        "Three bags each contain four shells. How many shells are there?",
        ["7", "12", "4"],
        1,
        "There are 4 + 4 + 4 shells.",
        "Choosing 7 suggests adding the number of bags to the number in each bag.",
        "Draw three circles and put four dots inside each.",
      );
    case "Fraction bars":
      return check(
        "What is one fifth plus two fifths?",
        ["Three tenths", "Two fifths", "Three fifths"],
        2,
        "The equal parts stay the same size. Count the three shaded fifths.",
        "Three tenths can indicate that the denominators were added.",
        "Split one strip into five equal pieces. Shade one, then two more.",
      );
    case "Food chain":
      return check(
        "A caterpillar eats a leaf. Which way does energy move?",
        [
          "Leaf to caterpillar",
          "Caterpillar to leaf",
          "In both directions equally",
        ],
        0,
        "The caterpillar gets energy from the leaf it eats.",
        "Check for arrows pointing towards the food instead of the eater.",
        "Ask which organism receives energy when it feeds.",
      );
    case "Device functions":
      return check(
        "Which part lets you type a new word?",
        ["Monitor", "Keyboard", "Speakers"],
        1,
        "Pressing keys sends letters to the computer. The monitor shows the result.",
        "A learner may point to where the letters appear.",
        "Mime typing. Then point to where the letters appear.",
      );
    case "Input process output":
      return check(
        "You press a key and a letter appears. Which event is the output?",
        ["Pressing the key", "Reading the key signal", "Showing the letter"],
        2,
        "The screen displays the result of the key press.",
        "Check for confusion between what goes in and what comes out.",
        "Ask what you did first and what you saw afterwards.",
      );
    case "Code trace":
      return check(
        "Start with 3 points. Add 4, then take away 2. What is the final score?",
        ["5", "7", "2"],
        0,
        "The score changes from 3 to 7 to 5.",
        "A choice of 7 may mean the final command was missed.",
        "Write the new score after every command.",
      );
    case "Shortcuts":
      return check(
        "After you copy a word, what puts a copy in a new place?",
        ["Cut", "Paste", "Undo"],
        1,
        "Paste inserts the copied word at the cursor.",
        "Copy alone does not insert the word.",
        "Show the cursor in a new place before pasting.",
      );
    case "Word building":
      if (/rain \+ bow/.test(s))
        return check(
          "Which word is made from two words that can stand alone?",
          ["Helping", "Sunflower", "Unkind"],
          1,
          "Sun and flower can each stand alone.",
          "A prefix or suffix is not always a whole word.",
          "Say each part alone. Does each have its own meaning?",
        );
      break;
    case "Rhythm":
      return check(
        "What happens on a rest in a four-beat pattern?",
        ["Skip a beat", "Clap twice", "Keep counting silently"],
        2,
        "The rest takes time even when there is no clap.",
        "Listen for a missing beat after the rest.",
        "Tap a steady pulse while a partner claps the pattern.",
      );
    case "Timeline":
      return check(
        "Which year comes first?",
        ["1914", "1941", "1904"],
        2,
        "All three start with 19. Compare the final two digits.",
        "Check whether the last digit alone was used.",
        "Line up the dates and compare from left to right.",
      );
    case "Label the diagram":
      if (s === "water-cycle")
        return check(
          "Water vapour cools into tiny liquid drops. What is this called?",
          ["Condensation", "Evaporation", "Collection"],
          0,
          "Condensation changes a gas into a liquid.",
          "Listen for the two directions of change being swapped.",
          "Point to the gas first and the liquid next.",
        );
      break;
  }
  if (!p.kind && ["+", "-", "−"].includes(p.op)) {
    const plus = p.op === "+";
    return plus
      ? check(
          "What is 28 + 9?",
          ["38", "37", "29"],
          1,
          "Add 10 to get 38, then take 1 away.",
          "38 suggests the extra one was left in.",
          "Move ten steps forward, then one step back.",
        )
      : check(
          "What is 32 − 9?",
          ["22", "21", "23"],
          2,
          "Subtract 10 to get 22, then add 1 back.",
          "Check the direction of the adjustment.",
          "Move ten steps back, then one forward.",
        );
  }
  return null;
}
function coach(plan, subject, grade) {
  const title = plan.source?.title || plan.task || "this calculation";
  const route = lookup(subject, title);
  const area = route?.subject || subjectName(subject) || subject;
  const [support, core, extend, watch] = Object.hasOwn(moves, area)
    ? moves[area]
    : generic;
  const band = gradeProfile(grade).band;
  const quiz = require("./teaching-probes").probe(route) || diagnostic(plan);
  const question = route?.question || plan.frames.at(-1).prompt;
  const guide = {
    support: quiz?.hint || support,
    core: band === "early" ? core + " Use a picture or gesture." : core,
    extend:
      band === "senior"
        ? extend + " State an assumption and test its limits."
        : extend,
    watch: quiz?.watch || watch,
    question,
    band,
    model:
      band === "early"
        ? "Show one step. Let pupils point, say it aloud and try with a partner."
        : band === "middle"
          ? "Pause before the next reveal. Ask partners to predict and justify it."
          : "Ask for an independent prediction, an explanation and a case where the method may fail.",
    quiz: quiz || {
      question: "After discussing the example, how confident are you?",
      choices: [
        "I need another example",
        "I can do it with help",
        "I can explain it independently",
      ],
      key: null,
      why: "Confidence is self-reported. Check a fresh example before moving on.",
    },
  };
  return guide;
}
function explore(kind, value) {
  if (
    !["Clock", "Coordinates", "Place value"].includes(kind) ||
    typeof value !== "string" ||
    value.length > 12
  )
    return null;
  const title = {
    Clock: "Read the clock",
    Coordinates: "Plot the point",
    "Place value": "Build the number",
  }[kind];
  const plan = topicVisual(kind, title, [value]);
  if (!plan) return null;
  return layout(plan, { title, primary: "193F5B" });
}
module.exports = { coach, explore };
