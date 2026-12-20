import {campDefaults,campMeasurements,draftCamp} from './camp.js'
import {draftToy,toyDefaults,toyMeasurements} from './model.js'
const names={neck:'Обхват шеи',chest:'Обхват груди',waist:'Обхват талии',belly:'Обхват живота',backLength:'Длина спинки',frontLength:'Длина переда',shoulderWidth:'Ширина плеч',upperArm:'Обхват руки',sleeveLength:'Длина рукава'}
export function getDesignSpec(design){
  if(design==='camp-shirt')return {design,label:'Гавайская рубашка, свободная посадка',measurements:campMeasurements,options:campDefaults,units:'mm',status:'experimental'}
  if(design==='toy-drop-shoulder')return {design,label:'Пробная рубашка для игрушки',measurements:Object.fromEntries(toyMeasurements.map(k=>[k,names[k]])),options:toyDefaults,units:'mm',status:'experimental'}
  throw Error('Конструкция не поддерживается: '+design)
}
export function prepareBrief(brief){
  const spec=getDesignSpec(brief.design)
  const m=brief.measurements||{},options=brief.options||{}
  const missing=Object.entries(spec.measurements).filter(([k])=>!Number.isFinite(m[k])||m[k]<=0).map(([key,label])=>({key,label,unit:'мм'}))
  const unsupported=Object.keys(options).filter(k=>!(k in spec.options))
  return {ready:!missing.length&&!unsupported.length,design:spec.design,label:spec.label,missing,unsupported,measurements:m,options:{...spec.options,...options},intent:brief.intent||{},warning:'Пожелания к цвету и ткани сохранены; конструктивные параметры и мерки нужно подтвердить отдельно.'}
}
export function draftBrief(brief){
  const p=prepareBrief(brief)
  if(!p.ready)throw Error('Задание не готово: '+JSON.stringify({missing:p.missing,unsupported:p.unsupported}))
  return p.design==='camp-shirt'?draftCamp(p.measurements,p.options,p.intent):{...draftToy(p.measurements,p.options),intent:p.intent}
}
