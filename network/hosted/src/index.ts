import { schema, table, t, SenderError } from 'spacetimedb/server';
import { seed, availableStart, safe, spawn, step } from './grid';
import { initialEntity, primaryAction } from './rules';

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
// One interactive entity per room for now. A revision names one observed state.
const entityRow = () => ({
  roomId: t.string().primaryKey(), x: t.i32(), y: t.i32(), health: t.u32(), revision: t.u32()
});
const entity = table({name:'entity', public:false}, entityRow());
const db = schema({ room, player, owner, lastTile, entity });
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

export const entityInMyRoom = db.view(
  {name:'entity_in_my_room', public:true},
  t.array(t.row('VisibleEntity', entityRow())),
  ctx => {
    const self = ctx.db.player.identity.find(ctx.sender);
    return ctx.from.entity.where(row => row.roomId.eq(self?.roomId ?? '')).build();
  }
);

export const init = db.init(ctx => {
  for (const id of ['alpha', 'beta']) ctx.db.room.insert({ id, seed });
});

export const joinRoom = db.reducer({ roomId: t.string(), intent: t.string() }, (ctx, { roomId, intent }) => {
  const connection = ctx.connectionId;
  if (!connection || !ctx.db.room.id.find(roomId) || !['host','join','resume'].includes(intent))
    throw new SenderError('invalid intent');
  const identity = ctx.sender;
  const lease = ctx.db.owner.identity.find(identity);
  if (lease) {
    if (lease.connection.isEqual(connection) && ctx.db.player.identity.find(identity)?.roomId === roomId) return;
    throw new SenderError('identity already active');
  }
  const active = [...ctx.db.player.iter()].some(p => p.roomId === roomId);
  const saved = ctx.db.lastTile.identity.find(identity);
  const now = ctx.timestamp.microsSinceUnixEpoch;
  const resume = intent === 'resume';
  if (resume ? !saved || saved.roomId !== roomId || saved.until <= now : intent === 'host' ? active : !active)
    throw new SenderError('session unavailable');

  if (intent === 'host') {
    for (const row of [...ctx.db.lastTile.iter()]) if (row.roomId === roomId) ctx.db.lastTile.delete(row);
    const old = ctx.db.entity.roomId.find(roomId);
    const next = initialEntity(spawn);
    if (next) {
      if (!safe(next.x,next.y) || (next.x === spawn.x && next.y === spawn.y))
        throw new SenderError('invalid entity spawn');
      const value = {...next,roomId,revision:(old?.revision ?? 0) + 1};
      if (old) ctx.db.entity.roomId.update(value);
      else ctx.db.entity.insert(value);
    }
  }
  if (saved && (intent !== 'host' || saved.roomId !== roomId)) ctx.db.lastTile.delete(saved);
  const obstacle = ctx.db.entity.roomId.find(roomId);
  const point = availableStart(roomId, ctx.db.player.iter(), resume && saved ? saved : undefined,
                               obstacle?.health ? obstacle : undefined);
  if (!point) throw new SenderError('no free spawn in room');
  ctx.db.owner.insert({identity,connection});
  ctx.db.player.insert({ identity, roomId, ...point });
});

export const actionIntent = db.reducer({revision:t.u32()}, (ctx, {revision}) => {
  const player = ctx.db.player.identity.find(ctx.sender);
  const lease = ctx.db.owner.identity.find(ctx.sender);
  if (!player || !ctx.connectionId || !lease?.connection.isEqual(ctx.connectionId))
    throw new SenderError('not an active player');
  const current = ctx.db.entity.roomId.find(player.roomId);
  if (!current || !current.health || current.revision !== revision) return;
  const health = primaryAction(player, current);
  if (health !== current.health)
    ctx.db.entity.roomId.update({...current, health, revision:revision + 1});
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
    const obstacle = ctx.db.entity.roomId.find(existing.roomId);
    if (next && obstacle?.health && next.x === obstacle.x && next.y === obstacle.y) return;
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
