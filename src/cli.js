import fs from 'node:fs/promises'
import {draftToy} from './model.js'
import {exportPattern} from './export.js'
const [input,out]=process.argv.slice(2)
if(!input||!out){console.error('Usage: node src/cli.js INPUT.json OUTPUT_DIR');process.exit(1)}
const data=JSON.parse(await fs.readFile(input,'utf8'))
console.log(await exportPattern(draftToy(data.measurements,data.options),out))
