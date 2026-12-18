'use strict';

// Dependency-free real-time fan-out. Each authenticated user can have one or
// more open Server-Sent Events responses; events are pushed straight to them.
const subscribers = new Map(); // userId (string) -> Set<ServerResponse>

function subscribe(userId, res) {
  const id = String(userId);
  if (!subscribers.has(id)) subscribers.set(id, new Set());
  subscribers.get(id).add(res);
  const cleanup = () => unsubscribe(id, res);
  res.once('close', cleanup);
  res.once('error', cleanup);
  return cleanup;
}

function unsubscribe(userId, res) {
  const id = String(userId);
  const set = subscribers.get(id);
  if (!set) return;
  set.delete(res);
  if (set.size === 0) subscribers.delete(id);
}

function emit(userId, event) {
  const set = subscribers.get(String(userId));
  if (!set || set.size === 0) return;
  let payload;
  try {
    payload = `data: ${JSON.stringify(event)}\n\n`;
  } catch {
    return;
  }
  for (const res of [...set]) {
    try {
      res.write(payload);
    } catch {
      unsubscribe(userId, res);
    }
  }
}

function emitMany(userIds, event) {
  for (const id of new Set((userIds || []).map(String))) emit(id, event);
}

module.exports = { subscribe, unsubscribe, emit, emitMany };
