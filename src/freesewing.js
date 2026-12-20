import {Simon} from '@freesewing/simon'
export function simonSpec(){
  const cfg=new Simon().getConfig()
  const supported=['sleeveStyle','sleeveLengthShort','chestEase','waistEase','hipsEase','hemStyle','collarWidth','collarStandWidth']
  return {id:'simon',required:cfg.measurements,optional:cfg.optionalMeasurements,units:'mm (shoulderSlope in degrees)',options:Object.fromEntries(supported.map(k=>[k,cfg.options[k]])),optionNote:'Use fractions for pct options (0.25 = 25%).',warning:'Standard stand collar, not a camp collar. Color and print do not modify geometry.'}
}
export function draftSimon(measurements,options={},allowance=10){
  const spec=simonSpec()
  for(const k of spec.required)if(typeof measurements[k]!=='number'||!Number.isFinite(measurements[k])||measurements[k]<=0)throw Error('Missing/invalid measure: '+k)
  if(!Number.isFinite(allowance)||allowance<0||allowance>50)throw Error('Allowance must be 0..50 mm')
  const selected={sleeveStyle:'short',hemStyle:'straight',...options}
  for(const [k,v] of Object.entries(selected)){
    const c=spec.options[k]
    if(!c)throw Error('Unsupported option: '+k)
    if(c.list&&!c.list.includes(v))throw Error('Invalid option: '+k)
    if(c.pct!==undefined&&(!Number.isFinite(v)||v<c.min/100||v>c.max/100))throw Error('Option out of range: '+k)
  }
  const pattern=new Simon({measurements,options:selected,sa:allowance,units:'metric'}).draft()
  const svg=pattern.render()
  if(!svg.includes('<svg')||svg.length<1000||/\b(?:NaN|Infinity)\b/.test(svg))throw Error('Draft produced invalid SVG')
  const logs=pattern.getLogs()
  const issues=[]
  function inspect(o){if(!o||typeof o!=='object')return;for(const [k,v] of Object.entries(o)){if(/^(error|warn|warning)$/i.test(k)&&Array.isArray(v))issues.push(...v.map(String));else inspect(v)}}
  inspect(logs)
  return {svg,settings:{design:'simon',measurements,options:selected,allowance,units:'mm'},issues,warning:'FreeSewing output; this adapter does not independently verify seams, fit or print calibration. Standard collar, not camp collar.'}
}
