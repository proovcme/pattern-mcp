import fs from 'node:fs/promises'
import {createWriteStream} from 'node:fs'
import {finished} from 'node:stream/promises'
import path from 'node:path'
import PDFDocument from 'pdfkit'
import {checkPattern} from './model.js'
import {fileURLToPath} from 'node:url'
const font=fileURLToPath(new URL('../assets/fonts/NotoSans-Regular.ttf',import.meta.url))
const panelNames={back:'Спинка',front_left:'Левая полочка',front_right:'Правая полочка',sleeve:'Рукав',collar_band:'Воротник (полоса)'}
const label=p=>p.label||panelNames[p.id]||p.id

const PT=72/25.4
const bounds=pts=>({minX:Math.min(...pts.map(p=>p[0])),maxX:Math.max(...pts.map(p=>p[0])),minY:Math.min(...pts.map(p=>p[1])),maxY:Math.max(...pts.map(p=>p[1]))})
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]))
const pstr=pts=>pts.map(p=>p.join(',')).join(' ')
function placements(model){
  let x=10
  return model.panels.map(p=>{
    const b=bounds(p.cut),w=b.maxX-b.minX,h=b.maxY-b.minY
    const t={p,x:x-b.minX,y:25-b.minY,w,h,labelX:x};x+=Math.max(w,65)+12
    return t
  })
}
export function toSVG(model){
  const pp=placements(model),last=pp.at(-1),w=last.labelX+Math.max(last.w,65)+10,h=Math.max(...pp.map(p=>p.h))+40
  return '<?xml version="1.0" encoding="UTF-8"?>\n'+
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="white"/><text x="10" y="6" font-size="3.5">ПРОБНОЕ ЛЕКАЛО | 1:1 мм | сплошная — рез, штриховая — шов, синяя — долевая</text><path d="M10 15h20" stroke="black" stroke-width=".3"/><text x="32" y="16" font-size="3">20 мм</text>`+
    pp.map(({p,x,y,labelX})=>`<text x="${labelX}" y="22" font-size="3.5">${esc(label(p))} | кроить ${p.count}</text><g transform="translate(${x} ${y})"><polygon points="${pstr(p.cut)}" fill="none" stroke="#111" stroke-width=".28"/><polygon points="${pstr(p.outline)}" fill="none" stroke="#555" stroke-dasharray="1.5 1" stroke-width=".2"/><polyline points="${pstr(p.grain)}" fill="none" stroke="#1565c0" stroke-width=".22"/>${(p.marks||[]).map(m=>`<polyline points="${pstr([m.a,m.b])}" fill="none" stroke="#1565c0" stroke-width=".3"/>`).join('')}</g>`).join('')+'</svg>\n'
}
export function toDXF(model){
  // R2000 lightweight polylines, millimetres. Layer names retain semantics.
  let s='0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n'
  const poly=(pts,layer,closed)=>{s+='0\nLWPOLYLINE\n100\nAcDbEntity\n8\n'+layer+'\n100\nAcDbPolyline\n90\n'+pts.length+'\n70\n'+(closed?1:0)+'\n';for(const [x,y] of pts)s+='10\n'+x+'\n20\n'+(-y)+'\n'}
  for(const {p,x,y} of placements(model)){
    const t=v=>v.map(([a,b])=>[a+x,b+y])
    poly(t(p.cut),'CUT_'+p.id,true);poly(t(p.outline),'SEAM_'+p.id,true);poly(t(p.grain),'GRAIN_'+p.id,false);for(const mark of p.marks||[])poly(t([mark.a,mark.b]),'MARK_'+p.id,false)
  }
  return s+'0\nENDSEC\n0\nEOF\n'
}
export async function toPDF(model,file){
  const doc=new PDFDocument({autoFirstPage:false,margin:0,info:{Title:'Pattern MCP experimental pattern'}})
  const output=createWriteStream(file)
  const done=finished(output);doc.pipe(output);doc.registerFont('Noto',font).font('Noto')
  for(const p of model.panels){
    const b=bounds(p.cut),w=b.maxX-b.minX,h=b.maxY-b.minY
    const width=Math.max(210,w+20)*PT,height=Math.max(297,h+55)*PT
    doc.addPage({size:[width,height],margin:0})
    doc.fontSize(12).text(label(p)+' | кроить '+p.count,10*PT,9*PT)
    doc.fontSize(8).text('ПРОБНОЕ ЛЕКАЛО — печатать 100%, проверить контрольный отрезок.',10*PT,16*PT)
    doc.moveTo(10*PT,23*PT).lineTo(30*PT,23*PT).lineWidth(.7).stroke('#111')
    doc.fontSize(8).text('20 мм',32*PT,21*PT)
    const xy=([x,y])=>[(x-b.minX+10)*PT,(y-b.minY+30)*PT]
    function line(pts,closed){
      doc.moveTo(...xy(pts[0]));for(const q of pts.slice(1))doc.lineTo(...xy(q));if(closed)doc.closePath()
    }
    doc.undash().lineWidth(.75);line(p.cut,true);doc.stroke('#111')
    doc.dash(4,{space:3}).lineWidth(.55);line(p.outline,true);doc.stroke('#555').undash()
    doc.lineWidth(.6);line(p.grain,false);doc.stroke('#1565c0')
    // Placket fold and sleeve midpoint are explicit drafting coordinates.
    if(model.design==='toy-drop-shoulder'&&p.id.startsWith('front_')){const a=p.outline[0],z=p.outline[5];doc.dash(2,{space:2});line([a,z],false);doc.stroke('#1565c0').undash()}
    if(model.design==='toy-drop-shoulder'&&p.id==='sleeve'){const [a,b]=p.outline;const mid=(a[0]+b[0])/2;line([[mid,0],[mid,3]],false);doc.stroke('#1565c0')}
    for(const mark of p.marks||[]){line([mark.a,mark.b],false);doc.stroke('#1565c0')}
    doc.fontSize(8).fillColor('#111').text('Сплошная: рез | штриховая: шов | синяя: долевая / метки',10*PT,(h+34)*PT,{width:width-20*PT})
    if(p.note)doc.text(p.note,10*PT,(h+39)*PT,{width:width-20*PT})
  }
  doc.end();await done
}
export async function exportPattern(model,dir){
  const report=checkPattern(model);if(!report.pass)throw Error('Pattern did not pass geometry/seam checks')
  await fs.mkdir(dir,{recursive:true})
  const files=['pattern.json','checks.json','pattern.svg','pattern.dxf','pattern.pdf'].map(n=>path.join(dir,n))
  await Promise.all([fs.writeFile(files[0],JSON.stringify(model,null,2)),fs.writeFile(files[1],JSON.stringify(report,null,2)),fs.writeFile(files[2],toSVG(model)),fs.writeFile(files[3],toDXF(model)),toPDF(model,files[4])])
  if(model.design==='camp-shirt'){const tiled=path.join(dir,'pattern-a4.pdf');await toTiledPDF(model,tiled);files.push(tiled)}
  return files
}

// A4 tiled pages. Printable box 190 x 257 mm, 10 mm overlap.
// Each panel uses independent row/column coordinates so pieces can be assembled.
export async function toTiledPDF(model,file){
  const doc=new PDFDocument({autoFirstPage:false,margin:0,info:{Title:'Pattern MCP A4'}})
  const output=createWriteStream(file),done=finished(output);doc.pipe(output);doc.registerFont('Noto',font).font('Noto')
  const W=190,H=257,overlap=10,sx=W-overlap,sy=H-overlap,M=10,T=30
  for(const p of model.panels){
    const b=bounds(p.cut),w=b.maxX-b.minX+4,h=b.maxY-b.minY+4
    const cols=Math.max(1,Math.ceil((w-overlap)/sx)),rows=Math.max(1,Math.ceil((h-overlap)/sy))
    for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
      doc.addPage({size:'A4',margin:0})
      doc.fontSize(10).fillColor('#111').text(label(p)+' | кроить '+p.count+' | ряд '+(r+1)+'/'+rows+', колонка '+(c+1)+'/'+cols,10*PT,5*PT,{width:190*PT})
      doc.fontSize(7).text('Масштаб 100%. Совмещать области нахлёста 10 мм по меткам; не масштабировать.',10*PT,12*PT,{width:190*PT})
      doc.moveTo(10*PT,22*PT).lineTo(30*PT,22*PT).lineWidth(.8).stroke('#111')
      doc.fontSize(7).text('20 мм',33*PT,20*PT)
      const xy=([x,y])=>[(x-b.minX+2-c*sx+M)*PT,(y-b.minY+2-r*sy+T)*PT]
      const line=(pts,closed)=>{doc.moveTo(...xy(pts[0]));for(const q of pts.slice(1))doc.lineTo(...xy(q));if(closed)doc.closePath()}
      doc.save().rect(M*PT,T*PT,W*PT,H*PT).clip()
      doc.undash().lineWidth(.8);line(p.cut,true);doc.stroke('#111')
      doc.dash(4,{space:3}).lineWidth(.5);line(p.outline,true);doc.stroke('#555').undash()
      line(p.grain,false);doc.stroke('#1565c0')
      for(const mark of p.marks||[]){line([mark.a,mark.b],false);doc.stroke('#1565c0')}
      doc.restore()
      doc.rect(M*PT,T*PT,W*PT,H*PT).lineWidth(.3).stroke('#999')
      // Registration crosses at both ends of each overlapping strip.
      const cross=(x,y)=>{doc.moveTo((x-2)*PT,y*PT).lineTo((x+2)*PT,y*PT).moveTo(x*PT,(y-2)*PT).lineTo(x*PT,(y+2)*PT).stroke('#999')}
      if(c>0)for(const y of [T+10,T+H-10])cross(M+overlap/2,y)
      if(c<cols-1)for(const y of [T+10,T+H-10])cross(M+W-overlap/2,y)
      if(r>0)for(const x of [M+10,M+W-10])cross(x,T+overlap/2)
      if(r<rows-1)for(const x of [M+10,M+W-10])cross(x,T+H-overlap/2)
    }
  }
  doc.end();await done
}
