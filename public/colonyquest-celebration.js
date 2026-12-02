/* Shared presentation only: scoring remains owned by each game mode. */
(function () {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const seen = new Set();
  function ant(name, index, queen = false) {
    return `<figure class="cq-champion" style="--delay:${index % 7 * .13}s"><figcaption>${esc(name)}</figcaption><span class="cq-dance-floor"><span class="cq-dance-shadow" aria-hidden="true"></span><span class="cq-dance-travel"><img src="/assets/colonyquest/${queen ? 'queen' : index % 2 ? 'guardian' : 'pip-worker'}.webp" alt="Dancing ant"></span></span></figure>`;
  }
  // Shared awards timing. Each page owns its scoring; this only reveals ranked cards.
  function revealPodium({stage, cards, heading, finale, extras = [], onReveal = () => {}}) {
    let cancelled = false;
    const timers = [];
    const later = (fn, delay) => timers.push(setTimeout(() => {
      if (!cancelled && stage.isConnected) fn();
    }, delay));
    const ranks = [...new Set(cards.map(card => Number(card.dataset.rank)))].sort((a,b) => b-a);
    stage.classList.add('awards-stage');
    stage.dataset.awards = 'revealing';
    stage.classList.remove('award-gold-revealed');
    delete stage.dataset.awardRank;
    heading.setAttribute('aria-live', 'polite');
    heading.textContent = ranks.length ? 'The champions are…' : finale;
    cards.forEach(card => { card.classList.add('award-pending'); card.setAttribute('aria-hidden','true'); });
    extras.forEach(el => { el.hidden = true; });
    const cancel = () => { cancelled = true; timers.forEach(clearTimeout); };
    const finish = () => {
      cancel();
      cards.forEach(card => { card.classList.remove('award-pending'); card.removeAttribute('aria-hidden'); });
      extras.forEach(el => { el.hidden = false; });
      heading.textContent = finale;
      stage.dataset.awards = 'complete';
      stage.classList.add('award-gold-revealed');
      const skipFocused = document.activeElement === skip;
      skip.hidden = true;
      if (skipFocused) (stage.querySelector('.cq-results') || stage.querySelector('summary'))?.focus({preventScroll:true});
    };
    const skip = document.createElement('button');
    skip.type = 'button'; skip.className = 'award-skip'; skip.textContent = 'Show all winners';
    skip.onclick = finish;
    heading.after(skip);
    let time = 1200;
    ranks.forEach(rank => {
      const label = rank === 1 ? '1st place' : rank === 2 ? '2nd place' : '3rd place';
      later(() => { heading.textContent = rank === 1 ? 'And our champion is…' : 'In '+label+'…'; stage.dataset.awardRank = String(rank); }, time);
      time += rank === 1 ? 2800 : 1400;
      later(() => {
        const group = cards.filter(card => Number(card.dataset.rank) === rank);
        group.forEach(card => { card.classList.remove('award-pending'); card.classList.add('award-arriving'); card.removeAttribute('aria-hidden'); });
        heading.textContent = (rank === 1 ? '🏆 ' : rank === 2 ? '🥈 ' : '🥉 ')+label+' · '+group.map(card => card.dataset.name).join(' & ');
        if (rank === 1) stage.classList.add('award-gold-revealed');
        onReveal(rank);
      }, time);
      time += rank === 1 ? 4000 : 2600;
    });
    if (ranks.length) later(finish, time); else finish();
    return {finish, cancel: () => { cancel(); skip.remove(); }};
  }
  window.ColonyCelebration = {
    revealPodium,
    show(key, entries, replay = false) {
      if (seen.has(key) && !replay) return;
      seen.add(key);
      document.getElementById('cqCelebration')?.dismiss?.();
      const winners = entries.filter(e => e.rank === 1);
      const top = entries.filter(e => e.rank <= 3);
      const stage = document.createElement('section');
      stage.id = 'cqCelebration';
      stage.className = 'cq-celebration';
      stage.dataset.teamAwards = String(winners.some(e => e.members?.length));
      stage.setAttribute('role', 'dialog');
      stage.setAttribute('aria-modal', 'true');
      stage.setAttribute('aria-label', 'ColonyQuest champions');
      const previous = document.activeElement;
      stage.innerHTML = `<div class="cq-sparks" aria-hidden="true">${Array.from({length:32},(_,i)=>`<i style="--x:${i*3.17}%;--delay:${i%9*.24}s;--hue:${i*47}"></i>`).join('')}</div><div class="cq-celebration-content"><p class="cq-kicker">THE ANCIENT ACORN AWARDS</p><h1>${winners.length ? winners.length > 1 ? 'Shared champions!' : `${esc(winners[0].name)} wins!` : 'Thank you, meadow explorers!'}</h1><p>Strong colonies. Brilliant teamwork. A meadow worth celebrating.</p><div class="cq-winners">${winners.flatMap(e => e.members?.length ? e.members.map(m=>m.name) : [e.name]).map((name,i)=>ant(name,i)).join('')}</div><div class="cq-podium">${top.map(e=>`<article class="cq-place cq-rank-${e.rank}" data-rank="${e.rank}" data-name="${esc(e.name)}">${ant(e.name,e.rank,true)}<div class="cq-plinth"><b>${e.rank === 1 ? '🏆' : e.rank === 2 ? '🥈' : '🥉'} ${e.rank}</b><strong>${esc(e.name)}</strong><span>${esc(e.score)} ${esc(e.scoreLabel||'colony points')}</span></div></article>`).join('')}</div><button type="button" class="cq-results">View results</button></div>`;
      document.body.append(stage);
      const button = stage.querySelector('.cq-results');
      const motionButton = document.createElement('button');
      motionButton.type = 'button';
      motionButton.className = 'cq-motion-toggle';
      const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
      const gentle = motionPreference.matches;
      let chosenMotion = false;
      stage.dataset.motion = gentle ? 'gentle' : 'full';
      const updateMotionLabel = () => { motionButton.textContent = stage.dataset.motion === 'gentle' ? 'Full dance' : 'Gentle dance'; };
      motionButton.onclick = () => { chosenMotion = true; stage.dataset.motion = stage.dataset.motion === 'gentle' ? 'full' : 'gentle'; updateMotionLabel(); };
      const onMotionChange = () => { if (!chosenMotion) { stage.dataset.motion = motionPreference.matches ? 'gentle' : 'full'; updateMotionLabel(); } };
      motionPreference.addEventListener('change', onMotionChange);
      updateMotionLabel();
      button.before(motionButton);
      const reveal = revealPodium({stage, cards:[...stage.querySelectorAll('.cq-place')], heading:stage.querySelector('h1'), finale:winners.length ? winners.length > 1 ? 'Shared champions!' : winners[0].name+' wins!' : 'Thank you, meadow explorers!', extras:[stage.querySelector('.cq-winners')]});
      const close = () => { reveal.cancel(); motionPreference.removeEventListener('change', onMotionChange); stage.remove(); previous?.focus(); };
      stage.dismiss = close;
      button.onclick = close;
      stage.onkeydown = event => { if (event.key === 'Escape') close(); if(event.key === 'Tab') { const controls=[...stage.querySelectorAll('button')].filter(b=>!b.hidden); const i=controls.indexOf(document.activeElement); event.preventDefault(); controls[(i+(event.shiftKey?-1:1)+controls.length)%controls.length].focus(); } };
      button.focus({preventScroll:true});
    },
    multiplayer(s) {if(s.duel){let rank=0,last='';const entries=s.duel.leaderboard.map((p,i)=>{const key=p.wins+':'+p.points;if(key!==last)rank=i+1;last=key;return {name:p.name,score:p.points,scoreLabel:'duel points · '+p.wins+' wins',rank};});return this.show('duels:'+s.id,entries);}
      let rank = 0, last;
      const entries = [...s.players].sort((a,b)=>b.strength-a.strength).map((p,i)=>{
        if(p.strength !== last) rank = i+1;
        last = p.strength;
        return {name:p.name,score:p.strength,rank};
      });
      this.show('live:'+s.id, entries);
    }
  };
})();
