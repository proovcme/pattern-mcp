import {createInterface} from 'node:readline'
import fs from 'node:fs/promises'
import path from 'node:path'
import {getDesignSpec,draftBrief} from './brief.js'
import {checkPattern} from './model.js'
import {exportPattern} from './export.js'
import {estimateFabric} from './layout.js'

const rl=createInterface({input:process.stdin,output:process.stdout,terminal:!!process.stdin.isTTY})
const lines=rl[Symbol.asyncIterator]()
async function ask(question){
  process.stdout.write(question+' ')
  const line=await lines.next()
  if(line.done)throw Error('Ввод прерван.')
  return line.value.trim()
}
async function number(question,{optional=false}={}){
  for(;;){
    const value=await ask(question+(optional?' (Enter — пропустить)':'')+':')
    if(optional&&!value)return null
    const n=Number(value.replace(',','.'))
    if(value&&Number.isFinite(n)&&n>0)return n
    console.log('Введите число больше нуля, например 45,5.')
  }
}
try {
  console.log('Pattern MCP — создание пробной выкройки\nВсе мерки вводятся в сантиметрах.\n1 — гавайская рубашка для человека\n2 — рубашка для игрушки')
  let choice=await ask('Выберите 1 или 2:')
  while(!['1','2'].includes(choice))choice=await ask('Введите 1 или 2:')
  const design=choice==='1'?'camp-shirt':'toy-drop-shoulder',spec=getDesignSpec(design)
  const intent={color:await ask('Цвет ткани (необязательно):'),print:await ask('Рисунок ткани (необязательно):'),fabric:await ask('Материал (например, хлопок, не тянется):')}
  const measurements={}
  for(const [key,label] of Object.entries(spec.measurements))measurements[key]=(await number(label+', см'))*10
  const options={}
  if(design==='camp-shirt'){
    const ease=await number('Прибавка по корпусу, см (по умолчанию 16)',{optional:true});if(ease!==null)options.bodyEase=ease*10
  }else{
    const ease=await number('Прибавка по корпусу, см (по умолчанию 1,5)',{optional:true});if(ease!==null)options.ease=ease*10
  }
  const allowance=await number('Припуск на шов, см (по умолчанию '+(design==='camp-shirt'?'1':'0,4')+')',{optional:true})
  if(allowance!==null)options.allowance=allowance*10
  const fabricWidth=design==='camp-shirt'?await number('Ширина ткани, см для оценки расхода',{optional:true}):null
  console.log('\nМерки (см):')
  for(const [key,label] of Object.entries(spec.measurements))console.log('  '+label+': '+measurements[key]/10)
  console.log('Прибавки и конструктивные параметры: '+JSON.stringify({...spec.options,...options})+' (мм)')
  const confirm=(await ask('Построить экспериментальную выкройку по этим меркам? (да/нет):')).toLowerCase()
  if(!['да','д','yes','y'].includes(confirm)){console.log('Построение отменено.');process.exitCode=0}
  else{
    const brief={design,intent,measurements,options}
    const model=draftBrief(brief),report=checkPattern(model)
    if(!report.pass)throw Error('Геометрическая проверка не пройдена. Уточните мерки.')
    const base=path.resolve('local-patterns');await fs.mkdir(base,{recursive:true})
    const dir=await fs.mkdtemp(path.join(base,design+'-'))
    await exportPattern(model,dir)
    await fs.writeFile(path.join(dir,'brief.json'),JSON.stringify(brief,null,2))
    if(fabricWidth!==null){
      try{const estimate=estimateFabric(model,fabricWidth*10);console.log('Расчётный расход ткани: '+(estimate.purchaseLength/1000).toFixed(2)+' м (без запаса на пробник и совмещение рисунка).');await fs.writeFile(path.join(dir,'fabric.json'),JSON.stringify(estimate,null,2))}
      catch(error){console.log('Расход ткани не рассчитан: '+error.message)}
    }
    console.log('Готово: '+dir)
    console.log('Откройте '+path.join(dir,design==='camp-shirt'?'pattern-a4.pdf':'pattern.pdf')+' и печатайте 100%. Сначала проверьте контрольные 20 мм. Требуется пошив пробного макета.')
  }
}catch(e){console.error('Не удалось построить выкройку: '+e.message);process.exitCode=1}
finally{rl.close()}
