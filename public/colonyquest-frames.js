// Only diff the already-filtered view for one connection. Never diff raw room state.
(function (root) {
  'use strict';
  // An edit is [key] to delete, [key, value] to replace or [key, children, order]
  // to patch. An order array maps a new ranking to indices in the previous one.
  function edits(before, after) {
    const result = [];
    for (const key of Object.keys(before))
      if (!Object.hasOwn(after, key)) result.push([key]);
    for (const key of Object.keys(after)) {
      const prev = before[key], next = after[key];
      if (prev === next) continue;
      if (!prev || !next || typeof prev !== 'object' || typeof next !== 'object' ||
          Array.isArray(prev) !== Array.isArray(next) ||
          (Array.isArray(next) && prev.length !== next.length)) {
        result.push([key, next]);
        continue;
      }
      let source = prev, order = null;
      if ((key === 'players' || key === 'leaderboard') && Array.isArray(next)
          && next.some((row, i) => row.id !== prev[i].id)) {
        const indices = new Map(prev.map((row, i) => [row.id, i]));
        if (indices.size === prev.length && next.every(row => indices.has(row.id))) {
          order = next.map(row => indices.get(row.id));
          source = order.map(i => prev[i]);
        }
      }
      const changes = edits(source, next);
      if (order || changes.length) result.push([key, changes, order]);
    }
    return result;
  }

  // Copy on write so ongoing animations can still compare the prior state.
  function apply(previous, changes, order) {
    const out = order ? order.map(i => previous[i])
      : Array.isArray(previous) ? previous.slice() : { ...previous };
    for (const edit of changes) {
      const [key, value, indices] = edit;
      // Team names may be any own property, even a JavaScript prototype name.
      if (edit.length === 1) delete out[key];
      else {
        const next = edit.length === 2 ? value : apply(out[key], value, indices);
        if (key === '__proto__') Object.defineProperty(out, key, {
          value:next, writable:true, enumerable:true, configurable:true,
        });
        else out[key] = next;
      }
    }
    return out;
  }

  function receive(last, message) {
    if (message.type === 'state') return { seq: message.seq, state: message.state };
    if (!last || last.seq !== message.base || last.state.id !== message.id ||
        message.seq !== last.seq + 1) return null;
    return { seq: message.seq, state: apply(last.state, message.changes) };
  }

  function transmit(ws, view, send, force = false, now = Date.now()) {
    if (!ws.colonyFrames) return send(ws, {type: 'state', state: view});
    const last = ws.colonyBaseline;
    const seq = (last?.seq || 0) + 1;
    // Detach mutable colonies and canonicalize optional fields exactly as on the wire.
    const json = JSON.stringify(view);
    const state = JSON.parse(json);
    let frame = {type: 'state', state, seq};
    if (!force && last && last.state.id === state.id && last.state.me?.id === state.me?.id &&
        last.state.watching?.id === state.watching?.id && now - last.fullAt < 15000 &&
        now - last.sentAt < 5000 && state.phase !== 'ended') {
      const delta = {type:'patch', id: state.id, seq, base:last.seq, changes:edits(last.state, state)};
      if (JSON.stringify(delta).length < json.length) frame = delta;
    }
    if (!send(ws, frame)) {
      ws.colonyBaseline = null;
      return false;
    }
    ws.colonyBaseline = {state, seq, sentAt:now, fullAt:frame.type === 'state' ? now : last.fullAt};
    return true;
  }
  const api = { receive, transmit };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ColonyFrames = api;
})(globalThis);
