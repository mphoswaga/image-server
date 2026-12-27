// Persist aggregate results under the owning teacher, separate from the roster.
// No expiry while the class exists. Never read an ID from a request into a path.
const fs = require('node:fs');
const path = require('node:path');
const { DATA_DIR, writeJsonAtomic } = require('./storage');
const { record, weekMonths } = require('./public/class-cup-growth.mjs');
const { result } = require('./public/class-cup-round.mjs');
const endpoint = '/api/rosters/class-cup';
function file(uid, id) {
  return path.join(
    DATA_DIR,
    'users',
    uid,
    'class-cup',
    encodeURIComponent(id) + '.json',
  );
}
function load(uid, roster) {
  const f = file(uid, roster.id);
  let state = {};
  try {
    state = JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  if (state.createdAt !== roster.createdAt) state = {};
  return { ...state, createdAt: roster.createdAt };
}
function view(r, state) {
  const { total = 0, work = 0, mic, weeks = {}, habitats = {}, updated } = state;
  return { id: r.id, name: r.name, total, work, mic, weeks, habitats, updated };
}
function register(app, auth, roster, limit) {
  app.get(endpoint, auth, (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    res.json({
      classes: roster
        .listRosters(req.userId)
        .map((r) => view(r, load(req.userId, r))),
    });
  });
  // One choice per local calendar month per owned roster. Read and write in
  // the same synchronous section so a stale tab cannot overwrite the choice.
  app.post(endpoint + '/habitat', auth, limit, (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const {id, month, habitat, offset} = req.body || {};
    if (!req.is('application/json') || !['ants','bees'].includes(habitat) ||
        !Number.isInteger(offset) || offset < -840 || offset > 720 ||
        month !== new Date(Date.now()-offset*60000).toISOString().slice(0,7))
      return res.status(400).json({error:'Check the current month and try again.'});
    const r = roster.listRosters(req.userId).find(c => c.id === id);
    if (!r) return res.status(404).json({error:'Saved class unavailable'});
    const state = load(req.userId,r);
    state.habitats ??= {};
    if (state.habitats[month] && state.habitats[month] !== habitat)
      return res.status(409).json(view(r,state));
    if (!state.habitats[month]) {
      state.habitats[month] = habitat;
      writeJsonAtomic(file(req.userId,r.id),state);
    }
    res.json(view(r,state));
  });
  app.post(endpoint, auth, limit, (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const { id, token, ms, length, week, month } = req.body || {};
    if (
      !req.is('application/json') ||
      !/^[a-f0-9-]{36}$/.test(String(token)) ||
      typeof token !== 'string' ||
      ![2, 5, 10, 15, 20, 30].map((m) => m * 60000).includes(length) ||
      !Number.isFinite(ms) ||
      ms < 0 ||
      ms > length ||
      typeof week !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(week) ||
      (month !== undefined && !weekMonths(week).includes(month)) ||
      !(Math.abs(Date.parse(week) - Date.now()) < 9 * 86400000)
    )
      return res.status(400).json({ error: 'Invalid round' });
    const r = roster.listRosters(req.userId).find((c) => c.id === id);
    if (!r) return res.status(404).json({ error: 'Saved class unavailable' });
    const state = load(req.userId, r);
    if (req.body.habitat !== undefined && (!month || !['ants','bees'].includes(req.body.habitat) ||
        state.habitats?.[month] !== req.body.habitat))
      return res.status(409).json({error:'Reload your saved class to check its monthly choice.'});
    state.recent ??= [];
    if (!state.recent.includes(token)) {
      record(state, result(ms, false, length), length, week, month);
      state.updated = new Date().toISOString();
      state.recent = [token, ...state.recent.slice(0, 127)];
      writeJsonAtomic(file(req.userId, r.id), state);
    }
    res.json(view(r, state));
  });
}
module.exports = { register };
