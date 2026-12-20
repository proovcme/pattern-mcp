import {checkPattern} from './model.js'
const bounds=pts=>({minX:Math.min(...pts.map(p=>p[0])),maxX:Math.max(...pts.map(p=>p[0])),minY:Math.min(...pts.map(p=>p[1])),maxY:Math.max(...pts.map(p=>p[1]))})
// Conservative shelf packing on usable fabric width, with grain parallel to length.
// No rotation, no interlocking, no matching checks; each cut copy is counted.
export function estimateFabric(model,width,{edge=10,gap=5,lengthShrinkPct=0,repeat=0}={}){
  if(model.design!=='camp-shirt')throw Error('Раскладка реализована только для camp-shirt.')
  if(!checkPattern(model).pass)throw Error('Сначала исправьте геометрию лекал.')
  for(const [k,v] of Object.entries({width,edge,gap,lengthShrinkPct,repeat}))if(!Number.isFinite(v)||v<0)throw Error('Некорректный параметр: '+k)
  if(lengthShrinkPct>=100||width<=2*edge||width>10000||repeat>1000)throw Error('Некорректная ширина, усадка или раппорт.')
  const usable=width-2*edge,parts=[]
  for(const p of model.panels){
    if(Math.abs(p.grain[1][0]-p.grain[0][0])>1e-6)throw Error('Долевая не вертикальна: '+p.id)
    const b=bounds(p.cut),w=b.maxX-b.minX,h=b.maxY-b.minY
    if(!Number.isInteger(p.count)||p.count<1||p.count>20||w>usable)throw Error('Деталь не помещается на ткани: '+p.id)
    for(let i=0;i<p.count;i++)parts.push({id:p.id,copy:i+1,w,h,mirror:p.count===2&&i===1})
  }
  parts.sort((a,b)=>b.h-a.h||b.w-a.w)
  const rows=[];const positions=[]
  for(const part of parts){
    let r=rows.find(x=>x.used+gap+part.w<=usable)
    if(!r){const prev=rows.at(-1),start=prev?prev.y+prev.h+gap:edge;const y=repeat?Math.ceil(start/repeat)*repeat:start;r={y,h:part.h,used:0};rows.push(r)}
    const x=edge+r.used+(r.used?gap:0);r.used=x-edge+part.w
    positions.push({...part,x,y:r.y})
  }
  let net=rows.at(-1).y+rows.at(-1).h+edge
  const buy=net/(1-lengthShrinkPct/100)
  return {units:'mm',fabricWidth:width,usableWidth:usable,length:Math.ceil(net),purchaseLength:Math.ceil(buy),positions,method:'Прямоугольная консервативная раскладка; долевая вдоль рулона, без поворота.',warnings:['Раппорт влияет на начало рядов, но не обеспечивает совмещение рисунка по швам.','Не учитывает дефекты ткани, усадку по ширине, ворс, дополнительную ткань для пробника или оптимизацию взаимного вложения.']}
}
