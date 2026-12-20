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

const server=new McpServer({name:'pattern-mcp',version:'0.1.0'})
const measurementSchema=z.object(Object.fromEntries(toyMeasurements.map(k=>[k,z.number().positive().max(3000)])))
const optionSchema=z.object(Object.fromEntries(Object.keys(toyDefaults).map(k=>[k,z.number().positive().max(3000).optional()]))).optional()
const modelSchema=z.record(z.unknown())
const reply=x=>({content:[{type:'text',text:JSON.stringify(x,null,2)}]})
const safe=fn=>async args=>{try{return reply(await fn(args))}catch(e){return {isError:true,content:[{type:'text',text:String(e.message||e)}]}}}
server.registerTool('list_patterns',{description:'List supported parameterized sewing designs',inputSchema:{}},safe(()=>[{id:'toy-drop-shoulder',status:'experimental',description:'Straight-edge drop shoulder toy shirt with collar band'},{id:'simon',status:'upstream FreeSewing adapter',description:'Human button-down shirt, includes short sleeve option; standard collar'}]))
server.registerTool('get_required_measurements',{description:'List required measures (mm) and default options',inputSchema:{}},safe(()=>({units:'mm',measurements:toyMeasurements,options:toyDefaults})))
server.registerTool('draft_pattern',{description:'Build the experimental toy-shirt model. All measures in millimetres; do not infer missing measures silently.',inputSchema:{measurements:measurementSchema,options:optionSchema}},safe(({measurements,options})=>draftToy(measurements,options)))
server.registerTool('inspect_pattern',{description:'Inspect panel count, cut quantity, seam interfaces and warnings',inputSchema:{model:modelSchema}},safe(({model})=>({design:model.design,units:model.units,panels:model.panels.map(p=>({id:p.id,count:p.count,seams:Object.keys(p.seams),allowance:p.allowance})),warnings:model.warnings})))
server.registerTool('check_pattern',{description:'Check declared seam lengths and polygon integrity (not physical fit)',inputSchema:{model:modelSchema}},safe(({model})=>checkPattern(model)))
server.registerTool('export_pattern',{description:'Export validated model to JSON, check report, SVG, DXF and full-scale PDF. Creates a fresh output folder.',inputSchema:{model:modelSchema}},safe(async({model})=>{
  const base=process.env.PATTERN_OUTPUT_DIR||path.join(os.tmpdir(),'pattern-mcp')
  await fs.mkdir(base,{recursive:true})
  const dir=await fs.mkdtemp(path.join(base,'draft-'))
  return {directory:dir,files:await exportPattern(model,dir)}
}))
server.registerTool('get_simon_spec',{description:'Get FreeSewing Simon measurement and option schema',inputSchema:{}},safe(()=>simonSpec()))
server.registerTool('draft_simon',{description:'Draft short-sleeve human button-down shirt with FreeSewing; write SVG and settings, return warnings. Not a camp collar.',inputSchema:{measurements:z.record(z.number()),options:z.record(z.union([z.number(),z.string()])).optional(),allowance:z.number().min(0).max(50).optional(),intent:z.object({color:z.string().optional(),print:z.string().optional(),fabric:z.string().optional(),style:z.string().optional()}).optional()}},safe(async({measurements,options,allowance,intent})=>{
  const result=draftSimon(measurements,options,allowance)
  const base=process.env.PATTERN_OUTPUT_DIR||path.join(os.tmpdir(),'pattern-mcp')
  await fs.mkdir(base,{recursive:true});const dir=await fs.mkdtemp(path.join(base,'simon-'))
  await fs.writeFile(path.join(dir,'pattern.svg'),result.svg)
  await fs.writeFile(path.join(dir,'settings.json'),JSON.stringify({...result.settings,intent,issues:result.issues,warning:result.warning},null,2))
  return {directory:dir,svg:path.join(dir,'pattern.svg'),issues:result.issues,warning:result.warning}
}))
await server.connect(new StdioServerTransport())
