import {createScan} from './bridge-scan.mjs';

// Selection starts one local read. Sending can join it before or after decode.
export function imageRead(file,signal){
  const type=file.type.match(/^image\/(?:x-ms-)?([a-z0-9]+)/i)?.[1]||file.name.match(/\.([a-z0-9]+)$/i)?.[1];
  let decoded,finish;
  const job={
    type:type?.toUpperCase()||'Image',signal,
    decoded:new Promise(resolve=>{decoded=resolve;}),
    complete:new Promise(resolve=>{finish=resolve;}),
    setDecoded:decoded,
    done(){decoded();finish();signal.removeEventListener('abort',job.done);},
    progress(value){
      // A second local pass may recognize subscripts. Do not restart the meter.
      if(!Number.isFinite(value)||value<0||value>1||value<job.fraction)return;
      job.fraction=value;
      job.notify?.(value);
    }
  };
  signal.addEventListener('abort',job.done,{once:true});
  return job;
}

function wait(ms,signal){
  if(!ms||signal.aborted)return Promise.resolve();
  return new Promise(resolve=>{
    const id=setTimeout(stop,ms);
    function stop(){clearTimeout(id);signal.removeEventListener('abort',stop);resolve();}
    signal.addEventListener('abort',stop,{once:true});
  });
}

// Overlap the brief visual sequence with the actual read. Only the real OCR
// callback can supply a percentage, and only completion can start the reply.
export async function scanStages(job,update,still=false,pause=wait){
  const {signal}=job;
  const stage=async(name,ms,gate)=>{
    signal.throwIfAborted();
    update(name,name==='transcribe'?job.fraction:undefined);
    await Promise.all([pause(still?0:ms,signal),gate]);
  };
  await stage('inspect',230);
  await stage('decode',250,job.decoded);
  job.notify=value=>update('transcribe',value);
  try{await stage('transcribe',340,job.complete);}
  finally{job.notify=null;}
  signal.throwIfAborted();
}

export async function scanImage(job,src,working,scroll,prepare){
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scan=createScan({type:job.type,src,reducedMotion:still});
  const label=working.getAttribute('aria-label');
  working.removeAttribute('aria-label');
  working.append(scan.element);
  scroll();
  job.release=()=>{
    scan.destroy();
    if(label)working.setAttribute('aria-label',label);
    job.release=null;
  };
  try{
    await scanStages(job,scan.update,still);
    const worksheet=prepare();
    if(!worksheet)return null;
    scan.update('reply');
    scroll();
    await wait(still?0:290,job.signal);
    job.signal.throwIfAborted();
    return worksheet;
  }finally{job.release?.();}
}
