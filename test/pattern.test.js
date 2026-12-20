import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {draftToy,checkPattern} from '../src/model.js'
import {exportPattern} from '../src/export.js'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
const sample=JSON.parse(await fs.readFile(new URL('../examples/toy-shirt.json',import.meta.url)))
test('all ten declared joins and all rings pass',()=>{
  const model=draftToy(sample.measurements,sample.options),report=checkPattern(model)
  assert.equal(model.panels.length,5);assert.equal(report.seams.length,10);assert.ok(report.pass)
  assert.ok(report.rings.every(r=>r.pass))
  assert.equal(model.panels.find(p=>p.id==='sleeve').count,2)
})
test('measure change rebuilds outlines and preserves declared joins',()=>{
  const original=draftToy(sample.measurements,sample.options)
  const model=draftToy({...sample.measurements,belly:155},sample.options)
  assert.notDeepEqual(original.panels[0].outline,model.panels[0].outline)
  assert.ok(checkPattern(model).pass)
})
test('invalid input and altered seam are caught',()=>{
  assert.throws(()=>draftToy({...sample.measurements,chest:0},sample.options))
  assert.throws(()=>draftToy({...sample.measurements,upperArm:200},sample.options))
  const model=draftToy(sample.measurements,sample.options)
  model.panels[1].seams.shoulder[1][0]+=3
  assert.equal(checkPattern(model).pass,false)
})
test('exports five real files with unit metadata',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'pattern-test-'))
  const files=await exportPattern(draftToy(sample.measurements,sample.options),dir)
  assert.equal(files.length,5)
  assert.match(await fs.readFile(files[2],'utf8'),/width="[\d.]+mm"/)
  assert.match(await fs.readFile(files[3],'utf8'),/\$INSUNITS\n70\n4/)
  assert.match((await fs.readFile(files[4])).subarray(0,8).toString(),/%PDF-/)
})
test('real MCP stdio handshake and tool call',async()=>{
  const client=new Client({name:'pattern-test',version:'1.0.0'})
  const transport=new StdioClientTransport({command:process.execPath,args:[new URL('../src/server.js',import.meta.url).pathname]})
  try{
    await client.connect(transport)
    const tools=await client.listTools()
    assert.ok(tools.tools.some(t=>t.name==='draft_pattern'))
    const drafted=await client.callTool({name:'draft_pattern',arguments:sample})
    assert.equal(drafted.isError,undefined)
    const model=JSON.parse(drafted.content[0].text)
    const checked=await client.callTool({name:'check_pattern',arguments:{model}})
    assert.ok(JSON.parse(checked.content[0].text).pass)
    const brief=await client.callTool({name:'prepare_brief',arguments:{brief:{design:'camp-shirt',intent:{color:'синий'}}}})
    assert.equal(JSON.parse(brief.content[0].text).missing.length,10)
    const b=JSON.parse(await fs.readFile(new URL('../examples/camp-shirt.json',import.meta.url)))
    const camp=await client.callTool({name:'draft_from_brief',arguments:{brief:b}})
    assert.ok(checkPattern(JSON.parse(camp.content[0].text)).pass)
  }finally{await client.close()}
})
test('FreeSewing adult short sleeve draft returns real SVG',async()=>{
  const {simonSpec,draftSimon}=await import('../src/freesewing.js')
  const {cisMaleAdult40}=await import('@freesewing/models')
  assert.ok(simonSpec().required.includes('chest'))
  const result=draftSimon(cisMaleAdult40,{chestEase:.25,waistEase:.25,hipsEase:.25})
  assert.ok(result.svg.length>10000)
  assert.equal(result.settings.options.sleeveStyle,'short')
})

