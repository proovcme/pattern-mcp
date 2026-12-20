import fs from 'node:fs/promises'
import {draftBrief} from './brief.js'
import {exportPattern} from './export.js'
const [input,out]=process.argv.slice(2)
if(!input||!out){console.error('Использование: node src/cli.js ЗАДАНИЕ.json КАТАЛОГ_ВЫХОДА');process.exit(1)}
const data=JSON.parse(await fs.readFile(input,'utf8'))
console.log(await exportPattern(draftBrief({design:'toy-drop-shoulder',...data}),out))
