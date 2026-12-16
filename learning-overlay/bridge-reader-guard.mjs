export const FILE_LIMIT=15*1024*1024;
export const TEXT_LIMIT=2000;
export function cleanText(value) {
  return String(value).replace(/\r\n?/g,'\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').trim();
}
export const IMAGE_ACCEPT='image/*,.png,.jpg,.jpeg,.webp,.gif,.bmp,.avif,.apng,.heic,.heif,.tif,.tiff';
const RASTER_EXTENSION=/\.(?:png|jpe?g|webp|gif|bmp|avif|apng|heic|heif|tiff?)$/i;
const RASTER_MIME=/^image\/(?:png|jpeg|webp|gif|bmp|x-ms-bmp|avif|apng|heic(?:-sequence)?|heif(?:-sequence)?|tiff)$/i;
export function fileType(file) {
  return RASTER_EXTENSION.test(file.name)||RASTER_MIME.test(file.type) ? 'image':
    /\.pdf$/i.test(file.name)||file.type==='application/pdf' ? 'pdf':
    /\.docx$/i.test(file.name)||file.type==='application/vnd.openxmlformats-officedocument.wordprocessingml.document' ? 'docx':null;
}
// Refuse unusually large, encrypted or ambiguous DOCX containers before parsing.
export function checkDocx(buffer) {
  const data=new DataView(buffer);
  const bad=()=>{throw Error('This Word file is damaged, encrypted, or too large to open safely.');};
  let end=-1;
  for(let i=data.byteLength-22;i>=Math.max(0,data.byteLength-65557);i--){
    if(data.getUint32(i,true)===0x06054b50&&i+22+data.getUint16(i+20,true)===data.byteLength){end=i;break;}
  }
  if(end===-1||data.getUint16(end+4,true)!==0||data.getUint16(end+6,true)!==0)bad();
  const entries=data.getUint16(end+10,true);
  const size=data.getUint32(end+12,true);
  let offset=data.getUint32(end+16,true), total=0, document=false;
  if(!entries||entries>800||entries!==data.getUint16(end+8,true)||offset+size!==end)bad();
  const decoder=new TextDecoder();
  for(let i=0;i<entries;i++){
    if(offset+46>end||data.getUint32(offset,true)!==0x02014b50||(data.getUint16(offset+8,true)&1))bad();
    total+=data.getUint32(offset+24,true);
    const len=data.getUint16(offset+28,true), extra=data.getUint16(offset+30,true), comment=data.getUint16(offset+32,true);
    if(total>48*1024*1024||offset+46+len+extra+comment>end)bad();
    const name=decoder.decode(new Uint8Array(buffer,offset+46,len));
    if(name==='word/document.xml')document=true;
    offset+=46+len+extra+comment;
  }
  if(!document||offset!==end)bad();
}

// A printed chat can split the opening student question over a page break.
// Only join a recognized transcript with a complete turn boundary. Ordinary
// PDFs still use the user's page selection and the editable text review.
export async function transcriptQuestion(content,nextPage){
  const lines=page=>page.split(/\r?\n/).map(line=>line.trim()).filter(line=>
    line&&!/^(?:.{0,60}BridgeAssist\s*\|\s*BioBridge|Page \d+ of \d+(?:\s*https?:\/\/\S+)?)$/i.test(line));
  const first=lines(content);
  if(!first.includes('BridgeAssist conversation'))return null;
  const start=first.indexOf('You',first.indexOf('BridgeAssist conversation')+1);
  if(start<0)return null;
  const question=first.slice(start+1);
  if(!question.includes('BridgeAssist')&&nextPage&&question.join(' ').length<=TEXT_LIMIT){
    question.push(...lines(await nextPage()));
  }
  const end=question.indexOf('BridgeAssist');
  if(end<1)return null;
  return question.slice(0,end).join(' ').replace(/\s+/g,' ')
    .replace(/\s+([),.])/g,'$1').replace(/° C\b/g,'°C')
    .replace(/\((?:[A-Z][a-z]?\s*\d*\s*){2,8}\)/g,formula=>formula.replace(/\s/g,''))
    .replace(/(^|\s)(\d+\.\s+[A-Z])/g,'\n$2').trim();
}
