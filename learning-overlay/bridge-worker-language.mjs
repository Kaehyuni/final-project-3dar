// Bundled into the dedicated OCR worker only. Start the same-origin model
// request while Tesseract selects and loads the one core this device needs.
// esbuild binds only the worker's fetch calls here, leaving global fetch intact.
const model=new URL('eng.traineddata.gz',self.location.href).href;
let early=self.fetch(model).catch(()=>null);

export async function fetch(input,options){
  if(input===model&&early&&!options){
    const request=early;
    early=null;
    const response=await request;
    if(response?.ok)return response;
  }
  return self.fetch(input,options);
}
