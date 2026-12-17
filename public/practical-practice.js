(() => {
  const root = document.getElementById('practiceTasks');
  const mode = new URLSearchParams(location.search).get('activity');
  document.body.dataset.activity = mode === "data" || mode === "codequest" ? mode : "home";
  const panels = [];
  const element = (tag, text) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
  };
  function card(title, instructions) {
    const section = element('section');
    section.className = 'practice-card';
    const description = element('p', instructions);
    description.className = 'instructions';
    section.append(element('h2', title), description);
    root.append(section);
    panels.push(section);
    return section;
  }
  if (mode === 'codequest') {
    const params = new URLSearchParams(location.search);
    const requestedGrade = Number(params.get('grade'));
    if ([1,4,5].includes(requestedGrade)) { location.replace('/codequest-academy.html?grade='+requestedGrade); return; }
    const grade = requestedGrade === 3 ? 3 : 2;
    const academy = element('a','← CodeQuest Academy'); academy.href='/codequest-academy.html?grade='+grade;
    document.getElementById('intro').before(academy);
    document.title = 'Grade ' + grade + ' CodeQuest practice · LessonScope';
    document.getElementById('title').textContent = 'Grade ' + grade + ' · CodeQuest practice';
    document.getElementById('intro').textContent = grade === 3
      ? 'Predict, plan and improve your code. Start at Moderate or choose another level. Practice is unmarked.'
      : 'Start with simple steps, then fix bugs and try Repeat. Choose any level and test as often as you like. Practice is unmarked.';
    const names = ['Easy','Moderate','Challenge'];
    for (const topic of CodeQuestStrands.practice(grade)) {
      const { title, label: skill, prompt, start } = topic;
      const levels = codePracticeIslands[topic.id];
      const panel = card(title, '');
      panel.dataset.skill = skill;
      panel.dataset.topic = topic.id;
      const goal = element('p', prompt);
      goal.className = 'coding-goal';
      panel.querySelector('.instructions').before(goal);
      const completed = new Set();
      const progressKey = index => `cq-academy:island:${grade}:${topic.id}:${index}`;
      try { for(let i=0;i<levels.length;i++) if(localStorage.getItem(progressKey(i))==='1') completed.add(i); } catch {}
      const label = element('strong');
      const rules = element('div'); rules.className = 'voyage-rules';
      const board = element('div');
      const drafts=new Map();
      const progress=element('div');progress.className='island-progress';
      function updateProgress(){
        progress.replaceChildren(...levels.map((task,i)=>{
          const step=element('button',(completed.has(i)?'✓ ':'')+task.name);
          step.type='button';step.setAttribute('aria-pressed',String(i===Number(difficulty.value)));
          step.onclick=()=>{if(i!==Number(difficulty.value))show(i);};
          return step;
        }));
      }
      const result = element('p'); result.className = 'feedback'; result.setAttribute('role','status');
      const next = element('button'); next.className = 'check';
      const difficulty = element('select');
      difficulty.setAttribute('aria-label', 'Choose a level for ' + title);
      levels.forEach((task, index) => difficulty.add(new Option(names[index] + ' · ' + task.name, index)));
      difficulty.onchange = () => show(Number(difficulty.value));
      panel.prepend(label, difficulty);
      panel.append(progress,rules,board,result,next);
      function show(index) {
        difficulty.value = String(index);
        const task = levels[index];updateProgress();
        label.textContent = names[index] + ' · ' + task.name;
        panel.querySelector('.instructions').textContent = task.instructions;
        rules.replaceChildren(element('strong',task.repeat));
        const budget = element('strong');
        if (task.limit) {
          rules.append(element('strong',task.limit+' blocks maximum'),budget,element('small',task.repeat==='No Repeat' ? 'Count every Move, turn and Collect.' : 'Count turns and Collect. Repeat ×4 Move counts as two blocks.'));
        }
        board.replaceChildren();
        function reset(program) {
          next.hidden = true; result.textContent = '';
          if (task.limit) {
            const count = CodeQuest.blockCount(program);
            budget.textContent = count + ' used' + (count > task.limit ? ' · over limit' : '');
          }
        }
        reset(drafts.get(index)??task.starter);
        AssessmentCodeQuest.mount(board,{...task,homePractice:true,targetBlocks:task.limit},drafts.get(index)??null,program=>{drafts.set(index,program);reset(program);},program=>{
          const outcome = checkPracticeVoyage(task,program);
          if (outcome.complete) {
            completed.add(index);updateProgress();
            try { localStorage.setItem(progressKey(index),'1'); } catch {}
          }
          result.textContent = outcome.message + (outcome.complete && completed.size === levels.length ? ' All three levels complete.' : '');
          next.hidden = !outcome.complete;
          const pending=[index+1,index+2,index+3].map(i=>i%levels.length).find(i=>!completed.has(i));
          next.textContent=pending===undefined?'Back to learning path →':'Continue to '+names[pending];
          next.onclick=()=>{if(pending===undefined){location.href=academy.href;return;}show(pending);board.scrollIntoView({block:'start'});};
        });
      }
      const resume=[start,(start+1)%3,(start+2)%3].find(i=>!completed.has(i));
      show(resume??start);
    }
  } else if (mode === 'data') {
    document.title = 'Grade 3 data practice · LessonScope';
    document.getElementById('title').textContent = 'Grade 3 · Data practice';
    document.getElementById('intro').textContent = 'Practise organising, checking and using data. You can check your answers and try again. Your practice is not marked.';
    function exercise(title,instructions,activity,keys) {
      const panel = card(title,instructions);
      const levels = [{instructions,activity,keys}, ...dataPracticeLevels(title)];
      const levelNames = ['Easy','Moderate','Complicated'];
      const levelLabel = element('strong');
      panel.prepend(levelLabel);
      const area = element('div');
      const button = element('button','Check my work');
      button.className = 'check';
      const next = element('button');
      const result = element('p'); result.className = 'feedback'; result.setAttribute('role','status');
      panel.append(area,button,result,next);
      function show(index) {
        const level = levels[index];
        levelLabel.textContent = levelNames[index] + ' · ' + (index+1) + ' of 3';
        panel.querySelector('.instructions').textContent = level.instructions;
        const task = structuredClone(level.activity);
        for (const field of task.inputs) {
          if (!field.options) continue;
          for (let i=field.options.length-1;i>0;i--) {
            const j=Math.floor(Math.random()*(i+1));
            [field.options[i],field.options[j]]=[field.options[j],field.options[i]];
          }
        }
        let responses = task.inputs.map(field=>field.initial ?? '');
        area.className = ''; area.replaceChildren();
        next.hidden = true; result.textContent = '';
        AssessmentDataTable.mount(area,{source:[],recordSourceTitle:task.presentation==='records' ? (task.source.length===1?'Pupil registration card':'Pupil registration cards') : undefined,namedBadges:task.presentation==='records',...task},null,values=>{
          responses = values; next.hidden = true; result.textContent = '';
        });
        area.querySelectorAll('.project-data-scroll table').forEach(table => framePracticeSheet(table));
        const normal = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
        button.onclick = () => {
          const missed = task.inputs.filter((field,i) => {
            const clean = value => field.entry === 'text' && /phone/i.test(field.label) ? normal(value).replace(/\s/g,'') : normal(value);
            return !level.keys[i].some(key => clean(key) === clean(responses[i]));
          });
          result.textContent = missed.length ? 'Check again: ' + missed.map(f=>f.label).join(', ') + '.' :
            index===2 ? 'Well done! You completed all three levels.' : 'Well done! All answers match.';
          if (title === 'Choose data types' && index === 0 &&
              responses[4] && responses[5]) {
            result.textContent += ' Cellphone and house numbers use Text here because they identify a phone or house. We do not use them to calculate a quantity. Text also keeps the first zero in a phone number.';
          }
          next.hidden = missed.length>0 || index===2;
        };
        next.textContent = 'Continue to ' + (levelNames[index+1] || '');
        next.onclick = () => {show(index+1); panel.scrollIntoView({block:'start'});button.blur();};
      }
      show(0);
    }
    const input = (label,row,column) => ({label,row,column,entry:'text'});
    const choice = (label,options) => ({label,options});
    exercise('Make a record','Copy the pupil’s details from this pretend registration card into the class register. Keep the first zero in the family phone number.',{
      presentation:'records',source:['Võ Khánh Linh · Age on 1 September 2026: 8 · Born 3 June 2018 · Family phone 090 000 0018'],
      table:[['Name','Age','Date of birth','Family phone'],['','','','']],
      inputs:[input('Name',1,0),input('Age',1,1),input('Date of birth',1,2),input('Family phone',1,3)]
    },[['Võ Khánh Linh'],['8'],['3 June 2018','03/06/2018','3/6/2018','2018-06-03'],['090 000 0018','0900000018']]);
    exercise('Choose data types','Pick the best data type for each field.',{
      presentation:'types',table:[['Field','Example'],['Name','Khánh Linh'],['Age','8'],['Birthday','3 June'],['Has a library card?','Yes'],['Family cellphone number','0900000018'],['House number','24']],
      inputs:['Name','Age','Birthday','Has a library card?','Family cellphone number','House number'].map(label => choice(label,['Text','Number','Date','Yes / No']))
    },[['Text'],['Number'],['Date'],['Yes / No'],['Text'],['Text']]);
    exercise('Correct a record','Compare the register with the pupil’s registration card. Choose the correct details.',{
      presentation:'records',source:['Lê Minh Đức · Age 9 · Family phone 090 000 0013'],
      table:[['Name','Age','Family phone'],['Lê Minh Đức','','']],
      inputs:[{...choice('Age',['8','9','10']),row:1,column:1,initial:'8'},{...choice('Family phone',['090 000 0103','090 000 0013','090 000 0031']),row:1,column:2,initial:'090 000 0031'}]
    },[['9'],['090 000 0013']]);
    exercise('Explore file sizes','Look at the examples and use the sizes shown in the task.',{
      presentation:'files',table:[['File','Size'],['Library hours.txt','6 KB'],['Reading map.png','7 MB'],['Book tour.mp4','32 MB']],
      inputs:[choice('Which file is smallest?',['Library hours.txt','Reading map.png','Book tour.mp4']),choice('You have 12 MB of free space. You save the 7 MB map. How much space is left?',['5 MB','19 MB','5 KB'])]
    },[['Library hours.txt'],['5 MB']]);
    const units = ['Byte (B)','Kilobyte (KB)','Megabyte (MB)','Gigabyte (GB)','Terabyte (TB)'];
    exercise('File-size ladder','Drag the boxes or use the arrows. Put the smallest unit at the top.',{
      presentation:'order',table:[['Unit'],...[units[4],units[0],units[3],units[1],units[2]].map(unit=>[unit])],
      inputs:units.map((_,index)=>({label:'Position '+(index+1)}))
    },units.map(unit=>[unit]));
    exercise('Turn data into information','Read the class votes to find the most popular library activity.',{
      presentation:'survey',table:[['Activity','Votes'],['Reading','7'],['Drawing','4'],['Puzzles','5']],
      inputs:[choice('Which activity received the most votes?',['Reading','Drawing','Puzzles']),choice('How many more votes did Reading get than Drawing?',['3','7','11']),choice('Which sentence is information you can use?',['Reading was the most popular activity.','Drawing received the most votes.','Puzzles and Reading tied.'])]
    },[['Reading'],['3'],['Reading was the most popular activity.']]);
    mountDatabasePractice(card('Paper records and digital records', ''));
    mountRowColumnPractice(card('Rows, columns and cells', ''));
  } else {
    const links = element('div'); links.className = 'grade-links';
    const academy = element('a','CodeQuest Academy · Grades 1–5'); academy.href='/codequest-academy.html'; links.append(academy);
    for (const [label,activity] of [['Grade 2 · CodeQuest','codequest'],['Grade 3 · CodeQuest','codequest&grade=3'],['Grade 3 · Data practice','data']]) {
      const link = element('a',label); link.href = '?activity='+activity; links.append(link);
    }
    root.append(links);
    document.querySelector('.practice-brand a:last-child').hidden = true;
    return;
  }
  const topics = element('aside');
  topics.className = 'practice-topics';
  topics.setAttribute('aria-label', 'Practice topics');
  const heading = element('h2', mode === 'codequest' ? 'Coding skills' : 'Your topics');
  const select = element('select');
  select.setAttribute('aria-label', 'Choose a practice topic');
  const list = element('div');
  const requestedTopic = new URLSearchParams(location.search).get('topic');
  const initialIndex = mode==='codequest' ? panels.findIndex(panel=>panel.dataset.topic===requestedTopic) : -1;
  const view = {index:Math.max(0,initialIndex)};
  const buttons = panels.map((panel, i) => {
    const title = panel.dataset.skill || panel.querySelector('h2').textContent;
    select.add(new Option((i + 1) + '. ' + title, i));
    const button = element('button');
    button.type = 'button';
    button.append(element('span', String(i + 1)), element('b', title));
    button.onclick = () => goTo(i);
    list.append(button);
    return button;
  });
  topics.append(heading, select, list);
  root.before(topics);
  const goTo = practicalTaskPager(root, panels, view, () => {
    select.value = view.all ? '' : String(view.index);
    for (const [i,button] of buttons.entries()) {
      if (!view.all && i === view.index) button.setAttribute('aria-current','step');
      else button.removeAttribute('aria-current');
    }
  });
  const allOption = new Option('All topics', '');
  allOption.disabled = true;
  select.prepend(allOption);
  select.value = String(view.index);
  select.onchange = () => goTo(Number(select.value));
})();
