const $=id=>document.getElementById(id)
const form=$('form'),svgNS='http://www.w3.org/2000/svg'
const labels={neck:'Обхват шеи',chest:'Обхват груди',waist:'Обхват талии',hips:'Обхват бёдер',belly:'Обхват живота',shoulderWidth:'Ширина плеч',backLength:'Длина изделия по спинке',frontLength:'Длина переда',upperArm:'Обхват плеча / руки',sleeveLength:'Длина рукава',armholeDepth:'Глубина проймы',shoulderDrop:'Понижение плеча'}
const optionLabels={bodyEase:'Прибавка по корпусу',armEase:'Прибавка по рукаву',ease:'Прибавка по корпусу',allowance:'Припуск на шов',hemAllowance:'Припуск на низ',dropShoulder:'Спуск плеча',frontNeckDepth:'Глубина горловины переда',collarFall:'Отлёт воротника'}
const pieceLabels={back:'Спинка',front_left:'Левая полочка',front_right:'Правая полочка',sleeve:'Рукав',collar_band:'Воротник (полоса)'}
const fileLabels={'pattern-a4.pdf':'PDF А4','pattern.pdf':'PDF 1:1','pattern.svg':'SVG','pattern.dxf':'DXF','pattern.json':'Модель JSON','checks.json':'Отчёт проверки','brief.json':'Задание','fabric.json':'Расход ткани'}
let specs={},design='camp-shirt',last=null,busy=false,revision=0
const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e}
function setStatus(text,cls=''){const e=$('state');e.className='status '+cls;e.replaceChildren(make('i'),document.createTextNode(text))}
function setError(text=''){$('error').hidden=!text;$('error').textContent=text}
function field(key,title,unit='см',value='',full=''){
  const label=make('label'),name=make('span','',title),input=make('input')
  input.type='number';input.min=key==='dropShoulder'?'0':'0.01';input.max='300';input.step='any';input.value=value;input.dataset.key=key;input.required=true
  input.placeholder=unit;input.title=full||title
  label.append(name,input)
  return label
}
function resetResult(){
  last=null;$('results').hidden=true
  const empty=make('div','empty')
  empty.append(make('div','empty-mark','⌑'),make('h3','','Здесь появятся лекала'),make('p','','Введите свои мерки или загрузите пример.'))
  const btn=make('button','secondary','Посмотреть пример');btn.type='button';btn.addEventListener('click',()=>loadSample());empty.append(btn)
  $('canvas').replaceChildren(empty);$('preview-caption').textContent='Предварительный просмотр деталей изделия';setStatus('Ожидание мерок')
}
function renderFields(){
  const spec=specs[design];if(!spec)return
  $('measurements').replaceChildren(...Object.entries(spec.measurements).map(([key,title])=>field(key,labels[key]||title,'см','',title)))
  const keys=design==='camp-shirt'?['bodyEase','armEase','allowance','hemAllowance','dropShoulder','frontNeckDepth','collarFall']:['ease','allowance']
  $('options').replaceChildren(...keys.map(k=>field(k,optionLabels[k]||k,'см',spec.options[k]/10)))
  $('width-field').hidden=design!=='camp-shirt'
  for(const btn of document.querySelectorAll('.design')) {
    const active=btn.dataset.design===design;btn.classList.toggle('active',active);btn.setAttribute('aria-pressed',String(active))
  }
}
function selectDesign(next){
  if(busy||!specs[next]||next===design)return
  design=next;revision++;renderFields();resetResult();setError()
}
function capture(){
  const measurements={},options={}
  for(const input of $('measurements').querySelectorAll('input'))measurements[input.dataset.key]=Number(input.value)*10
  for(const input of $('options').querySelectorAll('input'))options[input.dataset.key]=Number(input.value)*10
  const width=$('fabric-width').value
  return {design,measurements,options,intent:{color:$('color').value,print:$('print').value,fabric:$('fabric').value,style:specs[design].label},fabricWidth:design==='camp-shirt'&&width?Number(width)*10:null}
}
function loadSample(){
  if(!specs[design]||busy)return
  const data=specs[design].sample
  for(const input of $('measurements').querySelectorAll('input'))input.value=data.measurements[input.dataset.key]/10
  for(const input of $('options').querySelectorAll('input'))input.value=(data.options?.[input.dataset.key]??specs[design].options[input.dataset.key])/10
  $('color').value=data.intent?.color||'Кремовый';$('print').value=data.intent?.print||'Тропические листья';$('fabric').value=data.intent?.fabric||'Неэластичный хлопок';$('fabric-width').value=design==='camp-shirt'?'140':''
  revision++;build()
}
const bounds=pts=>({x:Math.min(...pts.map(p=>p[0])),y:Math.min(...pts.map(p=>p[1])),w:Math.max(...pts.map(p=>p[0]))-Math.min(...pts.map(p=>p[0])),h:Math.max(...pts.map(p=>p[1]))-Math.min(...pts.map(p=>p[1]))})
function svg(tag,attributes){const e=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attributes))e.setAttribute(k,String(v));return e}
function drawPiece(panel,maxW,maxH){
  const b=bounds(panel.cut),pad=Math.max(maxW,maxH)*.04
  const box=svg('svg',{viewBox:[b.x+b.w/2-maxW/2-pad,b.y+b.h/2-maxH/2-pad,maxW+2*pad,maxH+2*pad].join(' '),role:'img','aria-label':panel.label||pieceLabels[panel.id]||panel.id})
  const pts=points=>points.map(p=>p.join(',')).join(' ')
  box.append(svg('polygon',{points:pts(panel.cut),fill:'#edf2e8','fill-opacity':'.96',stroke:'#324c40','stroke-width':'1.4','vector-effect':'non-scaling-stroke','stroke-linejoin':'round'}))
  box.append(svg('polygon',{points:pts(panel.outline),fill:'none',stroke:'#718174','stroke-width':'.9','vector-effect':'non-scaling-stroke','stroke-dasharray':'4 3'}))
  for(const a of [panel.grain,...(panel.marks||[]).map(m=>[m.a,m.b])])box.append(svg('polyline',{points:pts(a),fill:'none',stroke:'#397ea2','stroke-width':'1.1','vector-effect':'non-scaling-stroke'}))
  const piece=make('div','piece');piece.append(box,make('strong','',panel.label||pieceLabels[panel.id]||panel.id),make('small','',`${(b.w/10).toFixed(1)} × ${(b.h/10).toFixed(1)} см · кроить ${panel.count}`))
  return piece
}
function render(data){
  last=data
  const model=data.model, ps=model.panels,bs=ps.map(p=>bounds(p.cut)),maxW=Math.max(...bs.map(b=>b.w)),maxH=Math.max(...bs.map(b=>b.h))
  const board=make('div','board');for(const panel of ps)board.append(drawPiece(panel,maxW,maxH))
  $('canvas').replaceChildren(board);$('preview-caption').textContent='Детали в едином масштабе просмотра · '+specs[model.design].label
  setStatus('Геометрия проверена','ready')
  const rows=[['Сопряжения',data.report.seams.filter(s=>s.pass).length+' / '+data.report.seams.length],['Детали кроя',String(ps.reduce((n,p)=>n+p.count,0))],['Расход ткани',data.fabric?(data.fabric.purchaseLength/1000).toFixed(2)+' м':'—']]
  $('metrics').replaceChildren(...rows.map(([name,value],i)=>{const tile=make('div','metric');tile.append(make('small','',name),make('strong',i===0?'success':'',value));return tile}))
  const primaryName=model.design==='camp-shirt'?'pattern-a4.pdf':'pattern.pdf'
  const sorted=[...data.files].sort((a,b)=>a.name===primaryName?-1:b.name===primaryName?1:0)
  $('downloads').replaceChildren(...sorted.map(f=>{const a=make('a','download '+(f.name===primaryName?'main':''),fileLabels[f.name]||f.name);a.href=f.url;a.download=f.name;return a}))
  $('warnings').replaceChildren(...['Пробная конструкция: физическая посадка не проверена. Сшейте макет перед раскроем основной ткани.',...(data.fabricError?['Расход ткани: '+data.fabricError]:[]),...(data.fabric?['Раскладка консервативная, без совмещения рисунка.']:[]),...model.warnings.filter(w=>!w.includes('макета')&&!w.includes('примерк'))].map(w=>make('p','',w)))
  $('results').hidden=false
}
async function build(){
  if(busy||!form.reportValidity())return
  const at=revision,payload=capture();busy=true;setError();$('build-button').disabled=true;$('build-button').textContent='Построение…';setStatus('Построение…')
  try{
    const response=await fetch('/api/draft',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
    const data=await response.json();if(!response.ok)throw Error(data.error||'Не удалось построить выкройку.')
    render(data)
    if(window.innerWidth<=700&&revision===at)document.querySelector('.right-area').scrollIntoView({behavior:'smooth',block:'start'})
    if(revision!==at){setStatus('Мерки изменены','stale');$('results').hidden=true}
  }catch(error){setError(error.message);setStatus('Требуется уточнение','stale');$('results').hidden=true}
  finally{busy=false;$('build-button').disabled=false;$('build-button').replaceChildren(document.createTextNode('Построить выкройку '),make('span','','→'))}
}
form.addEventListener('submit',e=>{e.preventDefault();build()})
form.addEventListener('input',()=>{revision++;if(last){setStatus('Мерки изменены','stale');$('results').hidden=true}})
for(const button of document.querySelectorAll('.design'))button.addEventListener('click',()=>selectDesign(button.dataset.design))
$('sample-button').addEventListener('click',loadSample)
$('empty-sample').addEventListener('click',loadSample)
try{
  const res=await fetch('/api/designs');if(!res.ok)throw Error('Не удалось загрузить каталог.')
  const data=await res.json();specs=Object.fromEntries(data.designs.map(s=>[s.design,s]));renderFields()
}catch(error){setError(error.message);$('build-button').disabled=true}
