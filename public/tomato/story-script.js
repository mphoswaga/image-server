// One script for the caption clock, the release mixer and offline narration.
// Each cue is [seconds, spoken line, optional title, optional speaker].
const StoryScript = (() => {
  const scripts = {
    prologue: {
      seconds: 32,
      speaker: "keeper",
      cues: [
        [0, "Every evening, we lit the lantern on our school roof."],
        [5.6, "That night, a star moved the wrong way."],
        [10.6, "One by one, the lights went out."],
        [15.8, "I ran as fast as I could."],
        [21.4, "One spark. That was all we had left."],
        [26.3, "If I held it high enough, would someone see us?"],
      ],
    },
    // Separate reels let the next recording buffer during the current one.
    // They share the picture clock and can be regenerated independently.
    ending: {
      seconds: 15.5,
      speaker: "keeper",
      cues: [
        [0, "I held it up. This time, the stars answered.", "The last lantern"],
        [5, "Light spread down our street, window by window.", "One window at a time"],
        [10, "City by city, the whole world lit up.", "Home"],
      ],
    },
    reunion: {
      seconds: 20,
      speaker: "keeper",
      cues: [
        [0, "The hive lit up. Tiny wings beat again.", "The Moon"],
        [4, "Titan could finally reach his friends.", "Mars"],
        [8, "Twelve voices became one.", "Saturn’s rings"],
        [12, "The storm broke. The garden bloomed.", "Jupiter"],
        [16, "Even the darkest heart began to glow.", "Earth orbit"],
      ],
    },
    heroes: {
      seconds: 16.5,
      speaker: "sol",
      cues: [
        [0, "Look outside, pilots. We made it home!", "Captain Sol"],
        [6, "They saw my light. Now I could see theirs.", "The school roof", "keeper"],
        [10.5, "You saved Earth! Well done, Aurora Fleet!", "Aurora Fleet saved Earth!"],
      ],
    },
    regroup: {
      seconds: 23,
      speaker: "sol",
      cues: [
        [0, "The fleet pulled back. The sky went dark.", "A quiet Earth"],
        [6, "Pilots, do you see it? There, on the roof!", "Captain Sol"],
        [13, "The spark is safe. We can try again, together.", "One more chance", "keeper"],
      ],
    },
    homeward: {
      seconds: 13,
      speaker: "sol",
      cues: [
        [0, "The glowing tomatoes show the way back.", "Homeward bound"],
        [6, "Welcome home, pilots! Everyone’s back aboard the Aurora.", "Welcome home, Aurora Fleet!"],
      ],
    },
    ready: { seconds: 1.6, speaker: "sol", cues: [[0, "Get ready, pilots!"]] },
  };
  const memories = [
    [
      "One tiny wing stopped beating.",
      "The Queen folded her wings around the little one.",
      "There! A warm light, on the blue planet.",
    ],
    [
      "Titan pulled against the crystal.",
      "Crack! A spark leapt from his fist.",
      "Could Earth’s lantern melt the armour?",
    ],
    ["Twelve faces. Twelve voices.", "Which one was hers?", "A single light could lead her home."],
    [
      "The wind bent the last flower.",
      "He caught the lightning before it struck.",
      "He needed the lantern to calm the sky.",
    ],
    [
      "Another planet. Another meal.",
      "But one tiny light refused to go out.",
      "Why did that little spark feel so warm?",
    ],
  ];
  memories.forEach((lines, i) => {
    scripts["memory" + i] = { seconds: 15, speaker: "sol", cues: lines.map((line, j) => [[0, 5, 9.5][j], line]) };
  });
  return scripts;
})();
if (typeof module === "object") module.exports = StoryScript;