test('camp shirt: curved cap, two collars, facings and 16 declared joins',async()=>{
  const {draftCamp}=await import('../src/camp.js')
  const b=JSON.parse(await fs.readFile(new URL('../examples/camp-shirt.json',import.meta.url)))
  const model=draftCamp(b.measurements,b.options,b.intent)
  const report=checkPattern(model)
  assert.equal(model.panels.length,8);assert.equal(report.seams.length,16);assert.ok(report.pass)
  assert.equal(model.derived.finishedTorso,1200)
  assert.ok(report.seams.every(s=>s.delta<0.01))
  assert.ok(model.panels.find(p=>p.id==='sleeve').outline.length>45)
  const changed=draftCamp({...b.measurements,chest:1120,upperArm:360},b.options,b.intent)
  assert.ok(checkPattern(changed).pass);assert.notDeepEqual(model.panels[0].outline,changed.panels[0].outline)
})
test('brief lists missing measures in Russian without inventing them',async()=>{
  const {prepareBrief,draftBrief}=await import('../src/brief.js')
  const b={design:'camp-shirt',intent:{color:'красный'},measurements:{chest:1040}}
  const p=prepareBrief(b);assert.equal(p.ready,false);assert.equal(p.missing.length,9)
  assert.equal(p.missing[0].label,'Обхват шеи');assert.equal(p.intent.color,'красный')
  assert.throws(()=>draftBrief(b))
})
test('camp fabric estimate respects width and cut quantities without overlaps',async()=>{
  const {draftBrief}=await import('../src/brief.js')
  const {estimateFabric}=await import('../src/layout.js')
  const b=JSON.parse(await fs.readFile(new URL('../examples/camp-shirt.json',import.meta.url)))
  const model=draftBrief(b), f=estimateFabric(model,1400,{lengthShrinkPct:3})
  assert.equal(f.positions.length,9);assert.ok(f.purchaseLength>f.length)
  for(const a of f.positions){assert.ok(a.x>=10&&a.x+a.w<=1390);for(const b of f.positions){if(a===b)continue;assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y)}}
  assert.throws(()=>estimateFabric(model,500))
})
test('camp exports A4 tiled PDF plus full-size drawings',async()=>{
  const {draftBrief}=await import('../src/brief.js')
  const b=JSON.parse(await fs.readFile(new URL('../examples/camp-shirt.json',import.meta.url)))
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'pattern-camp-test-'))
  const files=await exportPattern(draftBrief(b),dir)
  assert.equal(files.length,6);assert.ok(files.at(-1).endsWith('pattern-a4.pdf'))
  assert.match((await fs.readFile(files.at(-1))).subarray(0,8).toString(),/%PDF-/)
})
test('Russian interactive wizard creates local pattern without editing JSON',async()=>{
  const {spawnSync}=await import('node:child_process')
  const cwd=await fs.mkdtemp(path.join(os.tmpdir(),'pattern-wizard-'))
  const script=new URL('../src/wizard.js',import.meta.url).pathname
  const input='1\nкремовый\nлистья\nхлопок\n39\n104\n90\n104\n45\n72\n34\n24\n25\n3,5\n\n\n140\nда\n'
  const r=spawnSync(process.execPath,[script],{cwd,input,encoding:'utf8',timeout:20000})
  assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/Готово:/)
  const base=path.join(cwd,'local-patterns')
  const dirs=await fs.readdir(base);assert.equal(dirs.length,1)
  const files=await fs.readdir(path.join(base,dirs[0]))
  assert.ok(files.includes('pattern-a4.pdf'));assert.ok(files.includes('fabric.json'))
  const brief=JSON.parse(await fs.readFile(path.join(base,dirs[0],'brief.json'),'utf8'))
  assert.equal(brief.measurements.shoulderDrop,35);assert.equal(brief.intent.color,'кремовый')
})

test('local web app serves both designs, generates downloadable PDF and rejects cross-site requests',async()=>{
  const {createWebServer}=await import('../src/web.js')
  const outputDir=await fs.mkdtemp(path.join(os.tmpdir(),'pattern-web-test-'))
  const server=createWebServer({outputDir})
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)})
  try{
    const base='http://127.0.0.1:'+server.address().port
    const index=await fetch(base);assert.equal(index.status,200);assert.match(await index.text(),/Выкройка по вашим меркам/)
    assert.equal((await fetch(base+'/app.js')).status,200)
    const catalog=await (await fetch(base+'/api/designs')).json()
    assert.equal(catalog.designs.length,2)
    for(const s of catalog.designs){
      const res=await fetch(base+'/api/draft',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...s.sample,design:s.design,fabricWidth:1400})})
      assert.equal(res.status,200,await res.clone().text())
      const d=await res.json();assert.ok(d.report.pass)
      const pdf=d.files.find(f=>f.name===(s.design==='camp-shirt'?'pattern-a4.pdf':'pattern.pdf'))
      const downloaded=await fetch(base+pdf.url);assert.equal(downloaded.status,200);assert.equal(downloaded.headers.get('content-type'),'application/pdf')
      assert.equal(Buffer.from(await downloaded.arrayBuffer()).subarray(0,5).toString(),'%PDF-')
    }
    const blocked=await fetch(base+'/api/draft',{method:'POST',headers:{'Content-Type':'application/json','Origin':'https://example.com'},body:'{}'})
    assert.equal(blocked.status,403)
    const invalid=await fetch(base+'/api/draft',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({design:'camp-shirt'})})
    assert.equal(invalid.status,400)
    assert.equal((await fetch(base+'/files/not-real/pattern.pdf')).status,404)
  }finally{await new Promise(resolve=>server.close(resolve))}
})
