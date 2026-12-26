// Original cross-curricular teaching ideas. Topic labels guide modelling only.
// They never supply the lesson's facts, numbers, dates or assessment answers.
const areas = [
  [
    "Mathematics",
    "math|maths|numeracy|mathematics",
    [
      [
        "Place value",
        "place value|partitioning|expanded form|tens and ones|hundreds and tens",
        "Use a single whole number of 2–5 digits as example where appropriate.",
        "What value does each digit contribute?",
      ],
      [
        "Clock",
        "telling the time|telling time|analogue clocks|reading clocks|half past|quarter past|quarter to",
        "Use a single 12-hour time h:mm in example. Leave the answer out of the title.",
        "How can the hour hand help you check the minutes?",
      ],
      [
        "Coordinates",
        "coordinates|cartesian plane|plotting points|ordered pairs|first quadrant",
        "For a point in the first quadrant use one (x, y) example with integers from 0 to 10.",
        "Which distance do you measure first?",
      ],
      [
        "Calculation",
        "addition|subtraction|multiplication|division|equal groups|equal sharing|arrays|regrouping|number bonds|times tables|fractions|fraction bars",
        "Show one exact expression in example when the method permits.",
        "How could you check the calculation another way?",
      ],
      [
        "Method",
        "decimals|percentages|ratio|proportion|rounding|negative numbers|factors|multiples|prime numbers|square numbers|algebra|equations|sequences|money|unit conversion|elapsed time|perimeter|area|volume|averages|probability",
        "Model the reasoning and include units in worked.steps.",
        "What would be a sensible estimate?",
      ],
      [
        "Compare",
        "angles|triangles|quadrilaterals|polygons|symmetry|translation|reflection|rotation|3D shapes|nets|capacity|mass|length",
        "Compare two examples using the same property.",
        "Which property tells you how to classify these?",
      ],
    ],
  ],
  [
    "English",
    "english|english language|literacy|english as a second language|esl|efl|language arts",
    [
      [
        "Word building",
        "prefixes|suffixes|root words|compound words|word families|morphemes",
        "Use one verified word sum with its result, such as rain + bow = rainbow in example only if supplied parts join without spelling changes.",
        "How does each part contribute to the meaning?",
      ],
      [
        "Word focus",
        "nouns|verbs|adjectives|adverbs|pronouns|prepositions|conjunctions|determiners|articles|subject and predicate|past tense|present tense|future tense|parts of speech|grammar",
        "Use a sentence and exact role — word pairs.",
        "What changes if we replace just one word?",
      ],
      [
        "Evidence",
        "inference|comprehension|main idea|prediction|character traits|setting|point of view|author intent|fact and opinion|similes|metaphors|personification|alliteration|poetry",
        "Reveal a short source quotation before the interpretation.",
        "Which words support that reading?",
      ],
      [
        "Method",
        "phonics|blending|segmenting|syllables|spelling|capital letters|punctuation|commas|apostrophes|direct speech|paragraphs|story planning|persuasive writing|editing|summarising",
        "Model one revision at a time in worked.steps.",
        "How does this change affect the reader?",
      ],
    ],
  ],
  [
    "Science",
    "science|natural sciences|biology|chemistry|physics|general science|natural sciences and technology",
    [
      [
        "Food chain",
        "food chains|food chain|producers and consumers|energy transfer in ecosystems",
        "Use visual.type steps and 2–4 actual organism names ordered from food to eater for one linear food chain only. Keep the organism labels themselves free of instructions like Start with or Add. Use arrows to show energy transfer, not a numbered list of tasks. Sunlight belongs outside the organism chain. For a scene or photo, depict the named organisms, never classroom or computer stock.",
        "Which way does energy move?",
      ],
      [
        "Diagram",
        "parts of a plant|plant parts|plant cell|animal cell|water cycle",
        "Use the exact diagram topic as title and visual.type diagram only when the existing labels fit.",
        "How does each part contribute to the whole?",
      ],
      [
        "Cycle",
        "plant life cycle|life cycles|germination|pollination|metamorphosis|rock cycle|carbon cycle|phases of the moon",
        "Use visual.type cycle only for four recurring stages, otherwise steps.",
        "What evidence would show that the next stage has begun?",
      ],
      [
        "Compare",
        "habitats|adaptations|vertebrates|invertebrates|classification|solids and liquids|states of matter|properties of materials|conductors and insulators|reversible changes|mixtures|solutions|acids and bases|renewable energy",
        "Use comparable observations for two cases.",
        "Which observation helps distinguish these cases?",
      ],
      [
        "Method",
        "photosynthesis|digestion|respiration|circulation|skeleton|muscles|senses|nutrition|teeth|evaporation|condensation|melting|freezing|dissolving|filtration|electric circuits|magnets|forces|gravity|friction|sound|light|shadows|reflection|earth and space|solar system|day and night|seasons|fair tests",
        "Reveal cause, observation and explanation in order.",
        "What would we observe if one condition changed?",
      ],
    ],
  ],
  [
    "Geography",
    "geography|physical geography|environmental studies",
    [
      [
        "Coordinates",
        "coordinates|plotting points|cartesian coordinates",
        "Use a single Cartesian point (x, y) only for a Cartesian grid, never latitude or longitude.",
        "Which axis gives the first value?",
      ],
      [
        "Diagram",
        "water cycle|hydrological cycle",
        "Use visual.type diagram with title The water cycle if suitable.",
        "Where could this water go next?",
      ],
      [
        "Method",
        "map reading|compass directions|map scale|grid references|latitude|longitude|time zones|contours|erosion|weathering|deposition|volcanoes|earthquakes|plate tectonics|flooding",
        "Reveal location, process and result in worked.steps.",
        "What would you expect to see on a map?",
      ],
      [
        "Compare",
        "continents|oceans|countries|capital cities|rivers|mountains|coasts|deserts|rainforests|biomes|climate zones|weather and climate|settlements|urbanisation|migration|population|trade|natural resources|sustainability",
        "Compare places using a shared feature or measurement.",
        "How might location explain the difference?",
      ],
    ],
  ],
  [
    "ICT",
    "ict|computing|computer science|digital literacy|computer studies|technology|coding|computer programming|information technology|information and communication technology|robotics",
    [
      [
        "Input process output",
        "input process output|ipo model|input processing output",
        "Use three visual.type steps items, one concrete input, processing action and output, in that order.",
        "How would changing the input affect the output?",
      ],
      [
        "Trace",
        "algorithms|sequencing|debugging|variables|loops|repetition|selection|conditionals|events|scratch|codequest|robotics|flowcharts|pseudocode",
        "Ask for a prediction before tracing the next instruction. Never replace loops with unrelated variable updates.",
        "Which instruction explains this result?",
      ],
      [
        "Vocabulary",
        "computer parts|parts of a computer|parts of the computer|computer components|computer hardware|what is a computer|hardware|software|input devices|output devices|storage devices|operating systems|networks|internet|digital footprints|passwords|online safety|cyberbullying|copyright|search engines",
        "Pair each term with its function using vocab.",
        "Which feature helps you identify the correct tool?",
      ],
      [
        "Method",
        "files and folders|file management|document creation|formatting|copy and paste|keyboard shortcuts|presentations|spreadsheets|cells and ranges|formulas|sorting|filtering|data handling|databases|digital research|source evaluation|image editing|animation|email",
        "Show each action and its visible effect in worked.steps.",
        "How could you tell that the action worked?",
      ],
    ],
  ],
  [
    "History",
    "history|world history|social studies|humanities|social sciences",
    [
      [
        "Timeline",
        "chronology|timelines|early civilisations|ancient egypt|ancient greece|roman empire|middle ages|renaissance|industrial revolution|world war one|world war two|independence|civil rights|space exploration|inventions|history of transport",
        "Use chronological dated bullets only when exact years are supplied. Keep BCE or approximate dates in the source format.",
        "What changed between these events?",
      ],
      [
        "Evidence",
        "primary sources|secondary sources|artefacts|oral history|local history|historical evidence|historical significance|cause and effect|continuity and change|historical perspectives",
        "Present evidence before interpretations and distinguish uncertainty.",
        "What can this source tell us, and what is missing?",
      ],
    ],
  ],
  [
    "Art and Design",
    "art|arts|art and design|visual arts|fine art",
    [
      [
        "Compare",
        "primary colours|secondary colours|colour mixing|warm and cool colours|complementary colours|line|texture|shape|form|tone|contrast|pattern|symmetry|perspective|composition|portraits|landscapes|sculpture|collage",
        "Compare one visible feature in two supplied examples.",
        "Where does your eye go first and why?",
      ],
    ],
  ],
  [
    "Music",
    "music|music education",
    [
      [
        "Rhythm",
        "rhythm|beat|pulse|rests|rhythmic patterns|body percussion",
        "For a basic four-beat pattern put four space-separated clap or rest tokens in example. Each token lasts one beat.",
        "Can you keep the pulse during a rest?",
      ],
      [
        "Compare",
        "pitch|tempo|dynamics|timbre|duration|instruments|instrument families|melody|harmony|notation|ostinato|musical form",
        "Compare one musical feature and suggest what to listen for.",
        "What changed in the sound?",
      ],
    ],
  ],
  [
    "Physical Education",
    "pe|physical education|sport|sports",
    [
      [
        "Method",
        "balance|coordination|agility|warm up|cool down|running|jumping|throwing|catching|passing|dribbling|striking|gymnastics|dance|teamwork|fair play",
        "Model one movement cue at a time using only approved instructions.",
        "What could a partner look for?",
      ],
    ],
  ],
  [
    "Languages",
    "languages|modern foreign languages|foreign languages|french|spanish|german|vietnamese|mandarin|chinese|arabic|afrikaans|portuguese|italian|japanese|korean",
    [
      [
        "Vocabulary",
        "greetings|introductions|numbers|colours|family|food|clothes|weather|school|directions|transport|daily routines|time|questions|conversation|descriptions|animals|days of the week",
        "Use supplied target language and meanings in vocab. Preserve accents, script and word order.",
        "Can you use the phrase in a different situation?",
      ],
    ],
  ],
  [
    "Design and Technology",
    "design technology|design and technology|dt|engineering|stem|steam",
    [
      [
        "Method",
        "design brief|research|sketching|prototyping|testing|evaluation|structures|mechanisms|levers|gears|pulleys|bridges|materials|textiles|product design",
        "Connect each design decision to a requirement or test result.",
        "Which test would show if the design works?",
      ],
    ],
  ],
  [
    "Global Perspectives",
    "global perspectives|citizenship|civics|pshe|life skills|wellbeing|personal development",
    [
      [
        "Evidence",
        "community|rights and responsibilities|democracy|elections|diversity|culture|identity|emotions|friendship|conflict resolution|cooperation|empathy|global issues|climate change|recycling|research questions|bias|reliable sources",
        "Use a neutral example and compare viewpoints using stated reasons.",
        "What evidence could help us consider another view?",
      ],
    ],
  ],
  [
    "Business and Economics",
    "business|business studies|economics|accounting|economic and management sciences|ems|financial literacy",
    [
      [
        "Method",
        "needs and wants|goods and services|scarcity|opportunity cost|supply and demand|budgeting|saving|costs|revenue|profit|loss|entrepreneurship|marketing|cash flow|balance sheet",
        "Use supplied figures with units and show a check in worked.steps.",
        "Which assumption could change the outcome?",
      ],
    ],
  ],
  [
    "Drama",
    "drama|theatre|performing arts",
    [
      [
        "Compare",
        "voice|gesture|facial expression|movement|improvisation|characterisation|dialogue|role play|stage directions|storytelling",
        "Show a line or action before discussing different interpretations.",
        "How might the audience understand the change?",
      ],
    ],
  ],
  [
    "Religious Education",
    "religious education|religious studies|religion|ethics|philosophy",
    [
      [
        "Evidence",
        "beliefs|festivals|symbols|places of worship|sacred texts|values|rituals|traditions|moral dilemmas|ethical reasoning",
        "Attribute interpretations to the supplied sources and avoid generalising.",
        "What does the example tell us about this perspective?",
      ],
    ],
  ],
];
const normalize = (t) =>
  String(t || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const subjects = new Map(),
  catalog = [];
for (const [subject, aliases, groups] of areas) {
  const list = [];
  for (const [format, names, cue, question] of groups)
    for (const name of names.split("|")) {
      const row = { subject, name, format, cue, question };
      list.push(row);
      catalog.push(row);
    }
  list.sort((a, b) => b.name.length - a.name.length);
  for (const alias of [subject, ...aliases.split("|")])
    subjects.set(normalize(alias), list);
}
function lookup(subject, topic) {
  const list = subjects.get(normalize(subject));
  if (!list) return null;
  const title = " " + normalize(topic) + " ";
  return (
    list.find((r) => title.includes(" " + normalize(r.name) + " ")) || null
  );
}
function subjectName(subject) {
  return subjects.get(normalize(subject))?.[0]?.subject;
}
module.exports = { lookup, catalog, subjectName };
