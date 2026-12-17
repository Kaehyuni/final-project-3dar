// Keep at most one unused reader. A reader that has touched a photo belongs
// to that scan alone (it can hold image data and digit-only OCR settings).
export function readerStartup(createWorker,{idleMs=300000,startMs=90000}={}){
  const prefix='/js/bridge-reader-assets/';
  let spare,expiry;
  const release=worker=>worker.terminate().catch(()=>{});

  function start(){
    const entry={};
    // Some worker startup failures only arrive through errorHandler.
    let fail;
    const failed=new Promise((_,reject)=>{fail=reject;});
    const job=Promise.resolve().then(()=>createWorker('eng',1,{
      workerPath:prefix+'worker.min.js',corePath:prefix,langPath:prefix,
      workerBlobURL:false,cacheMethod:'none',
      errorHandler:fail,
      logger:data=>{
        if(data.status==='recognizing text')entry.progress?.(data.progress);
      }
    }));
    const timeout=setTimeout(()=>fail(Error('Image reader startup timed out')),startMs);
    entry.ready=Promise.race([job,failed]).catch(error=>{
      // A worker completing after a timeout must not become the next spare.
      job.then(release,()=>{});
      throw error;
    }).finally(()=>clearTimeout(timeout));
    return entry;
  }

  function take(){
    clearTimeout(expiry);
    const entry=spare;
    spare=null;
    return entry;
  }
  function discard(){
    take()?.ready.then(release,()=>{});
  }
  function warm(){
    if(spare)return spare.warming;
    const entry=spare=start();
    entry.warming=entry.ready.then(()=>{
      if(entry===spare)expiry=setTimeout(discard,idleMs);
      return entry===spare;
    },()=>{
      if(entry===spare)take();
      return false;
    });
    return entry.warming;
  }

  async function acquire(signal,progress){
    signal?.throwIfAborted();
    // Leave startup available if the student removes or replaces an image
    // before the download finishes. A failed warmup clears the slot.
    const waiting=spare;
    if(waiting){
      await waiting.warming;
      signal?.throwIfAborted();
    }
    const entry=waiting&&waiting===spare?take():start();
    const worker=await entry.ready;
    if(signal?.aborted){
      void release(worker);
      signal.throwIfAborted();
    }
    entry.progress=value=>{if(!signal?.aborted)progress?.(value);};
    return worker;
  }
  return {warm,acquire,discard};
}
