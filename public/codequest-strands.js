// Shared vocabulary for the practice path and teacher evidence. These are
// CodeQuest skills, independent of school objective codes and duel scores.
const CodeQuestStrands = (() => {
  const skills = {
    sequence: { name: 'Sequencing', observation: 'Built a working sequence.' },
    trace: {
      name: 'Tracing and prediction',
      observation: 'Predicted the correct end square before the result.',
    },
    debug: { name: 'Debugging', observation: 'Changed a failed test into a working route.' },
    repeat: { name: 'Repetition', observation: 'Ran a Repeat block on a successful route.' },
    efficiency: {
      name: 'Efficiency',
      observation: 'Shortened the supplied code and still reached the goal.',
    },
    parts: { name: 'Decomposition', observation: 'Marked the working route’s sections correctly.' },
  };

  // A single island can practise multiple skills. Keep the film titles and
  // task identifiers independent of the language on the pupil's navigation.
  const topics = {
    steps: {
      title: 'First steps',
      skills: ['sequence'],
      2: ['Put steps in order', 'Say each step aloud. Which way will your pirate face?'],
      3: [
        'Sequence a route',
        'Plan the whole route before testing. Explain why each turn goes where it does.',
      ],
    },
    reef: {
      title: 'Around the rock',
      skills: ['trace'],
      2: ['Predict the next move', 'Point to the next square before you run the code.'],
      3: ['Trace and predict', 'Predict the last square. How would changing one turn affect the route?'],
    },
    repair: {
      title: 'Fix the route',
      skills: ['debug'],
      2: ['Find and fix a bug', 'Run the starter code. Find the first step that goes wrong.'],
      3: ['Debug a program', 'Name the faulty step, predict a fix and test your change.'],
    },
    loops: {
      title: 'Use Repeat',
      skills: ['repeat', 'efficiency'],
      2: ['Repeat and shorten', 'Find a move that happens several times. Can one Repeat do the same job?'],
      3: [
        'Repeat efficiently',
        'Compare your block count with the starter. Explain how the shorter code keeps the same route.',
      ],
    },
    flags: {
      title: 'Two lookout flags',
      skills: ['parts'],
      2: ['Plan in parts', 'Plan one part at a time. Go to a flag, then the other flag, then the chest.'],
      3: [
        'Break down a route',
        'Choose which flag to visit first. Where does each part of your plan begin and end?',
      ],
    },
  };
  const paths = {
    2: ['steps', 'reef', 'repair', 'loops', 'flags'],
    3: ['steps', 'reef', 'flags', 'repair', 'loops'],
  };
  function practice(grade) {
    const year = Number(grade) === 3 ? 3 : 2;
    return paths[year].map((id) => {
      const topic = topics[id];
      const [label, prompt] = topic[year];
      return { id, title: topic.title, skills: topic.skills, label, prompt, start: year === 3 ? 1 : 0 };
    });
  }
  return { skills, practice };
})();
if (typeof module === 'object') module.exports = CodeQuestStrands;
