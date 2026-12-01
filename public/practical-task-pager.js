window.practicalTaskPager = (root, panels, view = {}, onPageChange, codePages = [], stationNames = [], gate = null, exam = null) => {
  if (panels.length < 2 && !exam) {
    if (stationNames.length) window.StationTutorial?.activate(panels[0]);
    return;
  }
  let index = Math.min(view.index || 0, panels.length - 1);
  const furthest = () => {
    if (!gate) return panels.length - 1;
    const firstUnanswered = panels.findIndex((_, position) => !gate(position));
    return firstUnanswered < 0 ? panels.length - 1 : firstUnanswered;
  };
  index = Math.min(index, furthest());
  const nav = document.createElement('nav');
  nav.className = 'project-task-nav';
  nav.setAttribute('aria-label', 'Activity tasks');
  const previous = document.createElement('button'), next = document.createElement('button'), status = document.createElement('span');
  for (const [button,label] of [[previous,'Previous task'],[next,'Next task']]) {
    button.type = 'button';
    button.textContent = label;
  }
  status.setAttribute('aria-live','polite');
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.onclick = () => { view.all = !view.all; show(); };
  if (codePages.some(Boolean) || stationNames.length) {
    const options = document.createElement('details');
    const label = document.createElement('summary');
    label.textContent = stationNames.length ? 'Station menu' : 'Task options';
    options.append(label);
    if (stationNames.length) {
      view.all = false;
      const select = document.createElement('select');
      select.setAttribute('aria-label', 'Jump to station');
      stationNames.forEach((name, i) => select.add(new Option((i + 1) + '. ' + name, i)));
      select.onchange = () => goTo(Number(select.value));
      options.append(select);
      nav.classList.add('station-navigation');
    } else options.append(previous, toggle);
    nav.append(status, options);
  } else nav.append(previous, status, toggle);
  const footer = document.createElement('div');
  footer.className = 'project-task-next';
  if (stationNames.length) {
    previous.textContent = '← Previous station';
    next.textContent = 'Next station →';
    footer.classList.add('station-turn');
    footer.append(previous);
  }
  footer.append(next);
  const nudge = document.createElement('p');
  if (gate) {
    nudge.className = 'station-progress';
    nudge.setAttribute('role', 'status');
    root.append(nudge);
  }
  let progress;
  if (exam) {
    footer.classList.add('exam-toolbar');
    const save = document.createElement('span');
    save.className = 'exam-save';
    save.textContent = exam.save.textContent;
    progress = document.createElement('span');
    progress.className = 'exam-count';
    footer.prepend(save, progress);
  }
  root.append(footer);
  root.prepend(nav);
  function show(replayTutorial = false) {
    panels.forEach((panel, position) => panel.hidden = !view.all && index !== position);
    for (const panel of panels) {
      if (panel.hidden) panel.querySelectorAll('video').forEach(video => video.pause());
    }
    view.index = index;
    toggle.textContent = view.all ? 'Show one task at a time' : 'Show all tasks';
    previous.hidden = next.hidden = !!view.all;
    status.textContent = view.all ? `All ${panels.length} tasks` : `Task ${index + 1} of ${panels.length}`;
    if (stationNames.length) {
      nav.querySelector('select').value = index;
      status.textContent = 'Station ' + (index + 1) + ' of ' + (exam?.total || panels.length);
      nav.style.setProperty('--station-complete', (100 * (index + 1) / (exam?.total || panels.length)) + '%');
      if (!replayTutorial) window.StationTutorial?.activate(panels[index]);
      previous.hidden = index === 0;
      next.hidden = index === panels.length - 1;
    }
    previous.disabled = index === 0;
    next.disabled = index === panels.length - 1;
    updateGate();
    footer.hidden = !!view.all || (!stationNames.length && index === panels.length - 1) || codePages[index];
    onPageChange?.(!!view.all || index === panels.length - 1);
  }
  function updateGate() {
    if (!gate) return;
    const lastAllowed = furthest();
    next.disabled = index === panels.length - 1 || index >= lastAllowed;
    for (const option of nav.querySelector('select').options) {
      option.disabled = Number(option.value) > lastAllowed;
    }
    if (exam) {
      const complete = gate(index);
      const lastOpen = index === panels.length - 1;
      const waiting = complete && lastOpen && panels.length < exam.total;
      progress.textContent = panels[index].querySelector('.assessment-station .station-progress')?.textContent || '';
      next.hidden = false;
      next.disabled = waiting;
      const ordering = panels[index].querySelector('.unit-order');
      next.textContent = !complete ? (ordering ? 'Go to ordering task' : 'Go to first empty box') : waiting ? 'Waiting for your teacher' :
        lastOpen ? 'Review and submit' : 'Next station →';
      nudge.hidden = true;
      return;
    }
    const message = gate(index) ? '' : 'Answer every question on this station to continue.';
    if (nudge.textContent !== message) nudge.textContent = message;
    nudge.hidden = !message;
  }
  function goTo(position, replayTutorial = false) {
    if (gate && position > furthest()) {
      nav.querySelector('select').value = index;
      return;
    }
    nav.querySelector('details')?.removeAttribute('open');
    index = position;
    view.all = false;
    show(replayTutorial);
    panels[index].tabIndex = -1;
    panels[index].focus({preventScroll:true});
    nav.scrollIntoView({block:'start'});
    if (replayTutorial) window.StationTutorial?.activate(panels[index], true);
  }
  previous.onclick = () => goTo(index - 1);
  next.onclick = () => {
    if (exam && !gate(index)) {
      const fields = panels[index].querySelectorAll('.station-work input[type=text], .station-work select, .station-work fieldset');
      const blank = Array.from(fields).find(field => field.matches('fieldset') ? !field.querySelector(':checked') : !field.value.trim());
      const target = blank?.matches('fieldset') ? blank.querySelector('input') : blank;
      const control = target || panels[index].querySelector('.station-work button:enabled');
      if (control) {
        control.dispatchEvent(new Event('reveal-answer', {bubbles:true}));
        control.focus();
        control.scrollIntoView({block:'center'});
      }
    } else if (exam && index === panels.length - 1) exam.review();
    else goTo(index + 1, !!stationNames.length);
  };
  show();
  goTo.refreshAvailability = updateGate;
  return goTo;
};
