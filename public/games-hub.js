/* Teacher game selection. Content remains in the existing stores and launchers. */
window.GamesHub = (() => {
  const catalog = [
    {id:'tomato',name:'Tomato Tag',icon:'🍅',text:'Fly, dodge and tag friends in space. Collect crates and solve questions for a triple tomato boost.',modes:[['Live arena · learner devices','/tomato/?game=']]},
    {id:'codequest',name:'CodeQuest',icon:'🏴‍☠️',text:'Code your pirate’s route. Two learners, one treasure challenge, a shared reveal.',modes:[['Treasure duels · learner devices','/codequest.html?game=']]},
    {id:'moonquest',name:'MoonQuest',icon:'🌙',text:'Rabbit teams, diagram duels and a moonlit festival.',modes:[['Learner devices','/moonquest?game=']]},
    {id:'blockquest',name:'BlockQuest',icon:'▦',text:'Answer, choose a block and build. Clear rows together.',modes:[['Live duels · learner devices','/blockquest-live.html?game='],['Smartboard · two teams','/blockquest.html?game='],['Single-player mission','/blockquest.html?mode=solo&game=']]},
    {id:'fishquest',name:'FishQuest',icon:'🐠',text:'Feed your fish and grow an ocean of classroom heroes.',modes:[['Live multiplayer · learner devices','/fishquest/'],['Smartboard','/fishquest-board.html?game='],['Independent practice','/fishquest-play/']]},
    {id:'colonyquest',name:'ColonyQuest',icon:'🐜',text:'Build a colony, gather supplies and survive together.',modes:[['Smartboard','/colonyquest/'],['Learner devices · colony rivals','/colonyquest-live/']]},
    {id:'arcade',name:'Arcade games',icon:'🎮',text:'Car Dodge, Space Blaster, Answer Runner and Target Shot.',modes:[['Independent practice · learner chooses a game','/play/']]},
  ];
  let games=[], classes=()=>[], dialog;
  const managed=new Set();
  const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;if(['button','summary','small'].includes(tag))el.setAttribute('data-ui-i18n','');return el;};
  function link(text,url){const a=node('a',text,'btn ghost');a.href=url;a.setAttribute('data-ui-i18n','');return a;}
  function open(game){
    if(!dialog){dialog=node('dialog',null,'games-picker');document.body.append(dialog);dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});}
    dialog.replaceChildren();
    const header=node('div',null,'games-picker-head'), heading=node('h2','Choose a game');heading.id='games-picker-title';dialog.setAttribute('aria-labelledby',heading.id);
    const close=node('button','Close','btn ghost');close.type='button';close.onclick=()=>dialog.close();header.append(heading,close);dialog.append(header);
    dialog.append(node('p',game?game.lessonTitle:'Choose a game, then select your saved content.','hint'));
    const grid=node('div',null,'games-catalog');
    for(const item of catalog){
      const card=node('section',null,'games-option');card.append(node('div',item.icon,'games-icon'),node('h3',item.name),node('p',item.text));
      const compatible=g=>(g.mode==='moonquest')===(item.id==='moonquest');
      const available=games.filter(compatible);
      if(game&&!compatible(game)){
        card.append(node('p',item.id==='moonquest'?'Needs a diagram mission. Your multiple-choice questions stay saved.':'This content uses clickable diagrams. Choose a question set for this game.','hint'));
        if(item.id==='moonquest')card.append(link('Create diagram content','/moonquest'));
        else {const change=node('button','Choose other content','btn ghost');change.onclick=()=>open();card.append(change);}
      }else if(!game&&!available.length){
        card.append(node('p','No compatible content saved yet.','hint'));
        if(item.id==='moonquest')card.append(link('Create diagram content','/moonquest'));
        else {const create=node('button','Create question set','btn ghost');create.onclick=()=>{dialog.close();document.getElementById('fromPptxDetails').open=true;document.getElementById('fromPptxDetails').scrollIntoView({behavior:'smooth'});};card.append(create);}
      }else{
        const select=node('select');select.setAttribute('aria-label',item.name+' content');
        for(const g of game?[game]:available){const option=node('option',g.lessonTitle);option.value=g.id;select.append(option);}
        if(!game)card.append(select);
        const formats=node('details',null,'games-formats');formats.append(node('summary','Choose play format'));
        const actions=node('div',null,'games-mode-actions');formats.append(actions);
        const render=()=>{
          actions.replaceChildren();const selected=(game?[game]:available).find(g=>g.id===select.value);if(!selected)return;
          const names=classes(selected);actions.append(node('p',names.length?'Classes: '+names.join(', '):'Choose your class and check learners before starting.','hint'));
          if(item.id!=='moonquest'){
            const review=node('button','Review assigned classes','btn ghost');
            review.onclick=()=>{
              dialog.close();window.revealGameContent?.(selected.id);
              const button=[...document.querySelectorAll('.gc-class-btn')].find(el=>el.dataset.id===selected.id);
              if(button){const details=button.closest('details');if(details)details.open=true;button.click();button.scrollIntoView({behavior:'smooth',block:'center'});}
            };actions.append(review);
          }
          for(const [label,path] of item.modes)actions.append(link(label+' →',path+encodeURIComponent(selected.id)));
          const preview=item.id==='moonquest'?'/moonquest?game='+encodeURIComponent(selected.id)+'&action=test':item.id==='colonyquest'?'/colonyquest/'+encodeURIComponent(selected.id)+'?test=1':item.id==='fishquest'?'/fishquest-play/'+encodeURIComponent(selected.id)+'?test=1':'/play/'+encodeURIComponent(selected.id)+'?test=1';
          if(item.id==='tomato'){const test=link('Try solo with practice pilots','/tomato/?demo=1');test.target='_blank';test.rel='noopener';const watch=link('Preview teacher screen','/tomato/?demo=1&watch=1');watch.target='_blank';watch.rel='noopener';actions.append(test,watch);}else if(item.id==='codequest'){const test=link('Test treasure duels · sample pirate','/codequest.html?game='+encodeURIComponent(selected.id)+'&test=1');test.target='_blank';test.rel='noopener';actions.append(test);}else if(item.id==='blockquest'){for(const [label,mode] of [['Test smartboard · two teams',''],['Test single-player','&mode=solo']]){const test=link(label,'/blockquest.html?game='+encodeURIComponent(selected.id)+'&test=1'+mode);test.target='_blank';test.rel='noopener';actions.append(test);}const duelTest=link('Test live duels · sample class','/blockquest-live.html?game='+encodeURIComponent(selected.id)+'&test=1');duelTest.target='_blank';duelTest.rel='noopener';actions.append(duelTest);}else{const test=link('Try without saving scores',preview);test.target='_blank';test.rel='noopener';actions.append(test);}
          actions.append(node('small',item.id==='moonquest'?'Choose duel, cooperative or battle royale in class setup.':'Live formats open teacher setup. Independent practice opens the learner activity.'));
        };select.onchange=render;render();card.append(formats);
      }
      grid.append(card);
    }
    dialog.append(grid);if(!dialog.open)dialog.showModal();
  }
  function decorate(wrap,visible,all,classNames,onDelete){
    games=all;classes=classNames;
    for(const [index,card] of [...wrap.querySelectorAll('.game-card')].entries()){
      const game=visible[index];if(!game)continue;
      const body=card.querySelector('.gc-body'),actions=body.querySelector('.gc-actions');
      const choose=node('button','Choose a game','btn accent');choose.onclick=()=>open(game);
      const primary=node('div',null,'gc-actions');primary.append(choose);
      const more=node('details',null,'games-more game-settings-more');more.open=true;more.append(node('summary','More options'));
      let sharing=body.querySelector('.games-share');
      if(!sharing){
        sharing=node('details',null,'games-share');sharing.append(node('summary','Learner links'));
        for(const button of [...actions.querySelectorAll('.gcopy')]){
          const match=button.textContent.match(/^Copy (.+) learner link$/);
          if(match&&window.LessonScopeI18n)LessonScopeI18n.bind(button,'Copy {name} learner link',{name:match[1]});
          sharing.append(button);
        }
        if(sharing.children.length===1)sharing.append(node('p','Set up a class session first. Its learner link will appear here.','hint'));
        body.append(sharing);
      }
      const share=node('button','Share with learners','btn ghost');
      share.setAttribute('aria-expanded',String(sharing.open));
      share.onclick=()=>{sharing.open=!sharing.open;if(sharing.open)sharing.scrollIntoView({behavior:'smooth',block:'nearest'});};
      sharing.addEventListener('toggle',()=>share.setAttribute('aria-expanded',String(sharing.open)));
      primary.append(share);

      if(game.mode==='moonquest'){
        const results=node('details',null,'games-more game-session-results');results.append(node('summary','Results'));
        for(const a of [...actions.querySelectorAll('a')]){
          if(a.href.includes('?report='))results.append(a);
          else if(a.textContent.startsWith('Resume'))primary.append(a);
          else if(a.textContent==='Edit questions')more.append(a);
        }
        if(results.children.length===1)results.append(node('p','Results appear here after a class plays.','hint'));
        primary.append(results);
      }else{
        const result=actions.querySelector('.gc-results-btn');if(result)primary.append(result);
        for(const el of [...actions.children]){
          if(el.matches('.gc-class-btn,.gc-question-btn,.gc-extend-btn')||el.getAttribute('href')?.startsWith('/game-participants'))more.append(el);
        }
      }
      const remove=node('button','Delete game','btn ghost game-delete');
      remove.type='button';
      remove.onclick=()=>onDelete(game,remove);
      more.append(remove);
      actions.remove();body.prepend(primary);primary.append(more);
      const heading=card.querySelector('.gc-head'),management=node('div',null,'game-management');management.id='game-management-'+game.id;management.hidden=!managed.has(game.id);
      const row=node('div',null,'game-library-row'),content=node('div',null,'library-lesson'),symbol=node('span',null,'library-unit');
      symbol.setAttribute('aria-hidden','true');symbol.textContent=game.mode==='moonquest'?'◇':'▤';
      const info=node('div');info.append(node('h3',game.lessonTitle));info.append(node('p',[game.subject,game.grade,game.questionCount+' questions'].filter(Boolean).join(' · ')));content.append(symbol,info);row.append(content);
      row.append(node('span',classes(game).join(', ')||'No class assigned','game-library-class'));
      const plays=['colonyquest','moonquest'].includes(game.mode)?'—':String(game.plays??0);
      row.append(node('span',plays,'game-library-plays'));
      const access=game.mode==='colonyquest'?'Whole class':game.mode==='moonquest'?'Diagram content':!game.cutoffAt||new Date(game.cutoffAt)>new Date()?'Open for learners':'Closed';
      const status=node('div',null,'library-state'+(access==='Open for learners'?' shared':'')),dot=node('i');dot.setAttribute('aria-hidden','true');status.append(dot,document.createTextNode(access));row.append(status);
      choose.className='library-open';
      const buttons=node('div',null,'library-actions'),toggle=node('button','⋯','game-manage-toggle');toggle.type='button';toggle.setAttribute('aria-label','Details and actions for '+game.lessonTitle);toggle.setAttribute('aria-expanded',String(!management.hidden));toggle.setAttribute('aria-controls',management.id);
      toggle.onclick=()=>{management.hidden=!management.hidden;toggle.setAttribute('aria-expanded',String(!management.hidden));if(management.hidden)managed.delete(game.id);else managed.add(game.id);};buttons.append(choose,toggle);row.append(buttons);
      management.append(heading,body);card.replaceChildren(row,management);card.dataset.gameContent=game.id;

    }
  }
  return {open,decorate};
})();
