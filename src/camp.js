import {offset, lineLength, length} from './model.js'

export const campMeasurements = {
  neck:'Обхват шеи', chest:'Обхват груди', waist:'Обхват талии', hips:'Обхват бёдер',
  shoulderWidth:'Ширина плеч между плечевыми точками', backLength:'Длина изделия по спинке от высшей плечевой точки',
  upperArm:'Обхват плеча', sleeveLength:'Длина рукава от конца спущенного плеча',
  armholeDepth:'Глубина проймы от высшей плечевой точки', shoulderDrop:'Понижение плеча'
}
export const campDefaults={bodyEase:160,armEase:80,dropShoulder:20,frontNeckDepth:100,backNeckDepth:25,neckWidthExtra:8,overlap:16,facingWidth:65,collarFall:70,collarPoint:28,allowance:10,hemAllowance:25}
const labels={
  back:'Спинка',front_left:'Левая полочка',front_right:'Правая полочка',
  sleeve:'Рукав',facing_left:'Левый подборт',facing_right:'Правый подборт',
  collar_upper:'Верхний воротник',collar_lower:'Нижний воротник'
}
const mirror=pts=>pts.map(([x,y])=>[-x,y])
const rev=pts=>[...pts].reverse()
const cat=(...paths)=>paths.flatMap((p,i)=>i?p.slice(1):p)
const n=(x,key,lo,hi)=>{if(!Number.isFinite(x)||x<lo||x>hi)throw Error(key+': допустимый диапазон '+lo+'–'+hi+' мм');return x}
const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
function cubic(a,b,c,d,steps=24){
  return Array.from({length:steps+1},(_,i)=>{
    const t=i/steps,u=1-t;return [0,1].map(k=>u**3*a[k]+3*u*u*t*b[k]+3*u*t*t*c[k]+t**3*d[k])
  })
}
function pointAt(path,d){
  for(let i=1;i<path.length;i++){let l=length(path[i-1],path[i]);if(d<=l)return lerp(path[i-1],path[i],l?d/l:0);d-=l}
  return path.at(-1)
}
function makePanel(id,outline,seams,count,o,grain,note,marks=[],hem=null){
  // Additional hem width is formed before uniform offset. The seam
  // contour remains unchanged; only the cutting contour grows.
  const base=outline.map(p=>hem!==null&&Math.abs(p[1]-hem)<1e-6?[p[0],p[1]+o.hemAllowance-o.allowance]:p)
  return {id,label:labels[id],outline,seams,count,allowance:o.allowance,hemAllowance:hem===null?null:o.hemAllowance,cut:offset(base,o.allowance),grain,note,marks}
}
const mirrored=(seams)=>Object.fromEntries(Object.entries(seams).map(([k,v])=>[k,mirror(v)]))
const join=(a,b)=>({a,b})

// Fit a sampled sleeve cap to the measured armhole arc length with a
// bounded binary search. Both sleeve cap halves use the same armhole.
function sleeveCap(half,target,sleeveLength){
  const curve=h=>cubic([0,0],[half*.55,0],[half,h*.48],[half,h])
  if(target<=half+1)throw Error('Пройма слишком короткая для заданного обхвата рукава; проверьте мерки и прибавки.')
  let lo=0,hi=sleeveLength-35
  if(hi<=0||lineLength(curve(hi))<target)throw Error('Длина рукава недостаточна для рассчитанного оката.')
  for(let i=0;i<60;i++){let mid=(lo+hi)/2;if(lineLength(curve(mid))<target)lo=mid;else hi=mid}
  return curve((lo+hi)/2)
}

