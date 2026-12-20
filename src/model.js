import ClipperLib from 'clipper-lib'

export const toyMeasurements = ['neck','chest','waist','belly','backLength','frontLength','shoulderWidth','upperArm','sleeveLength']
export const toyDefaults = { ease: 15, allowance: 4, overlap: 6, collarHeight: 8 }
export const length = (a,b) => Math.hypot(b[0]-a[0], b[1]-a[1])
export const lineLength = (points) => points.slice(1).reduce((s,p,i)=>s+length(points[i],p),0)
const finite = (n,name,min=0) => {
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= min || n > 3000) throw new Error(name+' must be a finite number > '+min+' and <= 3000 mm')
  return n
}
export function offset(points,mm) {
  const scale=1000
  const path=points.map(([x,y])=>({X:Math.round(x*scale),Y:Math.round(y*scale)}))
  if (!ClipperLib.Clipper.Orientation(path)) path.reverse()
  const co=new ClipperLib.ClipperOffset(2,0.2*scale)
  co.AddPath(path,ClipperLib.JoinType.jtMiter,ClipperLib.EndType.etClosedPolygon)
  const out=new ClipperLib.Paths()
  co.Execute(out, mm*scale)
  if(out.length!==1) throw Error('Allowance generated '+out.length+' contours')
  return out[0].map(p=>[p.X/scale,p.Y/scale])
}
function panel(id, outline, seams, count, allowance, grain, note='') {
  return {id,outline,seams,count,allowance,cut:allowance?offset(outline,allowance):outline,grain,note}
}
// Drop-shoulder prototype: straight sleeve-cap seams and segmented neckline.
// All geometry is in millimetres. No hidden human-size defaults.
export function draftToy(m,opts={}) {
  for(const key of toyMeasurements) finite(m[key],key)
  const o={...toyDefaults,...opts}
  for(const key of Object.keys(toyDefaults)) finite(o[key],key)
  const circumference=Math.max(m.chest,m.waist,m.belly)+o.ease
  const w=circumference/4
  // Neck opening is split into four equal arc-length targets, then
  // represented by straight front/back segments for this test block.
  const q=m.neck/4+o.ease/8
  const nx=Math.min(m.shoulderWidth*0.42,w*0.78,q*0.8)
  const depth=Math.sqrt(q*q-nx*nx)
  const arm=(m.upperArm+o.ease/2)/2
  const body=Math.min(m.backLength,m.frontLength)
  // Use same side seam length; differences are taken up in centre hem.
  if(nx<=2 || w-nx<=3 || arm>=body-8 || depth>=body-8) throw Error('Measurements incompatible with this drop-shoulder block')
  const excessB=m.backLength-body, excessF=m.frontLength-body
  const backHalf=[[0,depth],[nx,0],[w,0],[w,arm],[w,body],[0,body+excessB]]
  const back=[...backHalf, ...backHalf.slice(1,-1).reverse().map(([x,y])=>[-x,y])]
  const front=[[0,depth],[nx,0],[w,0],[w,arm],[w,body],[0,body+excessF],[-o.overlap,body+excessF],[-o.overlap,depth]]
  const sleeveW=arm*2
  const cuff=Math.min(sleeveW,m.upperArm+o.ease/2)
  const sleeve=[[0,0],[sleeveW,0],[(sleeveW+cuff)/2,m.sleeveLength],[(sleeveW-cuff)/2,m.sleeveLength]]
  const collarL=4*q, h=o.collarHeight
  const collar=[[0,0],[collarL,0],[collarL,h*2],[0,h*2]]
  const backSeams={shoulderL:[[-w,0],[-nx,0]],shoulderR:[[nx,0],[w,0]],neck:[[-nx,0],[0,depth],[nx,0]],armL:[[-w,0],[-w,arm]],armR:[[w,0],[w,arm]],sideL:[[-w,arm],[-w,body]],sideR:[[w,arm],[w,body]]}
  const frontSeams={shoulder:[[nx,0],[w,0]],neck:[[0,depth],[nx,0]],arm:[[w,0],[w,arm]],side:[[w,arm],[w,body]]}
  const mirror=pts=>pts.map(([x,y])=>[-x,y])
  const p=[
    panel('back',back,backSeams,1,o.allowance,[[0,depth+4],[0,body-3]]),
    panel('front_left',front,frontSeams,1,o.allowance,[[w/2,depth+4],[w/2,body-3]],'Fold placket on centre line x=0'),
    panel('front_right',mirror(front),Object.fromEntries(Object.entries(frontSeams).map(([k,v])=>[k,mirror(v)])),1,o.allowance,[[-w/2,depth+4],[-w/2,body-3]],'Fold placket on centre line x=0'),
    panel('sleeve',sleeve,{capFront:[[0,0],[arm,0]],capBack:[[arm,0],[sleeveW,0]],underL:[sleeve[0],sleeve[3]],underR:[sleeve[1],sleeve[2]]},2,o.allowance,[[sleeveW/2,0],[sleeveW/2,m.sleeveLength]],'Cut 2; mark cap midpoint'),
    panel('collar_band',collar,{neck:[[0,0],[collarL,0]]},1,o.allowance,[[0,h],[collarL,h]],'Fold lengthwise; prototype straight band, not camp collar')
  ]
  const join=(a,b)=>({a,b})
  const joins=[
    join(['back.shoulderL'],['front_right.shoulder']),join(['back.shoulderR'],['front_left.shoulder']),
    join(['back.sideL'],['front_right.side']),join(['back.sideR'],['front_left.side']),
    join(['back.armL'],['sleeve.capBack']),join(['front_right.arm'],['sleeve.capFront']),
    join(['back.armR'],['sleeve.capBack']),join(['front_left.arm'],['sleeve.capFront']),
    join(['sleeve.underL'],['sleeve.underR']),
    join(['back.neck','front_left.neck','front_right.neck'],['collar_band.neck'])
  ]
  return {schema:'pattern-mcp/v1',design:'toy-drop-shoulder',units:'mm',measurements:m,options:o,panels:p,joins,
    warnings:['Experimental straight-edge block; not a fitted human shirt. Physical toile required.','Chest measurement must be supplied; toy example uses belly as an explicit assumption.','ShoulderWidth guides neckline only; drop shoulder is determined by torso width.','Collar is a straight band, not a lapel or camp collar.']}
}
export function checkPattern(model) {
  if(model?.schema!=='pattern-mcp/v1'||model.units!=='mm'||!Array.isArray(model.panels)||!Array.isArray(model.joins)) throw Error('Invalid pattern model')
  const map=new Map(model.panels.map(p=>[p.id,p]))
  const seamLength=refs=>refs.reduce((s,ref)=>{
    const [id,key]=ref.split('.'), points=map.get(id)?.seams?.[key]
    if(!points) throw Error('Unknown seam: '+ref)
    return s+lineLength(points)
  },0)
  const seams=model.joins.map(({a,b})=>{const left=seamLength(a),right=seamLength(b);return {a,b,left,right,delta:Math.abs(left-right),pass:Math.abs(left-right)<=0.5}})
  const intersects=(a,b,c,d)=>{
    const cross=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0])
    return cross(a,b,c)*cross(a,b,d)<-1e-8 && cross(c,d,a)*cross(c,d,b)<-1e-8
  }
  const rings=model.panels.flatMap(p=>['outline','cut'].map(kind=>{
    const v=p[kind]
    const finite=v?.length>=3 && v.every(pt=>pt.length===2&&pt.every(Number.isFinite))
    let crossings=0, area=0, zeroEdges=0
    if(finite)for(let i=0;i<v.length;i++){
      const a=v[i],b=v[(i+1)%v.length];area+=a[0]*b[1]-a[1]*b[0];if(length(a,b)<1e-6)zeroEdges++
      for(let j=i+2;j<v.length;j++){if(i===0&&j===v.length-1)continue;if(intersects(a,b,v[j],v[(j+1)%v.length]))crossings++}
    }
    return {panel:p.id,kind,area:Math.abs(area)/2,crossings,zeroEdges,pass:!!finite&&Math.abs(area)>1&&crossings===0&&zeroEdges===0}
  }))
  return {pass:seams.every(s=>s.pass)&&rings.every(r=>r.pass),seams,rings,limitations:['Only declared seam lengths and polygon integrity; not fit, ease distribution, stitchability or physical validation.']}
}
