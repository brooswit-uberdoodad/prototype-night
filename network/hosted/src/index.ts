import { schema, table, t, SenderError } from 'spacetimedb/server';
import { seed, availableStart, step } from './grid';

const room = table(
  { name: 'room', public: true },
  { id: t.string().primaryKey(), seed: t.u32() }
);

const player = table(
  { name: 'player', public: false },
  {
    identity: t.identity().primaryKey(),
    roomId: t.string(),
    x: t.i32(),
    y: t.i32(),
  }
);

// Private connection ownership is separate from the subscribed player rows.
const owner = table({name: 'owner', public: false}, {
  identity: t.identity().primaryKey(), connection: t.connectionId()
});
const lastTile = table({name: 'last_tile', public: false}, {
  identity: t.identity().primaryKey(), roomId: t.string(), x: t.i32(), y: t.i32(), until: t.u64()
});
const db = schema({ room, player, owner, lastTile });
export default db;

const playerRow = {
  identity: t.identity().primaryKey(),
  roomId: t.string(),
  x: t.i32(),
  y: t.i32(),
};

// Public only as a sender-scoped view: the private authoritative table is
// filtered on the server, never by a client-selected room predicate.
export const playersInMyRoom = db.view(
  { name: 'players_in_my_room', public: true },
  t.array(t.row('PlayerInMyRoom', playerRow)),
  ctx => {
    const self = ctx.db.player.identity.find(ctx.sender);
    return self ? ctx.from.player.where(row => row.roomId.eq(self.roomId)).build() : ctx.from.player.where(row => row.identity.eq(ctx.sender)).build();
  }
);

export const init = db.init(ctx => {
  ctx.db.room.insert({ id: 'alpha', seed });
});

export const joinRoom = db.reducer({ roomId: t.string() }, (ctx, { roomId }) => {
  const connection = ctx.connectionId;
  if (!connection || !['host', 'join', 'resume'].includes(roomId)) throw new SenderError('invalid intent');
  const identity = ctx.sender;
  const lease = ctx.db.owner.identity.find(identity);
  if (lease) {
    if (lease.connection.isEqual(connection)) return;
    throw new SenderError('identity already active');
  }
  const active = !ctx.db.player.iter().next().done;
  const saved = ctx.db.lastTile.identity.find(identity);
  const now = ctx.timestamp.microsSinceUnixEpoch;
  const resume = roomId === 'resume';
  if (resume ? !saved || saved.until <= now : roomId === 'host' ? active : !active)
    throw new SenderError('session unavailable');
  // A fresh Host starts a new session. Never import a tile from a previous one.
  if (roomId === 'host') {
    for (const row of [...ctx.db.lastTile.iter()]) ctx.db.lastTile.delete(row);
  } else if (saved) ctx.db.lastTile.delete(saved);
  const point = availableStart('alpha', ctx.db.player.iter(), resume && saved ? saved : undefined);
  if (!point) throw new SenderError('no free spawn in room');
  ctx.db.owner.insert({identity,connection});
  ctx.db.player.insert({ identity, roomId:'alpha', ...point });
});

export const moveIntent = db.reducer(
  { dx: t.i32(), dy: t.i32() },
  (ctx, { dx, dy }) => {
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1 || (dx === 0 && dy === 0))
      throw new SenderError('invalid movement intent');
    const existing = ctx.db.player.identity.find(ctx.sender);
    const lease = ctx.db.owner.identity.find(ctx.sender);
    if (!existing || !ctx.connectionId || !lease?.connection.isEqual(ctx.connectionId)) throw new SenderError('join a room before moving');
    const next = step(existing, dx, dy);
    if (next) ctx.db.player.identity.update({ ...existing, ...next });
  }
);

export const clientDisconnected = db.clientDisconnected(ctx => {
  const existing = ctx.db.player.identity.find(ctx.sender);
  const lease = ctx.db.owner.identity.find(ctx.sender);
  if (!existing || !ctx.connectionId || !lease?.connection.isEqual(ctx.connectionId)) return;
  ctx.db.owner.delete(lease);
  ctx.db.player.delete(existing);
  const now = ctx.timestamp.microsSinceUnixEpoch;
  const rows = [...ctx.db.lastTile.iter()];
  for (const row of rows) if (row.until <= now) ctx.db.lastTile.delete(row);
  const alive = rows.filter(row => row.until > now);
  if (alive.length >= 64)
    ctx.db.lastTile.delete(alive.reduce((a,b) => a.until <= b.until ? a : b));
  ctx.db.lastTile.insert({...existing, until: now + 600_000_000n});
});
