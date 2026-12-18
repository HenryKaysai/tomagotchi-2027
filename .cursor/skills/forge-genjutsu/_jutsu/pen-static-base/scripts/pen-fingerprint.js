const FRAME="__FRAME_ID__"
const top=Get((n,c)=>{c.skipChildren();return n.id})
if(!top.includes(FRAME))throw new Error("FRAME_NOT_TOP_LEVEL "+FRAME+" não é um frame de nível raiz do documento")
const s=JSON.stringify(Get(FRAME,{resolveVariables:true,resolveInstances:true}))
let a=5381,b=2166136261
for(let i=0;i<s.length;i++){const k=s.charCodeAt(i);a=((a<<5)+a+k)|0;b=Math.imul(b^k,16777619)}
const imgs=new Set();let nodes=0
Get(FRAME,n=>{nodes++;for(const f of [].concat(n.fill||[],n.stroke||[]))if(f&&f.type==="image"&&f.url)imgs.add(f.url)},{resolveInstances:true})
Print("PEN_FP "+JSON.stringify({frame_id:FRAME,fingerprint:(a>>>0).toString(16).padStart(8,"0")+(b>>>0).toString(16).padStart(8,"0")+"-"+s.length.toString(16),nodes,images:[...imgs]}))
