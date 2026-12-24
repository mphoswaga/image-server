const fixtures = [
  [
    "ICT",
    "Device functions",
    "Computer parts",
    {
      bullets: [
        "Monitor: Shows text and pictures.",
        "Keyboard: Lets us type letters and numbers.",
        "Mouse: Moves the pointer on the screen.",
        "Speakers: Play sounds.",
      ],
    },
  ],
  ["Mathematics", "Clock", "Telling the time", { example: "3:45" }],
  ["Mathematics", "Coordinates", "Plotting points", { example: "(4, 7)" }],
  ["Maths", "Place value", "Place value", { example: "4052" }],
  [
    "Science",
    "Food chain",
    "Food chains",
    { visual: { type: "steps", items: ["Grass", "Rabbit", "Fox"] } },
  ],
  [
    "Computing",
    "Input process output",
    "Input, process, output",
    {
      visual: {
        type: "steps",
        items: ["Type a letter", "Read the key", "Show the letter"],
      },
    },
  ],
  [
    "English",
    "Word building",
    "Compound words",
    { example: "rain + bow = rainbow" },
  ],
  ["Music", "Rhythm", "Rhythm", { example: "clap rest clap clap" }],
];
module.exports = fixtures;
