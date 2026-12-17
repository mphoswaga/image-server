'use strict';
// Only the teacher report uses this renderer. It also accepts archived reports
// from before coding strands were recorded. Replay delegates to the game.
function bindCodeQuestReport({ $, endpoint, blockText, makeIsland, frame }) {
  let reportKey = '',
    shownReport = null;
  function codingEvidence(learner, detail) {
    if (!learner.strands?.length) return;
    const heading = document.createElement('h3');
    heading.textContent = 'Coding skills';
    const list = document.createElement('ul');
    const missing = [];
    for (const skill of learner.strands) {
      if (!skill.rounds.length) {
        missing.push(skill.name);
        continue;
      }
      const item = document.createElement('li');
      const name = document.createElement('strong');
      name.textContent = skill.name;
      item.append(
        name,
        ' · ' +
          skill.observation +
          ' (' +
          (skill.rounds.length === 1 ? 'round ' : 'rounds ') +
          skill.rounds.join(', ') +
          ')',
      );
      list.append(item);
    }
    detail.append(heading);
    if (list.children.length) detail.append(list);
    if (missing.length) {
      const note = document.createElement('p');
      note.textContent =
        'No evidence recorded yet for ' + missing.join(', ') + '. Some rounds do not test these skills.';
      detail.append(note);
    }
  }
  function renderReport(r) {
    if (!r) return;
    shownReport = r;
    const key = JSON.stringify(r.learners);
    if (reportKey === key) return;
    reportKey = key;
    $('reportSummary').textContent =
      (r.className ? r.className + ' · ' : '') +
      (r.preview ? 'Sample competition · ' : '') +
      r.learners.length +
      ' learners · ' +
      r.recordedRounds +
      ' round' +
      (r.recordedRounds === 1 ? '' : 's') +
      ' recorded. Unfinished voyages are labelled below. Open a learner for evidence and submitted code.';
    $('reportFocus').replaceChildren();
    const focus = new Map();
    for (const p of r.learners)
      for (const need of p.needs) {
        if (!focus.has(need)) focus.set(need, []);
        focus.get(need).push(p.name);
      }
    if (focus.size) {
      const heading = document.createElement('h3');
      heading.textContent = 'Class practice priorities';
      $('reportFocus').append(heading);
      for (const [need, names] of focus) {
        const d = document.createElement('details'),
          h = document.createElement('summary'),
          list = document.createElement('p');
        h.textContent = names.length + ' learner' + (names.length === 1 ? '' : 's') + ' · ' + need;
        list.textContent = names.join(' · ');
        d.append(h, list);
        $('reportFocus').append(d);
      }
    }
    $('reportLearners').replaceChildren();
    for (const p of r.learners) {
      const detail = document.createElement('details');
      detail.className = 'reportLearner';
      const summary = document.createElement('summary');
      summary.textContent =
        p.name +
        ' · ' +
        p.solved +
        '/' +
        p.completed +
        ' completed missions solved · ' +
        p.tests +
        ' test' +
        (p.tests === 1 ? '' : 's');
      detail.append(summary);
      const text = document.createElement('p');
      text.textContent = p.voyages.length
        ? 'Strengths · ' +
          (p.strengths.join(' ') || 'More completed evidence needed.') +
          ' Next steps · ' +
          (p.needs.join(' ') || 'Try another route and explain what changed.')
        : 'No recorded round evidence yet.';
      detail.append(text);
      codingEvidence(p, detail);
      if (p.objectives?.length) {
        const objectives = document.createElement('details'),
          title = document.createElement('summary');
        title.textContent = 'Grade 3 curriculum reference';
        objectives.append(title);
        for (const o of p.objectives) {
          const line = document.createElement('p');
          line.textContent =
            o.code +
            ' · ' +
            o.title +
            ' — ' +
            o.status +
            (o.rounds.length ? ' (rounds ' + o.rounds.join(', ') + ')' : '') +
            '. ' +
            o.note;
          if (o.predictions?.length)
            line.textContent +=
              ' Predictions: ' +
              o.predictions
                .map(
                  (v) =>
                    'round ' +
                    v.round +
                    ', row ' +
                    (v.cell[1] + 1) +
                    ', column ' +
                    (v.cell[0] + 1) +
                    ' — ' +
                    (v.correct ? 'correct' : 'review'),
                )
                .join('; ');
          objectives.append(line);
        }
        detail.append(objectives);
      }
      for (const v of p.voyages) {
        const row = document.createElement('section'),
          h = document.createElement('h3');
        h.textContent =
          'Round ' +
          v.round +
          ' · ' +
          v.mission.title +
          ' · ' +
          (v.completed
            ? v.result.success
              ? 'Solved'
              : 'Not solved'
            : 'Unfinished — excluded from completion rate');
        const stats = document.createElement('p');
        stats.textContent =
          v.tests +
          ' test' +
          (v.tests === 1 ? '' : 's') +
          ' · ' +
          v.elapsed +
          's coding time · ' +
          (v.ready ? 'Locked by learner' : 'At round close') +
          ' · ' +
          v.result.reason +
          (v.evidence.debugged ? ' · Successful debugging observed.' : '');
        if (v.predictions?.length && !p.objectives?.length) {
          const choices = v.predictions
            .filter((entry) => entry.verified)
            .map(
              (entry) =>
                'row ' +
                (entry.cell[1] + 1) +
                ', column ' +
                (entry.cell[0] + 1) +
                ' (' +
                (entry.correct ? 'correct' : 'review') +
                ')',
            );
          if (choices.length) stats.append(' Prediction · ' + choices.join(' / '));
        }
        const code = document.createElement('ol');
        v.program.forEach((b) => {
          const li = document.createElement('li');
          li.textContent = blockText(b);
          code.append(li);
        });
        const replay = document.createElement('button');
        replay.textContent = 'Replay submitted code';
        replay.onclick = () => {
          clearInterval(row.replayTimer);
          row.querySelector('.island')?.remove();
          const island = document.createElement('div');
          island.className = 'island reportIsland';
          makeIsland(island, v.mission, 'captain');
          row.append(island);
          let i = 0;
          frame(island, v.result.frames[0], false);
          row.replayTimer = setInterval(() => {
            if (!row.isConnected || $('learningReport').hidden || i >= v.result.frames.length - 1) {
              clearInterval(row.replayTimer);
              return;
            }
            i++;
            frame(island, v.result.frames[i], i === v.result.frames.length - 1 && v.result.success);
          }, 325);
        };
        const attempts = document.createElement('details'),
          title = document.createElement('summary');
        title.textContent =
          'Test history' +
          (v.tests > v.attempts.length ? ' · latest ' + v.attempts.length + ' retained' : '');
        attempts.append(title);
        v.attempts.forEach((a, i) => {
          const line = document.createElement('p');
          line.textContent =
            'Test ' +
            (v.tests - v.attempts.length + i + 1) +
            ' · ' +
            a.elapsed +
            's · ' +
            a.result.reason +
            ' Code: ' +
            a.program.map(blockText).join(' → ');
          attempts.append(line);
        });
        row.append(h, stats, replay, code, attempts);
        detail.append(row);
      }
      $('reportLearners').append(detail);
    }
  }
  async function currentReport() {
    try {
      const url = new URL(endpoint, location.origin);
      url.searchParams.set('report', 'current');
      const response = await fetch(url),
        data = await response.json();
      if (!response.ok) throw Error(data.error);
      reportKey = '';
      $('learningReport').hidden = false;
      renderReport(data.report);
      $('learningReport').scrollIntoView({ block: 'start', behavior: 'smooth' });
    } catch (e) {
      $('status').textContent = e.message;
    }
  }
  $('openReport').onclick = currentReport;
  $('refreshReport').onclick = currentReport;
  $('closeReport').onclick = () => {
    $('learningReport').hidden = true;
  };
  $('reportPrint').onclick = () => window.print();
  let printClosed = [];
  window.addEventListener('beforeprint', () => {
    if ($('learningReport').hidden) return;
    printClosed = [...$('learningReport').querySelectorAll('details:not([open])')];
    printClosed.forEach((d) => (d.open = true));
  });
  window.addEventListener('afterprint', () => {
    printClosed.forEach((d) => (d.open = false));
    printClosed = [];
  });
  $('reportCSV').onclick = () => {
    if (!shownReport) return;
    const safe = (v) => {
      v = String(v ?? '');
      if (/^[\s]*[=+@-]/.test(v)) v = "'" + v;
      return '"' + v.replaceAll('"', '""') + '"';
    };
    const rows = [
      [
        'Student',
        'Completed rounds',
        'Solved',
        'Tests',
        'Successful debugging rounds',
        'Strengths',
        'Next steps',
        'Curriculum evidence',
        'Coding skills by round',
      ],
      ...shownReport.learners.map((p) => [
        p.name,
        p.completed,
        p.solved,
        p.tests,
        p.debugged,
        p.strengths.join(' '),
        p.needs.join(' '),
        (p.objectives || [])
          .map((o) => o.code + ': ' + o.status + '; rounds ' + o.rounds.join('/') + '; ' + o.note)
          .join(' | '),
        (p.strands || [])
          .filter((s) => s.rounds.length)
          .map((s) => s.name + ' · ' + s.rounds.join('/'))
          .join(' | '),
      ]),
    ];
    const blob = new Blob(['\ufeff' + rows.map((row) => row.map(safe).join(',')).join('\r\n')], {
        type: 'text/csv;charset=utf-8',
      }),
      a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'CodeQuest-learning-' + shownReport.session + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  $('reportHistory').onclick = async () => {
    try {
      const url = new URL(endpoint, location.origin);
      url.searchParams.set('report', 'list');
      const response = await fetch(url),
        data = await response.json();
      if (!response.ok) throw Error(data.error);
      $('reportArchive').replaceChildren();
      if (!data.reports.length) $('reportArchive').textContent = 'No saved competitions yet.';
      for (const r of data.reports) {
        const b = document.createElement('button');
        b.textContent =
          new Date(r.createdAt).toLocaleString() +
          ' · ' +
          r.recordedRounds +
          ' round' +
          (r.recordedRounds === 1 ? '' : 's');
        b.onclick = () => {
          reportKey = '';
          renderReport(r);
        };
        $('reportArchive').append(b);
      }
    } catch (e) {
      $('status').textContent = e.message;
    }
  };
}
