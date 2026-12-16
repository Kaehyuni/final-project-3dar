import {createWorker} from 'tesseract.js';
import {extractRawText} from 'mammoth/mammoth.browser';
import {subscriptCandidates,restoreSubscripts} from './bridge-subscripts.mjs';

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
    const second=await worker.recognize(strip);
    return restoreSubscripts(data.text,hits,second.data);
  }catch{
    signal?.throwIfAborted();
    return data.text;
  }finally{strip.width=strip.height=0;}
}
const prefix='/js/bridge-reader-assets/';
export async function readImage(image, {signal,onProgress,source}={}) {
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
    if(!source)return result.data.text;
    return await Promise.race([readSubscripts(worker,source,result.data,signal),cancelled]);
  }finally{signal?.removeEventListener('abort',abort);abandon();}
}
export async function readDocx(bytes) {
  return (await extractRawText({arrayBuffer:bytes})).value;
}
