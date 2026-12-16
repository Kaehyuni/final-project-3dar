import {createWorker} from 'tesseract.js';
import {extractRawText} from 'mammoth/mammoth.browser';
import {subscriptCandidates,restoreSubscripts} from './bridge-subscripts.mjs';
import {pictureRows,restoreNotation} from './bridge-notation.mjs';
import {calculatorDisplay,readDisplay,enhanceContrast,checkDivisions,loweredDigit} from './bridge-ocr.mjs';

// Enlarge only glyphs below a chemical formula's baseline, then run digit OCR
// on one strip. Never infer a compound or subscript from a dictionary.
async function readSubscripts(worker,source,data,signal){
  const hits=subscriptCandidates(data);
  if(!hits.length)return data.text;
  const strip=document.createElement('canvas');
  strip.width=48*hits.length+24;
  strip.height=74;
  try{
    const ctx=strip.getContext('2d');
    ctx.fillStyle='white';
    ctx.fillRect(0,0,strip.width,strip.height);
    hits.forEach(({bbox:{x0,y0,x1,y1}},i)=>{
      const h=42,w=h*(x1-x0)/(y1-y0);
      ctx.drawImage(source,x0,y0,x1-x0,y1-y0,36-w/2+48*i,16,w,h);
    });
    await worker.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789'});
    signal?.throwIfAborted();
    const second=await worker.recognize(strip,{},{text:true,blocks:true});
    return restoreSubscripts(data.text,hits,second.data);
  }catch{
    signal?.throwIfAborted();
    return data.text;
  }finally{strip.width=strip.height=0;}
}
// One bounded retry on a faint/small page, or one tight pass over a
// calculator's input. Keep the original canvas untouched for chat previews.
function prepareScan(source,box){
  let x=0,y=0,w=source.width,h=source.height;
  if(box){
    const margin=Math.ceil((box.y1-box.y0)*.2);
    x=Math.max(0,box.x0-margin);y=Math.max(0,box.y0-margin);
    w=Math.min(source.width,box.x1+margin)-x;h=Math.min(source.height,box.y1+margin)-y;
  }
  const scale=Math.min(box?Math.min(4,Math.max(1,78/h)):2.5,2200/Math.max(w,h),Math.sqrt(3200000/(w*h)));
  const scan=document.createElement('canvas');
  const width=Math.ceil(w*scale),height=Math.ceil(h*scale);
  scan.width=width+24;scan.height=height+24;
  const ctx=scan.getContext('2d',{willReadFrequently:true});
  ctx.fillStyle='white';ctx.fillRect(0,0,scan.width,scan.height);
  ctx.drawImage(source,x,y,w,h,12,12,width,height);
  const image=ctx.getImageData(12,12,width,height);
  enhanceContrast(image.data);
  ctx.putImageData(image,12,12);
  return scan;
}

async function interpret(worker,source,data,signal){
  let scan;
  const display=calculatorDisplay(data);
  try{
    if(display){
      let focused;
      if(display.field.length===1&&display.field[0].bbox){
        scan=prepareScan(source,display.field[0].bbox);
        await worker.setParameters({tessedit_pageseg_mode:'7'});
        signal?.throwIfAborted();
        focused=(await worker.recognize(scan,{},{text:true,blocks:true})).data;
        const lines=focused.blocks?.flatMap(b=>b.paragraphs.flatMap(p=>p.lines));
        focused.text=checkDivisions(focused.text,lines,scan);
        display.field[0].text=checkDivisions(display.field[0].text,display.field,source);
      }
      return readDisplay(display,focused);
    }
    let uncertain=data.confidence<75||!data.text.trim();
    if(uncertain||source.width<=420&&source.height<=480&&data.confidence<87){
      scan=prepareScan(source);
      const retry=(await worker.recognize(scan,{},{text:true,blocks:true})).data;
      signal?.throwIfAborted();
      if(retry.text.trim()&&retry.confidence>data.confidence+5&&retry.text.trim().length>=data.text.trim().length*.75){
        const improved=calculatorDisplay(retry);
        if(improved)return {...readDisplay(improved),uncertain:true};
        // A disagreement on numbers or operations can change the entire problem.
        const math=t=>t.replace(/[^0-9.+*/÷×−^()-]/g,'');
        uncertain=retry.confidence<75||math(data.text)!==math(retry.text);
        source=scan;
        data=retry;
      }
    }
    const lines=data.blocks?.flatMap(b=>b.paragraphs.flatMap(p=>p.lines));
    // Keep mathematical symbols separate from keypad detection. A plus in
    // a chemical reaction must not be reinterpreted as a division sign.
    let notation;
    if(lines?.length&&source.width*source.height<=5_000_000&&/[A-ZΔ]/.test(data.text)){
      try{
        const pixels=source.getContext('2d').getImageData(0,0,source.width,source.height);
        notation=restoreNotation(data,pictureRows(pixels));
      }catch{signal?.throwIfAborted();} // Worker OCR remains available without canvas readback.
    }
    signal?.throwIfAborted();
    const text=notation?.text??checkDivisions(await readSubscripts(worker,source,data,signal),lines,source);
    const review=notation?.review?'Check the formulas, signs and decimal points.':undefined;
    return {text,calculator:false,confidence:data.confidence,uncertain:Boolean(review||uncertain||loweredDigit(lines)),review};
  }catch{
    signal?.throwIfAborted();
    if(display)return {...readDisplay(display),uncertain:true};
    return {text:data.text,calculator:false,confidence:data.confidence,uncertain:true};
  }finally{if(scan)scan.width=scan.height=0;}
}
const prefix='/js/bridge-reader-assets/';
export async function readImage(image, {signal,onProgress,source,onAnalysis}={}) {
  const worker=await createWorker('eng',1,{
    workerPath:prefix+'worker.min.js',
    corePath:prefix,
    langPath:prefix,
    workerBlobURL:false,
    // No IndexedDB cache for this feature. The browser can cache static assets as usual.
    cacheMethod:'none',
    logger: data=>{if(data.status==='recognizing text'&&!signal?.aborted)onProgress?.(data.progress);}
  });
  const abandon=()=>{void worker.terminate().catch(()=>{});};
  let abort;
  const cancelled=new Promise((_,reject)=>{
    abort=()=>{abandon();reject(new DOMException('Cancelled','AbortError'));};
  });
  try{
    signal?.throwIfAborted();
    signal?.addEventListener('abort',abort,{once:true});
    const result=await Promise.race([worker.recognize(image,{},{text:true,blocks:true}),cancelled]);
    const data=result.data;
    const {text,...analysis}=source?await Promise.race([interpret(worker,source,data,signal),cancelled]):
      {text:data.text,confidence:data.confidence,calculator:false,uncertain:data.confidence<75};
    signal?.throwIfAborted();
    onAnalysis?.(analysis);
    return text;
  }finally{signal?.removeEventListener('abort',abort);abandon();}
}
export async function readDocx(bytes) {
  return (await extractRawText({arrayBuffer:bytes})).value;
}
