import http from 'node:http'
import fs from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {randomUUID} from 'node:crypto'
import {spawn} from 'node:child_process'
import {getDesignSpec,draftBrief} from './brief.js'
import {checkPattern} from './model.js'
import {exportPattern} from './export.js'
import {estimateFabric} from './layout.js'

const root=fileURLToPath(new URL('../',import.meta.url))
const designs=['camp-shirt','toy-drop-shoulder']
const staticFiles={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','application/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8']}
const downloadable={'pattern.pdf':'application/pdf','pattern-a4.pdf':'application/pdf','pattern.svg':'image/svg+xml','pattern.dxf':'application/dxf','pattern.json':'application/json','checks.json':'application/json','brief.json':'application/json','fabric.json':'application/json'}
const response=(res,status,type,body,extra={})=>{
  res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",...extra})
  res.end(body)
}
const json=(res,status,obj)=>response(res,status,'application/json; charset=utf-8',JSON.stringify(obj))
async function readJson(req){
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw Error('Ожидается запрос JSON.')
  let size=0,chunks=[]
  for await(const chunk of req){size+=chunk.length;if(size>65536)throw Error('Слишком большой запрос.');chunks.push(chunk)}
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw Error('Некорректный JSON.')}
}
function normalize(input){
  if(!input||typeof input!=='object'||!designs.includes(input.design))throw Error('Выберите конструкцию.')
  const spec=getDesignSpec(input.design),measurements={},options={},intent={}
  for(const key of Object.keys(spec.measurements)){
    const value=input.measurements?.[key]
    if(typeof value!=='number'||!Number.isFinite(value)||value<=0||value>3000)throw Error('Проверьте мерку: '+spec.measurements[key])
    measurements[key]=value
  }
  for(const [key,value] of Object.entries(input.options||{})){
    if(!Object.hasOwn(spec.options,key)||typeof value!=='number'||!Number.isFinite(value)||value<0||value>3000)throw Error('Проверьте параметр конструкции: '+key)
    options[key]=value
  }
  for(const key of ['color','print','fabric','style']){
    const value=input.intent?.[key]
    if(value!==undefined){if(typeof value!=='string'||value.length>500)throw Error('Слишком длинное описание.');intent[key]=value.trim()}
  }
  if(input.fabricWidth!==undefined&&input.fabricWidth!==null&&(!Number.isFinite(input.fabricWidth)||input.fabricWidth<=0||input.fabricWidth>10000))throw Error('Проверьте ширину ткани.')
  return {brief:{design:input.design,measurements,options,intent},fabricWidth:input.fabricWidth}
}

export function createWebServer({outputDir=path.join(root,'local-patterns')}={}){
  return http.createServer(async(req,res)=>{
    // Only the loopback host is accepted. No CORS; forbid cross-site POSTs.
    const host=req.headers.host||''
    if(!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(host))return json(res,403,{error:'Локальный интерфейс доступен только на этом компьютере.'})
    const origin=req.headers.origin
    if(origin&&origin!=='http://'+host)return json(res,403,{error:'Запрос с другого сайта запрещён.'})
    try{
      const url=new URL(req.url,'http://'+host)
      if(req.method==='GET'&&Object.hasOwn(staticFiles,url.pathname)){
        const [file,type]=staticFiles[url.pathname]
        return response(res,200,type,await fs.readFile(path.join(root,'web',file)))
      }
      if(req.method==='GET'&&url.pathname==='/api/designs'){
        const specs=await Promise.all(designs.map(async design=>{
          const file=design==='camp-shirt'?'camp-shirt.json':'toy-shirt.json'
          const sample=JSON.parse(await fs.readFile(path.join(root,'examples',file),'utf8'))
          return {...getDesignSpec(design),sample:{...sample,design}}
        }))
        return json(res,200,{designs:specs})
      }
      if(req.method==='POST'&&url.pathname==='/api/draft'){
        const {brief,fabricWidth}=normalize(await readJson(req))
        const model=draftBrief(brief),report=checkPattern(model)
        if(!report.pass)return json(res,422,{error:'Геометрическая проверка не пройдена. Уточните мерки и параметры.',report})
        let fabric=null,fabricError=null
        if(brief.design==='camp-shirt'&&fabricWidth){
          try{fabric=estimateFabric(model,fabricWidth)}catch(error){fabricError=error.message}
        }
        const id=randomUUID(),dir=path.join(outputDir,'web-'+id)
        const paths=await exportPattern(model,dir)
        await fs.writeFile(path.join(dir,'brief.json'),JSON.stringify(brief,null,2))
        if(fabric)await fs.writeFile(path.join(dir,'fabric.json'),JSON.stringify(fabric,null,2))
        const files=[...paths.map(p=>path.basename(p)),'brief.json',...(fabric?['fabric.json']:[])].map(name=>({name,url:'/files/'+id+'/'+name}))
        return json(res,200,{id,model,report,fabric,fabricError,files})
      }
      const match=url.pathname.match(/^\/files\/([a-f0-9-]{36})\/([a-z0-9.-]+)$/)
      if(req.method==='GET'&&match&&Object.hasOwn(downloadable,match[2])){
        try{return response(res,200,downloadable[match[2]],await fs.readFile(path.join(outputDir,'web-'+match[1],match[2])),{'Content-Disposition':'attachment; filename="'+match[2]+'"'})}
        catch{return json(res,404,{error:'Файл не найден.'})}
      }
      return json(res,404,{error:'Страница не найдена.'})
    }catch(error){return json(res,400,{error:error.message||'Не удалось выполнить запрос.'})}
  })
}
function launch(url){
  const cmd=process.platform==='darwin'?'open':process.platform==='win32'?'rundll32':'xdg-open'
  const args=process.platform==='win32'?['url.dll,FileProtocolHandler',url]:[url]
  const child=spawn(cmd,args,{stdio:'ignore',detached:true});child.on('error',()=>{});child.unref()
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
  const portArg=process.argv.find(x=>x.startsWith('--port='))
  const port=portArg?Number(portArg.split('=')[1]):8765
  const server=createWebServer()
  server.on('error',e=>{console.error('Не удалось запустить приложение: '+e.message);process.exitCode=1})
  server.listen(port,'127.0.0.1',()=>{
    const url='http://127.0.0.1:'+server.address().port
    console.log('Pattern MCP: '+url+'\nНе закрывайте это окно во время работы. Ctrl+C — завершить.')
    if(!process.argv.includes('--no-open'))launch(url)
  })
}
