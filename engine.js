// Y-up. Tile coordinates denote centres, in units of two metres.
export const TILE=2, SIDE=16
const chunk=p=>p.map(n=>Math.floor(n/SIDE))
export class World {
  chunks=new Map()
  set(pos,definition){
    const cell=chunk(pos), k=cell.join()
    if(!this.chunks.has(k))this.chunks.set(k,{cell,tiles:new Map()})
    this.chunks.get(k).tiles.set(pos.join(),{pos,definition})
  }
  *near(players,limit){
    const centers=players.map(p=>chunk(p.map(v=>Math.floor(v/TILE+.5))))
    for(const {cell,tiles} of this.chunks.values())
      if(centers.some(c=>c.every((v,i)=>Math.abs(v-cell[i])<=limit)))yield* tiles.values()
  }
}

// Try each growth order and retain the smallest exact cover found.
export function merge(cells){
  let best
  for(const order of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]){
    const left=new Set(cells.map(p=>p.join())), boxes=[]
    for(const k of left){
      const lo=k.split(',').map(Number), hi=lo.map(n=>n+1)
      function visit(start,fn){
        for(let x=start[0];x<hi[0];x++)
          for(let y=start[1];y<hi[1];y++)
            for(let z=start[2];z<hi[2];z++)if(!fn([x,y,z].join()))return false
        return true
      }
      for(const axis of order){
        const start=lo.slice()
        do{start[axis]=hi[axis]++}while(visit(start,p=>left.has(p)))
        hi[axis]--
      }
      visit(lo,p=>left.delete(p))
      boxes.push({lo,hi})
    }
    if(!best||boxes.length<best.length)best=boxes
    if(best.length<=1)break
  }
  return best
}

// Single-model MagicaVoxel SIZE, XYZI and optional RGBA palette.
export function readVox(bytes){
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
  const tag=i=>String.fromCharCode(...bytes.slice(i,i+4)), u=i=>d.getUint32(i,true)
  if(tag(0)!=='VOX '||tag(8)!=='MAIN')throw Error('Expected VOX')
  let size,points,colors=[]
  for(let i=20;i<bytes.length;i+=12+u(i+4)){
    const j=i+12
    if(tag(i)==='SIZE')size=[u(j),u(j+8),u(j+4)]
    if(tag(i)==='XYZI'){
      if(points)throw Error('One model per object required')
      points=Array.from({length:u(j)},(_,n)=>{
        const [x,y,z,c]=bytes.slice(j+4+n*4,j+8+n*4)
        return [x,z,size[2]-1-y,c]
      })
    }
    if(tag(i)==='RGBA')for(let c=1;c<=255;c++){
      const a=j+4*(c-1)
      colors[c]=bytes[a]*65536+bytes[a+1]*256+bytes[a+2]
    }
  }
  if(!points)throw Error('Missing voxel data')
  return {size,points,colors,boxes:merge(points.map(p=>p.slice(0,3)).sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]))}
}

export function compile(tiles,models){
  const solids=[], draws=[]
  for(const {pos,definition} of tiles)for(const {object,offset=[0,0,0],rotation=0,scale=[1,1,1],solid=false} of definition){
    const model=models[object.model], center=pos.map((n,i)=>n*TILE+offset[i])
    const transform=v=>{
      const [x,y,z]=v.map((n,i)=>(n-model.size[i]/2)*scale[i])
      const c=Math.cos(rotation),s=Math.sin(rotation)
      return [center[0]+x*c+z*s,center[1]+y,center[2]+z*c-x*s]
    }
    draws.push({model,transform,rotation,scale})
    if(solid)for(const {lo,hi} of model.boxes){
      const a=transform(lo), b=transform(hi)
      solids.push({center:a.map((v,i)=>(v+b[i])/2),half:hi.map((v,i)=>(v-lo[i])*scale[i]/2),rotation})
    }
  }
  return {solids,draws}
}

export function blocked(solids,x,z,r=.29,feet=0,height=1.75){
  for(const {center:[a,b,c],half:[w,h,d],rotation:t} of solids){
    if(b+h<=feet||b-h>=feet+height||Math.abs(a-x)>w+d+r)continue
    const u=(x-a)*Math.cos(t)-(z-c)*Math.sin(t)
    const v=(x-a)*Math.sin(t)+(z-c)*Math.cos(t)
    if(Math.max(0,Math.abs(u)-w)**2+Math.max(0,Math.abs(v)-d)**2<r*r)return true
  }
  return false
}
 
// Spatial hash for a vertical capsule-like cylinder moving over oriented steps.
export function walker(solids,x,z,y=0){
  const bins=new Map(), cell=n=>Math.floor(n/2)
  for(const {center:[cx,cy,cz],half:[w,h,d],rotation:t} of solids){
    const c=Math.cos(t),s=Math.sin(t)
    const reach=w+d+.3
    const box={cx,cz,c,s,w,d,top:cy+h,base:cy-h}
    for(let i=cell(cx-reach);i<=cell(cx+reach);i++)
      for(let j=cell(cz-reach);j<=cell(cz+reach);j++){
        const k=i+','+j
        if(!bins.has(k))bins.set(k,[])
        bins.get(k).push(box)
      }
  }
  const body={x,y,z,vy:0,grounded:true}
  function probe(x,z){
    let floor=-Infinity,ceiling=Infinity
    for(const b of bins.get(cell(x)+','+cell(z))||[]){
      const dx=x-b.cx,dz=z-b.cz
      const u=Math.abs(dx*b.c-dz*b.s)-b.w,v=Math.abs(dx*b.s+dz*b.c)-b.d
      if(Math.max(0,u)**2+Math.max(0,v)**2>=.29**2)continue
      if(b.top<=body.y+(body.grounded?.24:.001))floor=Math.max(floor,b.top)
      else ceiling=Math.min(ceiling,b.base)
    }
    return {floor,ceiling}
  }
  body.move=(dx,dz,dt,jump=false)=>{
    if(jump&&body.grounded){body.vy=5;body.grounded=false}
    const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.09),Math.ceil(dt*90))
    for(let i=0;i<n;i++){
      for(const [a,b] of [[dx/n,0],[0,dz/n]]){
        const {floor,ceiling}=probe(body.x+a,body.z+b)
        if(ceiling-Math.max(body.y,floor)<1.75)continue
        body.x+=a;body.z+=b
        if(body.grounded&&floor>=body.y-.24)body.y=floor
      }
      const {floor,ceiling}=probe(body.x,body.z)
      body.vy-=15*dt/n
      body.y+=body.vy*dt/n
      if(body.y+1.75>ceiling){body.y=ceiling-1.75;body.vy=0}
      body.grounded=body.y<=floor
      if(body.grounded){body.y=floor;body.vy=0}
    }
  }
  return body
}
