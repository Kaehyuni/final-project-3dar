import {hash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {questionKey,scanSignature} from './learning-overlay/bridge-matching.mjs';

export async function buildQuestionIndex(publish,addCatalog){
  const load=name=>import(pathToFileURL(join(publish,'js',name+'.mjs')));
  const [{examQuestion},{sciencePractice},{inspectAdditionalTutorScenario}]=await Promise.all([
    load('exam-bank'),load('science-course-practice'),load('additional-tutor-bank')
  ]);

  // Keep just the two unsigned words of the SHA-256 prefix and the lookup
  // code. Different records may share a question, so retain all candidates.
  const buckets=Array.from({length:512},()=>[]);
  function insert(key,code,base){
    const digest=hash('sha256',key,'buffer');
    buckets[base+digest[0]].push({high:digest.readUInt32BE(0),low:digest.readUInt32BE(4),code});
  }
  function add(text,code){
    const key=questionKey(text);
    if(!key||!Number.isInteger(code)||code<0||code>0xffffffff)throw Error('Invalid question index entry '+code);
    insert(key,code,0);
    // An OCR suggestion must never be mistaken for an exact match.
    insert(scanSignature(key),code,256);
  }

  // Generator arguments are zero-based. Printed science and tutor IDs start at one.
  for(let i=340000;i<500000;i++)add(examQuestion(i,{includeFollowups:false}).question,i);
  for(let i=300000;i<500000;i++)add(sciencePractice(i,{raw:true}).row.question,1000000+i+1);
  for(let i=200000;i<500000;i++)add(inspectAdditionalTutorScenario(i).question,2000000+i+1);
  if(addCatalog)await addCatalog(add);

  const dir='data/bridge-questions';
  await mkdir(join(publish,dir),{recursive:true});
  const paths=[];
  for(const [prefix,entries] of buckets.entries()){
    entries.sort((a,b)=>a.high-b.high||a.low-b.low||a.code-b.code);
    const bytes=Buffer.alloc(entries.length*12);
    for(const [i,{high,low,code}] of entries.entries()){
      bytes.writeUInt32BE(high,i*12);
      bytes.writeUInt32BE(low,i*12+4);
      bytes.writeUInt32BE(code,i*12+8);
    }
    const path=dir+'/'+(prefix>=256?'ocr-':'')+(prefix%256).toString(16).padStart(2,'0')+'.bin';
    await writeFile(join(publish,path),bytes);
    paths.push(path);
  }
  return paths;
}
