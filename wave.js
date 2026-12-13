// Six sockets, ordered north, west, south, east, up, down.
export const directions=[[0,0,-1],[-1,0,0],[0,0,1],[1,0,0],[0,1,0],[0,-1,0]]
const opposite=[2,3,0,1,5,4]
export function collapse(cells,allowed,random){
  const lookup=new Map(cells.map((p,i)=>[p.join(),i]))
  const edges=cells.map(p=>directions.map(d=>lookup.get(p.map((v,i)=>v+d[i]).join())))
  const wave=cells.map((p,i)=>allowed(p).filter(t=>edges[i].every((j,d)=>j!==undefined||!(t&1<<d))))
  const queue=new Set(cells.keys())
  while(true){
    // Propagate until every remaining socket has support in its neighbour.
    for(const i of queue){
      queue.delete(i)
      if(!wave[i].length)return null
      edges[i].forEach((j,d)=>{
        if(j===undefined)return
        const possible=new Set(wave[i].map(t=>Boolean(t&1<<d)))
        const keep=wave[j].filter(t=>possible.has(Boolean(t&1<<opposite[d])))
        if(keep.length!==wave[j].length){wave[j]=keep;queue.add(j)}
      })
    }
    let n=Infinity,choices=[]
    wave.forEach((domain,i)=>{
      if(domain.length<2||domain.length>n)return
      if(domain.length<n){n=domain.length;choices=[]}
      choices.push(i)
    })
    if(!choices.length)return wave.map(d=>d[0])
    const next=choices[Math.floor(random()*choices.length)]
    wave[next]=[wave[next][Math.floor(random()*n)]]
    queue.add(next)
  }
}