// Experimental boxy woven shirt with open front and one-piece camp collar.
// All construction parameters are explicit; no scaling from human presets.
export function draftCamp(m,opts={},intent={}){
  for(const k of Object.keys(campMeasurements))n(m[k],k,1,3000)
  for(const k of Object.keys(opts))if(!(k in campDefaults))throw Error('Неизвестный параметр конструкции: '+k)
  const o={...campDefaults,...opts}
  for(const k of Object.keys(campDefaults))n(o[k],k,k==='dropShoulder'||k==='neckWidthExtra'?0:1,600)
  if(o.hemAllowance<o.allowance)throw Error('Припуск низа должен быть не меньше общего припуска.')
  const w=(Math.max(m.chest,m.waist,m.hips)+o.bodyEase)/4,L=m.backLength
  const shoulder=m.shoulderWidth/2+o.dropShoulder
  const neck=m.neck/6+o.neckWidthExtra
  const depth=m.armholeDepth,drop=m.shoulderDrop
  if(neck>=shoulder-25||drop>=depth-40||depth>=L-50||o.frontNeckDepth>=depth-20||o.backNeckDepth>=depth-20||w<shoulder*.7||w>shoulder*2||o.facingWidth<=o.overlap+15||o.facingWidth>w/2)throw Error('Несовместимые мерки или конструктивные параметры рубашки.')
  const sn=[neck,0],sh=[shoulder,drop],ax=[w,depth],side=[w,L]
  const arm=cubic(sh,[shoulder,drop+(depth-drop)*.65],[w-(w-shoulder)*.45,depth],ax)
  const armLen=lineLength(arm)
  const bneck=cubic([0,o.backNeckDepth],[neck*.56,o.backNeckDepth],[neck*.9,0],sn)
  const fedge=[-o.overlap,o.frontNeckDepth]
  const fneck=cubic(fedge,[neck*.16,o.frontNeckDepth*.92],[neck*.91,o.frontNeckDepth*.26],sn)
  const bHalf=cat(bneck,[sn,sh],arm,[ax,side,[0,L]])
  const back=[...bHalf,...mirror(bHalf.slice(1,-1)).reverse()]
  const bSeams={neck:cat(rev(mirror(bneck)),bneck),shoulderR:[sn,sh],shoulderL:mirror([sn,sh]),armR:arm,armL:mirror(arm),sideR:[ax,side],sideL:mirror([ax,side])}
  const front=cat(fneck,[sn,sh],arm,[ax,side,[-o.overlap,L]])
  const fSeams={neck:fneck,shoulder:[sn,sh],arm,side:[ax,side],opening:[[-o.overlap,L],fedge]}
  const facingTop=[neck+Math.min(o.facingWidth*.48,(shoulder-neck)*.6),drop*Math.min(o.facingWidth*.48,(shoulder-neck)*.6)/(shoulder-neck)]
  const facing=cat(fneck,[sn,facingTop],cubic(facingTop,[facingTop[0],o.frontNeckDepth*.6],[o.facingWidth, o.frontNeckDepth*1.1],[o.facingWidth,o.frontNeckDepth*1.3]),[[o.facingWidth,o.frontNeckDepth*1.3],[o.facingWidth,L],[-o.overlap,L]])
  const faceSeams={neck:fneck,opening:fSeams.opening}
  const half=(m.upperArm+o.armEase)/2
  const capR=sleeveCap(half,armLen,m.sleeveLength)
  const capL=mirror(capR),cuff=half*.94
  const sleeve=cat(rev(capL),capR,[capR.at(-1),[cuff,m.sleeveLength],[-cuff,m.sleeveLength]])
  // Ensure the endpoints of the collar's curved sewing edge match the
  // actual neckline. Notches subdivide the edge at both shoulder seams.
  const bLen=lineLength(bSeams.neck),fLen=lineLength(fneck),neckLen=bLen+2*fLen
  const cCurve=x=>cubic([0,0],[x*.33,0],[x*.66,o.collarFall*.25],[x,o.collarFall*.25])
  let lo=0,hi=neckLen/2
  for(let i=0;i<60;i++){const mid=(lo+hi)/2;if(lineLength(cCurve(mid))<neckLen/2)lo=mid;else hi=mid}
  const cHalf=cCurve((lo+hi)/2),cr=cHalf.at(-1),cl=mirror([cr])[0]
  const cNeck=cat(rev(mirror(cHalf)),cHalf)
  const cOuter=[cr,[cr[0]+o.collarPoint,o.collarFall*.8],[cr[0]*.68,o.collarFall],[0,o.collarFall],[-cr[0]*.68,o.collarFall],[cl[0]-o.collarPoint,o.collarFall*.8],cl]
  const collar=[...cNeck,...cOuter.slice(1,-1)]
  const cSeams={neck:cNeck,outer:cOuter}
  const notch=(at,towards,label)=>({a:at,b:lerp(at,towards,Math.min(1,5/Math.max(1,length(at,towards)))),label})
  const frontMarks=[{a:[0,o.frontNeckDepth+8],b:[0,L-8],label:'Центр переда / пуговицы'},notch(pointAt(arm,armLen*.5),[w-40,depth],'Пройма')]
  const collarMarks=[notch(pointAt(cNeck,fLen),[0,o.collarFall],'Плечо'),notch(pointAt(cNeck,fLen+bLen),[0,o.collarFall],'Плечо'),notch([0,0],[0,o.collarFall],'Центр спинки')]
  const panels=[
    makePanel('back',back,bSeams,1,o,[[0,o.backNeckDepth+30],[0,L-35]],'Кроить целую спинку. Долевая — вдоль центра спинки.',[],L),
    makePanel('front_left',front,fSeams,1,o,[[w*.45,o.frontNeckDepth+30],[w*.45,L-35]],'Левая полочка; центр переда и линия застёжки отмечены.',frontMarks,L),
    makePanel('front_right',mirror(front),mirrored(fSeams),1,o,mirror([[w*.45,o.frontNeckDepth+30],[w*.45,L-35]]),'Правая полочка; застёжку разметить при примерке.',frontMarks.map(a=>({...a,a:mirror([a.a])[0],b:mirror([a.b])[0]})),L),
    makePanel('sleeve',sleeve,{capL,capR,underL:[capL.at(-1),[-cuff,m.sleeveLength]],underR:[capR.at(-1),[cuff,m.sleeveLength]]},2,o,[[0,5],[0,m.sleeveLength-20]],'Кроить два зеркально; вершина оката соответствует плечевому шву.',[notch([0,0],[0,20],'Плечо')],m.sleeveLength),
    makePanel('facing_left',facing,faceSeams,1,o,[[o.facingWidth*.45,o.frontNeckDepth+40],[o.facingWidth*.45,L-30]],'Подборт левой полочки; совместить с горловиной и краем застёжки.'),
    makePanel('facing_right',mirror(facing),mirrored(faceSeams),1,o,mirror([[o.facingWidth*.45,o.frontNeckDepth+40],[o.facingWidth*.45,L-30]]),'Подборт правой полочки.'),
    makePanel('collar_upper',collar,cSeams,1,o,[[0,8],[0,o.collarFall-8]],'Одна деталь верхнего воротника без стойки; отметки плеч и центра спинки.',collarMarks),
    makePanel('collar_lower',collar,cSeams,1,o,[[0,8],[0,o.collarFall-8]],'Одна деталь нижнего воротника; поправку на перекант уточнить по ткани.',collarMarks)
  ]
  const joins=[
    join(['back.shoulderL'],['front_right.shoulder']),join(['back.shoulderR'],['front_left.shoulder']),
    join(['back.sideL'],['front_right.side']),join(['back.sideR'],['front_left.side']),
    join(['back.armL'],['sleeve.capL']),join(['front_right.arm'],['sleeve.capR']),
    join(['back.armR'],['sleeve.capL']),join(['front_left.arm'],['sleeve.capR']),join(['sleeve.underL'],['sleeve.underR']),
    join(['front_left.opening'],['facing_left.opening']),join(['front_right.opening'],['facing_right.opening']),
    join(['front_left.neck'],['facing_left.neck']),join(['front_right.neck'],['facing_right.neck']),
    join(['back.neck','front_left.neck','front_right.neck'],['collar_upper.neck']),
    join(['back.neck','front_left.neck','front_right.neck'],['collar_lower.neck']),join(['collar_upper.outer'],['collar_lower.outer'])
  ]
  return {schema:'pattern-mcp/v1',design:'camp-shirt',units:'mm',measurements:m,options:o,intent,panels,joins,
    derived:{finishedTorso:w*4,armholeLength:armLen,necklineLength:neckLen,finishedSleeve:m.upperArm+o.armEase},
    warnings:['Экспериментальная конструкция свободной рубашки без стойки, не прошедшая физическую примерку.',
    'Перед и спинка имеют одну форму проймы; модель не учитывает вытачки, асимметрию и индивидуальный баланс.',
    'Поправку на перекант воротника, положение пуговиц, усадку и материал уточнить на макете.']}
}
