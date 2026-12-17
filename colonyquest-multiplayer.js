'use strict';
const crypto = require('node:crypto');
const core = require('./public/colonyquest-core');
const story = require('./colonyquest-story');
const presentation = require('./public/colony-presentation');
const ACTIVE = ['answer', 'upgrade', 'reveal', 'story'];
const UPGRADE_KEYS = ['workers', 'food', 'supplies', 'expansion', 'defense', 'soldiers', 'queen'];
const LABELS = {
  workers: 'Worker ant',
  food: 'Gather food',
  supplies: 'Collect materials',
  expansion: 'New room',
  defense: 'Stronger walls',
  soldiers: 'Guard ant',
  queen: 'Nursery egg',
};

// The server owns resources, question clocks and outcomes. Animation positions
// never enter this state: thirty clients send two decisions each per round.
class ColonyMatch {
  constructor(
    game,
    { state, preview = false, rosterIds = [], storyEnabled = true, pacing = 'synchronised', duels=false, duelMinutes=3, gameMinutes=15, teamMode='balanced', teamNames=['Sun colony','Moon colony'], now = Date.now() } = {},
  ) {
    this.state = state || {
      version: 1,
      pacing,
      storyVersion: storyEnabled ? 1 : 0,
      storyQueue: [],
      storySeen: [],
      id: crypto.randomUUID(),
      gameId: game.id,
      title: game.lessonTitle,
      questions: structuredClone(game.questions),
      preview,
      rosterIds,
      phase: 'lobby',
      round: 0,
      players: [],
      events: [],
      startedAt: null,
      endedAt: null,
      updatedAt: now,
      world: { dryOccurred: false, rainOccurred: false, birdStage: null },
      questionSeconds: 25,
      upgradeSeconds: 20,
      competitiveStart: true,
      continuePlaying: true,
    };
    if(!state&&duels){if(!Number.isInteger(gameMinutes)||gameMinutes<1||gameMinutes>120||![3,5].includes(duelMinutes)||!['balanced','gender'].includes(teamMode)||!Array.isArray(teamNames)||teamNames.length!==2||teamNames.some(n=>typeof n!=='string'||!n.trim()||n.length>30)||teamNames[0]?.trim()===teamNames[1]?.trim())throw Error('Choose 3 or 5 minutes per duel, 1–120 minutes for the game, and valid team names.');this.state.pacing='individual';this.state.duels={minutes:duelMinutes,gameMinutes,gameRemainingMs:gameMinutes*60000,teamMode,teamNames:teamNames.map(n=>n.trim()),round:0,stage:'lobby',pairs:[],history:[],teams:Object.create(null)};}
    if (state && state.pacing === 'individual' && !state.soloStudentId && state.phase !== 'ended') {
      state.continuePlaying = true;
      for (const player of state.players) {
        if (player.removed) continue;
        const finished = player.phase === 'spectating';
        const practiceQuestion = player.phase === 'answer' && player.round >= state.questions.length;
        if (!finished && !practiceQuestion) continue;
        if (finished) player.round = Math.max(state.questions.length, (player.round || 0) + 1);
        player.phase = 'upgrade';
        player.deadline = now + state.questionSeconds * 1000;
        player.personalRemaining = state.questionSeconds * 1000;
        delete player.finishedAt;
      }
    }
    this.lastTick = now;
  }
  questionForRound(round) {
    const questions = this.state.questions;
    return questions[this.state.continuePlaying && this.state.pacing === "individual" ? round % questions.length : round];
  }
  assessmentAnswers(p) {
    return p.answers.filter(a => a.round < this.state.questions.length);
  }
  startingColony(input, index) {
    const colony = core.createTeam(input, index);
    if (this.state.competitiveStart) {
      colony.sticks = 9; colony.leaves = 6;
      core.applyReward(colony, "expansion");
      core.applyReward(colony, "expansion");
      core.applyReward(colony, "soldiers");
      colony.upgrades = 0;
    }
    return colony;
  }
  player(id) {
    return this.state.players.find((p) => p.id === id);
  }
  active() {
    return this.state.players.filter((p) => !p.removed);
  }
  teams() {
    return this.active().filter(p => this.state.phase === 'ended' || !p.teacherPaused).map((p) => p.colony);
  }
  world() {
    return { ...this.state.world, teams: this.teams(), phase: 'question' };
  }
  event(text, extra = {}, now = Date.now()) {
    this.state.events.push({
      id: crypto.randomUUID(),
      text,
      at: now,
      ...extra,
    });
    this.state.events = this.state.events.slice(-80);
  }
  join(identity, now = Date.now()) {
    const s = this.state;
    let p = s.players.find((p) => p.studentId === identity.studentId);
    if (!p) {
      if (s.phase !== 'lobby')
        throw Error('This round has started. Ask your teacher to open a new game.');
      if (s.players.length >= 80) throw Error('This room is full.');
      const id = crypto.randomUUID();
      p = {
        id,
        studentId: identity.studentId,
        name: identity.name,
        rosterId: identity.rosterId || null,
        npc: !!identity.npc,gender:require('./roster').normalizeGender(identity.gender),
        connected: true,
        removed: false,
        answers: [],
        upgrades: [],
        protectedUntilRound: -1,
        colony: this.startingColony(
          {
            id,
            name: identity.name,
            colorIndex: s.players.length % core.TEAM_COLORS.length,
          },
          s.players.length,
        ),
      };
      s.players.push(p);
    }
    if (p.removed) throw Error('Your teacher has removed you from this game.');
    p.connected = true;
    if (s.pacing === 'individual' && s.phase === 'answer' && !p.teacherPaused && p.personalRemaining !== undefined) {
      p.deadline = now + p.personalRemaining;
      delete p.personalRemaining;
    }
    s.updatedAt = now;
    return p;
  }
  start(now = Date.now()) {
    if (this.state.phase !== 'lobby') throw Error('This game has already started.');
    if (!this.active().some((p) => p.connected && !p.npc))
      throw Error('Wait for at least one learner to join.');
    this.state.startedAt = now;
    if (this.state.storyVersion) {
      this.state.afterStory = 'answer';
      this.beginStory('intro', now);
    } else if (this.state.pacing === 'individual') this.startIndividual(now);
    else this.setPhase('answer', this.state.questionSeconds, now);
  }
  skipStory(now = Date.now()) {
    if(this.state.phase !== 'story' || this.state.story?.key !== 'intro')
      throw Error('Only the opening story can be skipped.');
    this.event('Teacher skipped the opening story', {kind:'intro-skipped'}, now);
    this.advanceStory(now);
  }
  beginStory(key, now) {
    const beat = story.beats[key];
    const results = story.apply(this, key);
    this.state.storySeen.push(key);
    this.state.story = {
      key,
      id: `${this.state.round}:${key}`,
      ...beat,
      duration: beat.seconds * 1000,
      results,
    };
    this.event(beat.title, { kind: 'story', key, results }, now);
    this.setPhase('story', beat.seconds, now);
  }
  advanceStory(now) {
    const s = this.state;
    if (s.story?.key === 'rain') s.world.birdStage = 'rush';
    if (s.story?.key === 'birds') s.world.birdStage = 'done';
    const key = s.storyQueue.shift();
    if (key) return this.beginStory(key, now);
    s.story = null;
    if (s.pacing === 'individual') return this.startIndividual(now);
    if (s.afterStory === 'end') return this.end(now);
    if (s.afterStory === 'next') s.round++;
    this.setPhase('answer', s.questionSeconds, now);
  }
  setPhase(phase, seconds, now) {
    Object.assign(this.state, {
      phase,
      deadline: now + seconds * 1000,
      phaseStartedAt: now,
      updatedAt: now,
    });
    this.lastTick = now;
  }
  pausePlayer(playerId, paused, now = Date.now()) {
    const p = this.player(playerId), s = this.state;
    if (typeof paused !== 'boolean') throw Error('Choose pause or resume.');
    if (s.pacing !== 'individual' || !['answer','paused'].includes(s.phase)) throw Error('Start individual play first.');
    if (!p || p.removed || p.npc || p.phase === 'spectating') throw Error('Choose an active learner.');
    if (!!p.teacherPaused === paused) return;
    if (paused && p.personalRemaining === undefined) p.personalRemaining = Math.max(0, (p.deadline || now) - now);
    p.teacherPaused = paused;
    if (!paused && s.phase !== 'paused' && p.connected) {
      p.deadline = now + (p.personalRemaining || 0);
      delete p.personalRemaining;
    }
    s.updatedAt = now;
  }
  pause(now = Date.now()) {
    if (!ACTIVE.includes(this.state.phase)) throw Error('The game is not running.');
    if (this.state.pacing === 'individual') for (const p of this.active()) {
      if(p.personalRemaining === undefined) p.personalRemaining = Math.max(0, (p.deadline || now) - now);
    }
    Object.assign(this.state, {
      resumePhase: this.state.phase,
      remaining: Math.max(0, this.state.deadline - now),
      phase: 'paused',
      deadline: null,
    });
  }
  resume(now = Date.now()) {
    if (this.state.phase !== 'paused') throw Error('The game is not paused.');
    this.setPhase(this.state.resumePhase, (this.state.remaining || 0) / 1000, now);
    if(this.state.pacing === 'individual' && this.state.phase !== 'story') {
      this.state.deadline = null;
      for(const p of this.active()) if(p.connected && !p.teacherPaused) {p.deadline = now + (p.personalRemaining || 0);delete p.personalRemaining;}
    }
  }
  restore(now = Date.now()) {
    if (ACTIVE.includes(this.state.phase))
      this.pause(Math.min(this.state.updatedAt || now, this.state.deadline ?? now));
    this.state.players.forEach((p) => {
      p.connected = !!p.npc;
    });
    this.lastTick = now;
  }
  end(now = Date.now()) {
    if (this.state.phase === 'ended') return;
    // A manually ended open question still records submitted work; blanks stay blank.
    this.settleAnswers();
    Object.assign(this.state, {
      phase: 'ended',
      deadline: null,
      endedAt: now,
      updatedAt: now,
    });
  }
  settleAnswers() {
    for (const p of this.state.players) {
      p.colony.attempts = p.answers.length;
      p.colony.correct = p.answers.filter((a) => a.correct).length;
    }
  }
  answer(playerId, round, choice, now = Date.now()) {
    const s = this.state,
      p = this.player(playerId);
    if (!p || p.removed) throw Error('Join this room again.');
    if (p.teacherPaused) throw Error('Your teacher has paused your game.');
    const individual = s.pacing === 'individual', currentRound = individual ? p.round : s.round;
    if (!Number.isInteger(round) || round !== currentRound) throw Error('That question has finished.');
    const previous = p.answers.find((a) => a.round === round);
    if (previous) return previous; // retries must never earn a second upgrade
    if (s.phase !== 'answer' || (individual && p.phase !== 'answer') || now >= (individual ? p.deadline : s.deadline))
      throw Error('Answers are closed for this question.');
    if (individual && round >= s.questions.length) throw Error('Your questions are complete. Choose a colony action.');
    const q = this.questionForRound(round);
    if (!Number.isInteger(choice) || choice < 0 || choice >= q.options.length)
      throw Error('Choose one of the answers.');
    const a = { round, choice, correct: choice === q.correctIndex, at: now };
    p.answers.push(a);
    if(individual) this.personalFeedback(p, now);
    s.updatedAt = now;
    return a;
  }
  raidAllowed(p, target) {
    if (!target || target.removed || target.id === p.id)
      return { allowed: false, reason: 'Choose a rival colony.' };
    if (p.teacherPaused || target.teacherPaused) return {allowed:false, reason:'This learner’s game is paused.'};
    if (p.raidHold || target.raidHold) return {allowed:false, reason:'This colony is watching a raid.'};
    const guards = core.rewardAvailability(p.colony, 'raid');
    if (!guards.allowed) return guards;
    if (!target.connected) return { allowed: false, reason: 'This colony is reconnecting.' };
    if (this.state.pacing === 'individual' && target.phase === 'spectating' && !target.npc) return { allowed: false, reason: 'This colony has finished its questions.' };
    if (this.state.pacing === 'individual' ? (this.state.elapsedMs || 0) < (target.protectedUntilMs || 0) : this.state.round <= target.protectedUntilRound)
      return { allowed: false, reason: this.state.pacing === 'individual' ? `This colony is recovering: ${Math.ceil(((target.protectedUntilMs || 0) - (this.state.elapsedMs || 0))/1000)}s left.` : 'This colony is recovering.' };
    const lastRound = (p.lastRaids || {})[target.id];
    if (Number.isInteger(lastRound) && (this.state.pacing === 'individual' ? (this.state.elapsedMs || 0) - lastRound < 60000 : this.state.round - lastRound < 3))
      return {
        allowed: false,
        reason: this.state.pacing === 'individual' ? `Try another rival; this colony is protected for ${Math.ceil((60000 - ((this.state.elapsedMs || 0) - lastRound))/1000)}s.` : 'Choose a different rival for three rounds.',
      };
    if (target.colony.food <= 3)
      return {
        allowed: false,
        reason: 'This colony needs its remaining food.',
      };
    return core.raidAvailability(p.colony, target.colony);
  }
  options(p) {
    if (!p) return [];
    const rewards = UPGRADE_KEYS.map((key) => ({
      key,
      label: LABELS[key],
      ...core.rewardAvailability(p.colony, key),
      cost: core.buildingCost(key),
    }));
    // Rival cards are the upgrade choice itself, so raiding adds no extra popup.
    for (const target of this.active()
      .filter((t) => t.id !== p.id)
      .sort((a, b) => core.colonyStrength(b.colony) - core.colonyStrength(a.colony))) {
      const availability = this.raidAllowed(p, target);
      rewards.push({
        key: 'raid',
        target: target.id,
        label: `Raid ${target.name}`,
        rivalName: target.name,
        food: target.colony.food,
        guards: core.homeGuards(target.colony),
        wallLevel: target.colony.defense + 1,
        allowed: availability.allowed,
        reason: !availability.allowed
          ? availability.reason
          : core.raidForecast(p.colony, target.colony).success
            ? 'Your guards have the advantage'
            : 'Risky: rival walls or guards are stronger',
      });
    }
    return rewards;
  }
  upgrade(playerId, round, key, targetId, now = Date.now()) {
    const s = this.state,
      p = this.player(playerId);
    if (!p || p.removed) throw Error('Join this room again.');
    if (p.teacherPaused) throw Error('Your teacher has paused your game.');
    const individual = s.pacing === 'individual';
    if (round !== (individual ? p.round : s.round)) throw Error('That upgrade window has finished.');
    if (p.upgrades.some((u) => u.round === round)) return;
    if ((individual ? s.phase !== 'answer' || p.phase !== 'upgrade' : s.phase !== 'upgrade') || now >= (individual ? p.deadline : s.deadline))
      throw Error('Upgrades are closed for this question.');
    if (!(individual && s.continuePlaying && round >= s.questions.length) && !p.answers.some((a) => a.round === round && a.correct))
      throw Error('Answer correctly to earn an upgrade.');
    if (key === 'raid') {
      const target = this.player(targetId),
        allowed = this.raidAllowed(p, target);
      if (!allowed.allowed) throw Error(allowed.reason);
      const food = target.colony.food;
      const attackerFood = p.colony.food;
      const outcome = core.resolveRaid(p.colony, target.colony, this.teams());
      const capped = Math.min(outcome.stolen, 5, Math.max(0, food - 3));
      target.colony.food += outcome.stolen - capped;
      p.colony.food -= outcome.stolen - capped;
      target.protectedUntilRound = s.round + 1;
      if(individual) target.protectedUntilMs = (s.elapsedMs || 0) + 20000;
      (p.lastRaids ||= {})[target.id] = individual ? (s.elapsedMs || 0) : s.round;
      this.event(
        outcome.success
          ? `${p.name} brought home ${capped} food from ${target.name}.`
          : `${target.name} defended against ${p.name} and earned 5 food.`,
        {
          kind: 'raid',
          attackerName: p.name,
          targetName: target.name,
          attackerFoodChange: p.colony.food - attackerFood,
          targetFoodChange: target.colony.food - food,
          attackerGuardsChanged: outcome.attackerLosses,
          targetGuardsChanged: outcome.defenderLosses,
          attacker: p.id,
          target: target.id,
          round,
          stolen: capped,
          success: outcome.success,
        },
        now,
      );
    } else {
      if (!UPGRADE_KEYS.includes(key)) throw Error('Choose an upgrade.');
      const available = core.rewardAvailability(p.colony, key);
      if (!available.allowed) throw Error(available.reason);
      core.applyReward(p.colony, key, this.teams());
    }
    p.upgrades.push({ round, key, target: targetId || null });
    if(individual) this.setPersonalPhase(p, 'reveal', (presentation.actionDuration(key, true) + 400) / 1000, now);
    if (individual && !s.duels && key === 'raid') {
      const event = s.events.at(-1);
      const until = (s.elapsedMs || 0) + presentation.raidDuration(true) + 2000;
      for (const player of [p, this.player(targetId)]) {
        player.raidHold = { phase: player.phase, remaining: Math.max(0, player.deadline - now), until, attacker: player.id === p.id, event };
        this.setPersonalPhase(player, 'raidWatching', null, now);
      }
    }
    s.updatedAt = now;
  }
  tick(now = Date.now()) {
    const s = this.state;
    if (!ACTIVE.includes(s.phase)) {
      this.lastTick = now;
      return;
    }
    if (s.pacing === 'individual' && s.phase !== 'story') return this.tickIndividual(now);
    if (s.phase === 'story') {
      if (now >= s.deadline) this.advanceStory(now);
      this.lastTick = now;
      s.updatedAt = now;
      return;
    }
    const dt = Math.min(1000, Math.max(0, now - this.lastTick));
    this.lastTick = now;
    const world = this.world();
    core.advanceEconomy(world, dt);
    if (!s.storyVersion) core.advanceBirdEvent(world, dt);
    const { teams, phase, ...worldState } = world;
    s.world = worldState;
    for (const p of this.active().filter((p) => p.npc)) {
      if (
        s.phase === 'answer' &&
        now - s.phaseStartedAt > 5000 + (s.players.indexOf(p) % 3) * 1500 &&
        !p.answers.some((a) => a.round === s.round)
      ) {
        const q = s.questions[s.round];
        this.answer(
          p.id,
          s.round,
          s.round % 4 === 3 ? (q.correctIndex + 1) % q.options.length : q.correctIndex,
          Math.min(now, s.deadline - 1),
        );
      }
      if (
        s.phase === 'upgrade' &&
        now - s.phaseStartedAt > 2000 &&
        !p.upgrades.some((u) => u.round === s.round) &&
        p.answers.some((a) => a.round === s.round && a.correct)
      ) {
        const preferred = ['expansion', 'soldiers', 'defense', 'workers', 'supplies', 'food'];
        const options = this.options(p);
        const pick =
          options.find((o) => o.key === 'raid' && o.allowed) ||
          preferred.map((k) => options.find((o) => o.key === k && o.allowed)).find(Boolean);
        this.upgrade(p.id, s.round, pick.key, pick.target, Math.min(now, s.deadline - 1));
      }
    }
    const active = this.active();
    if (
      s.phase === 'answer' &&
      (now >= s.deadline ||
        (now - s.phaseStartedAt >= 4000 &&
          active.length &&
          active.every((p) => p.answers.some((a) => a.round === s.round))))
    ) {
      this.settleAnswers();
      this.setPhase('upgrade', s.upgradeSeconds, now);
    } else if (
      s.phase === 'upgrade' &&
      (now >= s.deadline ||
        (now - s.phaseStartedAt >= 4000 &&
          active.every(
            (p) =>
              !p.answers.some((a) => a.round === s.round && a.correct) ||
              p.upgrades.some((u) => u.round === s.round),
          )))
    ) {
      for (const p of active)
        if (
          p.answers.some((a) => a.round === s.round && a.correct) &&
          !p.upgrades.some((u) => u.round === s.round)
        )
          this.upgrade(p.id, s.round, 'food', null, Math.min(now, s.deadline - 1));
      this.setPhase('reveal', 4, now);
    } else if (s.phase === 'reveal' && now >= s.deadline) {
      core.applyUpkeep(this.teams());
      if (s.storyVersion) {
        s.storyQueue = (story.schedule(s.questions.length)[s.round + 1] || []).filter(
          (key) => !s.storySeen.includes(key),
        );
        s.afterStory = s.round + 1 >= s.questions.length ? 'end' : 'next';
        this.advanceStory(now);
        s.updatedAt = now;
        return;
      }
      if (s.round + 1 >= s.questions.length) {
        this.end(now);
        return;
      }
      s.round++;
      const progress = s.round / s.questions.length,
        schedule = core.seasonSchedule({ rounds: s.questions.length });
      const world = this.world();
      if (!world.dryOccurred && progress >= schedule.dry) {
        core.applyDrySeason(world);
        this.event(
          'Dry season! Colonies use 12 stored food. Keep your workers fed.',
          { kind: 'dry' },
          now,
        );
      } else if (world.dryOccurred && !world.rainOccurred && progress >= schedule.rain) {
        core.applyRain(world);
        this.event('Rain returns! Strong walls protect your stores.', { kind: 'rain' }, now);
      }
      const { teams, phase, ...rest } = world;
      s.world = rest;
      this.setPhase('answer', s.questionSeconds, now);
    }
    s.updatedAt = now;
  }
  playerSummaries(teacher = false) {
    const s = this.state;
    return this.active()
      .map((p) => ({
        id: p.id,
        name: p.name,
        connected: p.connected,
        npc: p.npc,
        teacherPaused: !!p.teacherPaused,
        strength: core.colonyStrength(p.colony),
        food: p.colony.food,
        workers: p.colony.workers,
        soldiers: p.colony.soldiers,
        rooms: p.colony.territory,
        color: p.colony.colorIndex,
        answered: p.answers.some((a) => a.round === (s.pacing === 'individual' ? p.round : s.round)),
        ...(s.pacing === 'individual' ? {questionNumber: (p.round || 0) % s.questions.length + 1, practice: (p.round || 0) >= s.questions.length, finished: p.phase === 'spectating', stage: p.phase || 'lobby'} : {}),
        ...(teacher || s.phase === 'ended'
          ? {
              score: this.assessmentAnswers(p).filter((a) => a.correct).length,
              answeredCount: this.assessmentAnswers(p).length,
            }
          : {}),
      }))
      .sort((a, b) => b.strength - a.strength);
  }
  snapshot(playerId = null, teacher = false, now = Date.now(), sharedPlayers = null, watchId = null, studentWorkId = null) {
    const s = this.state,
      p = this.player(playerId),
      q = s.questions[s.round];
    const phase = s.phase === 'paused' ? s.resumePhase : s.phase;
    const revealed = ['upgrade', 'reveal', 'ended'].includes(phase);
    const players = sharedPlayers || this.playerSummaries(teacher);
    const snapshot = {
      id: s.id,
      title: s.title,
      phase: s.phase,
      resumePhase: s.resumePhase,
      round: s.round,
      total: s.questions.length,
      serverNow: now,
      deadline: s.deadline,
      remaining: s.remaining,
      preview: s.preview,
      solo: !!s.soloStudentId,
      world: s.world,
      story:
        phase === 'story' && s.story
          ? {
              ...s.story,
              results: teacher
                ? s.story.results
                : s.story.results.filter((r) => r.playerId === playerId),
              elapsed: Math.max(
                0,
                s.story.duration -
                  (s.phase === 'paused' ? s.remaining : Math.max(0, s.deadline - now)),
              ),
              winners:
                s.story.key === 'acorn'
                  ? core
                      .rankTeams(this.teams())
                      .filter(
                        (item, i, ranked) =>
                          item.score === ranked[0].score &&
                          item.team.correct === ranked[0].team.correct &&
                          (item.team.attempts ? item.team.correct / item.team.attempts : 0) ===
                            (ranked[0].team.attempts
                              ? ranked[0].team.correct / ranked[0].team.attempts
                              : 0),
                      )
                      .map((item) => item.team.name)
                  : [],
            }
          : null,
      players,
      question: q
        ? {
            question: q.question,
            options: q.options,
            ...(revealed ? { correctIndex: q.correctIndex, explanation: q.explanation } : {}),
          }
        : null,
      events: s.events
        .map((e) =>
          !teacher && e.kind === 'story'
            ? {
                ...e,
                results: e.results.filter((r) => r.playerId === playerId),
              }
            : e,
        )
        .filter(
          (e) => e.kind !== 'raid' || teacher || e.attacker === playerId || e.target === playerId,
        )
        .slice(teacher ? -80 : -4),
      me: p
        ? {
            id: p.id,
            name: p.name,
            colony: p.colony,
            choice: p.answers.find((a) => a.round === s.round)?.choice ?? null,
            ...(revealed
              ? {
                  correct: !!p.answers.find((a) => a.round === s.round)?.correct,
                }
              : {}),
            lastUpgrade: p.upgrades.at(-1) || null,
            upgraded: p.upgrades.some((u) => u.round === s.round),
            upgrades: s.phase === 'upgrade' ? this.options(p) : [],
          }
        : null,
    };
    if (teacher) snapshot.studentWork = this.active()
      .filter(p => !p.npc && (studentWorkId === null || studentWorkId === p.id)).map(p => {
      const round = s.pacing === 'individual' ? p.round || 0 : s.round;
      const question = s.questions[round];
      return {id:p.id, name:p.name, phase:p.teacherPaused?'paused':p.phase || s.phase,
        connected:p.connected, round, question:question?.question || 'Questions complete',
        options:question?.options || [], colony:p.colony,
        answers:p.answers.map(a => ({...a, question:s.questions[a.round]?.question,
          answer:s.questions[a.round]?.options[a.choice] ?? 'No answer',
          expected:s.questions[a.round]?.options[s.questions[a.round]?.correctIndex]})),
        upgrades:p.upgrades.slice(-10)};
    });
    return s.pacing === 'individual' ? this.individualSnapshot(snapshot, p, teacher, now, watchId) : snapshot;
  }
  report() {
    const s = this.state,
      players = s.players.filter((p) => !p.npc);
    return {
      id: s.id,
      title: s.title,
      phase: s.phase,
      startedAt: s.startedAt,
      endedAt: s.endedAt,
      preview: s.preview,
      solo: !!s.soloStudentId,
      total: s.questions.length,
      learners: players.map((p) => ({
        name: p.name,
        studentId: p.studentId,
        rosterId: p.rosterId,
        removed: p.removed,
        correct: this.assessmentAnswers(p).filter((a) => a.correct).length,
        answered: this.assessmentAnswers(p).length,
        strength: core.colonyStrength(p.colony),
        answers: this.assessmentAnswers(p),
      })),
      questions: s.questions.map((q, i) => ({
        question: q.question,
        options: q.options,
        correctIndex: q.correctIndex,
        correct: players.filter((p) => p.answers.some((a) => a.round === i && a.correct)).length,
        answered: players.filter((p) => p.answers.some((a) => a.round === i)).length,
      })),
      events: s.events,
    };
  }
}
Object.assign(ColonyMatch.prototype, require('./colonyquest-individual'));
require('./colonyquest-duels')(ColonyMatch);
module.exports = { ColonyMatch, ACTIVE };
