#!/usr/bin/env node
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import {z} from 'zod'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import {draftToy,checkPattern,toyMeasurements,toyDefaults} from './model.js'
import {exportPattern} from './export.js'
import {simonSpec,draftSimon} from './freesewing.js'
import {getDesignSpec,prepareBrief,draftBrief} from './brief.js'
import {estimateFabric} from './layout.js'

const server=new McpServer({name:'pattern-mcp',version:'0.2.0'})
const measurementSchema=z.object(Object.fromEntries(toyMeasurements.map(k=>[k,z.number().positive().max(3000)])))
const optionSchema=z.object(Object.fromEntries(Object.keys(toyDefaults).map(k=>[k,z.number().positive().max(3000).optional()]))).optional()
const modelSchema=z.record(z.unknown())
const reply=x=>({content:[{type:'text',text:JSON.stringify(x,null,2)}]})
const safe=fn=>async args=>{try{return reply(await fn(args))}catch(e){return {isError:true,content:[{type:'text',text:String(e.message||e)}]}}}
server.registerTool('list_patterns',{description:'Перечень доступных конструкций одежды',inputSchema:{}},safe(()=>[{id:'toy-drop-shoulder',status:'experimental',description:'Straight-edge drop shoulder toy shirt with collar band'},{id:'simon',status:'upstream FreeSewing adapter',description:'Рубашка FreeSewing с коротким рукавом и воротником на стойке'},{id:'camp-shirt',status:'experimental',description:'Свободная гавайская рубашка с отложным воротником без стойки'}]))
server.registerTool('get_required_measurements',{description:'Необходимые мерки и параметры пробной рубашки для игрушки в мм',inputSchema:{}},safe(()=>({units:'mm',measurements:toyMeasurements,options:toyDefaults})))
server.registerTool('draft_pattern',{description:'Построить пробную рубашку для игрушки по меркам в мм; не угадывать отсутствующие мерки.',inputSchema:{measurements:measurementSchema,options:optionSchema}},safe(({measurements,options})=>draftToy(measurements,options)))
server.registerTool('inspect_pattern',{description:'Посмотреть детали, количество при раскрое, сопряжения и предупреждения',inputSchema:{model:modelSchema}},safe(({model})=>({design:model.design,units:model.units,panels:model.panels.map(p=>({id:p.id,count:p.count,seams:Object.keys(p.seams),allowance:p.allowance})),warnings:model.warnings})))
server.registerTool('check_pattern',{description:'Проверить заданные сопряжения швов и контуры, но не физическую посадку',inputSchema:{model:modelSchema}},safe(({model})=>checkPattern(model)))
server.registerTool('export_pattern',{description:'Выпустить проверенную модель в JSON, SVG, DXF, PDF; для camp-shirt также PDF А4.',inputSchema:{model:modelSchema}},safe(async({model})=>{
  const base=process.env.PATTERN_OUTPUT_DIR||path.join(os.tmpdir(),'pattern-mcp')
  await fs.mkdir(base,{recursive:true})
  const dir=await fs.mkdtemp(path.join(base,'draft-'))
  return {directory:dir,files:await exportPattern(model,dir)}
}))
server.registerTool('get_simon_spec',{description:'Мерки и параметры рубашки FreeSewing Simon',inputSchema:{}},safe(()=>simonSpec()))
server.registerTool('draft_simon',{description:'Построить рубашку FreeSewing с коротким рукавом и обычным воротником, выпустить SVG и параметры.',inputSchema:{measurements:z.record(z.number()),options:z.record(z.union([z.number(),z.string()])).optional(),allowance:z.number().min(0).max(50).optional(),intent:z.object({color:z.string().optional(),print:z.string().optional(),fabric:z.string().optional(),style:z.string().optional()}).optional()}},safe(async({measurements,options,allowance,intent})=>{
  const result=draftSimon(measurements,options,allowance)
  const base=process.env.PATTERN_OUTPUT_DIR||path.join(os.tmpdir(),'pattern-mcp')
  await fs.mkdir(base,{recursive:true});const dir=await fs.mkdtemp(path.join(base,'simon-'))
  await fs.writeFile(path.join(dir,'pattern.svg'),result.svg)
  await fs.writeFile(path.join(dir,'settings.json'),JSON.stringify({...result.settings,intent,issues:result.issues,warning:result.warning},null,2))
  return {directory:dir,svg:path.join(dir,'pattern.svg'),issues:result.issues,warning:result.warning}
}))
const briefSchema=z.object({design:z.enum(['camp-shirt','toy-drop-shoulder']),measurements:z.record(z.number()).optional(),options:z.record(z.number()).optional(),intent:z.record(z.unknown()).optional()})
server.registerTool('get_design_spec',{description:'Русские названия мерок и параметры выбранной конструкции',inputSchema:{design:z.enum(['camp-shirt','toy-drop-shoulder'])}},safe(({design})=>getDesignSpec(design)))
server.registerTool('prepare_brief',{description:'Проверить готовность задания и запросить только отсутствующие мерки; сохранить цвет, фасон и ткань.',inputSchema:{brief:briefSchema}},safe(({brief})=>prepareBrief(brief)))
server.registerTool('draft_from_brief',{description:'Построить модель из подтверждённого задания (мерки в мм).',inputSchema:{brief:briefSchema}},safe(({brief})=>draftBrief(brief)))
server.registerTool('estimate_fabric',{description:'Консервативно оценить расход ткани по ширине, долевой, припускам и усадке; не оптимизирует рисунок.',inputSchema:{model:modelSchema,width:z.number().positive(),options:z.object({edge:z.number().nonnegative().optional(),gap:z.number().nonnegative().optional(),lengthShrinkPct:z.number().nonnegative().optional(),repeat:z.number().nonnegative().optional()}).optional()}},safe(({model,width,options})=>estimateFabric(model,width,options)))
await server.connect(new StdioServerTransport())
