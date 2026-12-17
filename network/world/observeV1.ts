// Private survey only. Call once after joinRoomV1 commits and before moving.
// Stop on disconnect and use a new observer and prediction instance per join.
import type {DbConnection} from './index';

export function observeV1(conn:DbConnection, roomId:string, receive:(frame:string)=>void, clear:()=>void) {
  const {myChunks:chunks,myPositionV1:positions} = conn.db;
  const connection = conn.connectionId;
  let applied = false, closed = false, queued = false;
  let joinId:string|undefined;
  let last = -1;

  function stop() {
    if (closed) return;
    closed = true;
    chunks.removeOnInsert(refresh); chunks.removeOnDelete(refresh); chunks.removeOnUpdate(refresh);
    positions.removeOnInsert(refresh); positions.removeOnDelete(refresh);
    clear();
    if (!sub.isEnded()) sub.unsubscribe();
  }

  function refresh() {
    if (!applied || closed || queued) return;
    queued = true;
    queueMicrotask(()=>{
      queued = false;
      if (closed) return;
      const [self,extra] = positions.iter();
      const rows = [...chunks.iter()];
      // Sender-scoped views can also be visible to a second connection with
      // the same identity. Never adopt another connection's session.
      if (!self || extra || !connection.isEqual(conn.connectionId) ||
          !connection.isEqual(self.connection) || self.roomId!==roomId || !self.joinId ||
          (joinId===undefined ? self.processed!==0 : self.joinId!==joinId) ||
          rows.length!==9 || rows.some(c=>c.roomId!==roomId)) return stop();
      if (self.processed<=last) return;
      joinId = self.joinId;
      last = self.processed;
      receive(JSON.stringify({roomId,joinId,processed:last,x:self.x,z:self.z,
        chunks:rows.map(row=>JSON.parse(row.payload))}));
    });
  }
  chunks.onInsert(refresh); chunks.onDelete(refresh); chunks.onUpdate(refresh);
  // This view has no key: SDK updates are delete + insert, even without a move.
  positions.onInsert(refresh); positions.onDelete(refresh);
  const sub = conn.subscriptionBuilder().onApplied(()=>{applied=true;refresh()})
    .onError(()=>queueMicrotask(stop))
    .subscribe(['SELECT * FROM my_position_v1','SELECT * FROM my_chunks']);

  function move(input:{joinId:string,sequence:number,dx:number,dy:number}) {
    if (closed || !joinId || joinId!==input.joinId || !connection.isEqual(conn.connectionId))
      throw new Error('Inactive survey join');
    return conn.reducers.moveIntentV1(input);
  }
  return {move,stop};
}
