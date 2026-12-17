// Opt-in disposable survey module only. No migration of the hosted game.
import {schema, table, t, SenderError, type ReducerCtx} from 'spacetimedb/server';
import {size, maxPlayers, windowFor, reconcile, joinBudget, crossingBudget, blocked} from './survey';

const explorer = table({name:'explorer', public:false}, {
  identity:t.identity().primaryKey(), connection:t.connectionId(), roomId:t.string(),
  x:t.i32(), z:t.i32(), nextStep:t.u64()
});
const row = () => ({key:t.string().primaryKey(),roomId:t.string(),payload:t.string()});
const chunk = table({name:'chunk',public:false},row());
const db = schema({explorer,chunk});
export default db;
type Context = ReducerCtx<typeof db.schemaType>;

// All writes, including eviction, share the position transaction. Two rooms
// times four players times nine rows is the absolute residency limit.
function update(ctx:Context, roomId:string, budget:number) {
  const delta = reconcile(roomId,ctx.db.explorer.iter(),ctx.db.chunk.iter(),budget);
  for (const key of delta.remove) ctx.db.chunk.key.delete(key);
  for (const row of delta.add) ctx.db.chunk.insert(row);
}

export const joinRoom = db.reducer({roomId:t.string(),intent:t.string()}, (ctx,{roomId,intent})=>{
  const connection = ctx.connectionId;
  if (!connection || (roomId !== 'alpha' && roomId !== 'beta') ||
      (intent !== 'host' && intent !== 'join')) throw new SenderError('Invalid survey');
  const prior = ctx.db.explorer.identity.find(ctx.sender);
  if (prior) {
    if (prior.roomId===roomId && prior.connection.isEqual(connection)) return;
    throw new SenderError('Already active');
  }
  const count = [...ctx.db.explorer.iter()].filter(p=>p.roomId===roomId).length;
  if (count >= maxPlayers || (intent==='host') !== (count===0)) throw new SenderError('Unavailable');
  ctx.db.explorer.insert({identity:ctx.sender,connection,roomId,x:0,z:0,nextStep:0n});
  update(ctx,roomId,joinBudget);
});

export const moveIntent = db.reducer({dx:t.i32(),dy:t.i32()}, (ctx,{dx,dy})=>{
  const p = ctx.db.explorer.identity.find(ctx.sender);
  const now = ctx.timestamp.microsSinceUnixEpoch;
  if (!p || !ctx.connectionId || !p.connection.isEqual(ctx.connectionId) ||
      Math.abs(dx)+Math.abs(dy)!==1 || now<p.nextStep) throw new SenderError('Invalid step');
  const x=p.x+dx, z=p.z+dy;
  // Leave room for the full interest window and overlap halo.
  if (Math.max(Math.abs(x),Math.abs(z)) > 9_999_800) throw new SenderError('Survey limit');
  // The current radius includes every possible owner of a blocking footprint
  // at the next cardinal step, including children over a chunk boundary.
  for (const c of windowFor(p))
    if (blocked(ctx.db.chunk.key.find(c.key)!.payload,x,z)) throw new SenderError('Blocked cell');
  ctx.db.explorer.identity.update({...p,x,z,nextStep:now+100000n});
  if (Math.floor(x/size)!==Math.floor(p.x/size) || Math.floor(z/size)!==Math.floor(p.z/size))
    update(ctx,p.roomId,crossingBudget);
});

export const leave = db.clientDisconnected(ctx=>{
  const p = ctx.db.explorer.identity.find(ctx.sender);
  if (!p || !ctx.connectionId || !p.connection.isEqual(ctx.connectionId)) return;
  ctx.db.explorer.identity.delete(ctx.sender);
  update(ctx,p.roomId,0);
});

export const myChunks = db.view({name:'my_chunks',public:true},t.array(t.row('VisibleChunk',row())),ctx=>{
  const p = ctx.db.explorer.identity.find(ctx.sender);
  if (!p) return [];
  return windowFor(p).map(c=>ctx.db.chunk.key.find(c.key)!);
});

export const myPosition = db.view({name:'my_position',public:true},
  t.array(t.row('SurveyPosition',{roomId:t.string(),x:t.i32(),z:t.i32()})),ctx=>{
    const p = ctx.db.explorer.identity.find(ctx.sender);
    return p ? [{roomId:p.roomId,x:p.x,z:p.z}] : [];
  });
