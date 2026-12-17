// Timecodes are shared by the release voice mixer and the offline subtitles.
const OriginScript = [
  [
    "The last warm window",
    "The Queen's hive once lit up the moon.",
    "Then the sun faded. Every window went dark.",
    "She saw our lantern. Could it warm her hive?",
  ],
  [
    "The heart of Mars",
    "On Mars, Titan dug homes for tiny friends.",
    "One swing woke a crystal deep underground.",
    "It built him armour he couldn't take off!",
  ],
  [
    "The missing pilot",
    "One pilot knew every path through Saturn's rings.",
    "Until a black hole pulled her ship inside.",
    "One pilot went in. A dozen came out!",
  ],
  [
    "The runaway storm",
    "Above Jupiter, a rainmaker tended a desert garden.",
    "He called for just one little cloud.",
    "But the storm grew too strong to stop!",
  ],
  [
    "A hunger for light",
    "Far away, a giant star folded inwards.",
    "A hungry creature woke inside the dying star.",
    "It swallowed whole worlds. Now it sees Earth.",
  ],
].map(([title, ...words]) => ({
  title,
  lines: words.map((line, i) => [0.2 + 5 * i, line]),
}));
if (typeof module === "object") module.exports = OriginScript;
