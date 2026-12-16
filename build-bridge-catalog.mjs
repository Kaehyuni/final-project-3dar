import {readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {reviewPlan} from './learning-overlay/bridge-review.mjs';

// Reuse the same published positions as studyRecord. Only question stems
// enter the matcher. No answers, archive conversations or user data ship in it.
export async function addCatalog(root,add){
  const read=async path=>{
    const bytes=await readFile(join(root,'data',path));
    return JSON.parse(bytes[0]===31&&bytes[1]===139?gunzipSync(bytes):bytes);
  };
  let science=0,practice=0,review=0,archive=0;
  const {topics}=await read('science-bank/index.json');
  for(const [id,topic,question] of await read('science-bank/questions.json')){
    if(topics[topic].course!=='CHEM 1411')continue;
    add(question,3000000+id);
    science++;
  }
  let base=0;
  for(const dir of ['bridgeassist-full/v4','bridgeassist-expanded/v1']){
    const {collections,shardSize,total}=await read(dir+'/manifest.json');
    const courses=collections.filter(c=>c.course.startsWith('CHEM '));
    for(let start=0;start<total;start+=shardSize){
      if(!courses.some(c=>start<c.end&&start+shardSize>c.start))continue;
      const rows=await read(dir+'/records/'+(start/shardSize)+'.bin');
      for(const [i,row] of rows.entries()){
        if(!courses.some(c=>start+i>=c.start&&start+i<c.end))continue;
        if(row.record_kind==='practice')practice++;
        else if(row.record_kind==='question'&&reviewPlan(row.question))review++;
        else continue;
        add(row.question,4000000+base+start+i);
      }
    }
    base+=total;
  }
  const dir='tutoring-archive/v1/record/';
  const conceptual=new Set(['concept identification','evidence comparison','VSEPR geometry and polarity',
    'Hybridization and intermolecular interactions','Which time belongs on top in Graham’s law?']);
  for(const file of (await readdir(join(root,'data',dir))).sort()){
    if(!/^[a-f0-9]{2}\.bin$/.test(file))continue;
    for(const {id,topic,turns} of Object.values(await read(dir+file))){
      if(!/^CHEM1411-\d{5}$/.test(id)||conceptual.has(topic)||!/\d/.test(turns[0][0]))continue;
      add(turns[0][0],5000000+Number(id.slice(9)));
      archive++;
    }
  }
  const counts={science,practice,review,archive};
  console.log('BridgeAssist indexed chemistry records',counts);
  if(science!==5000||practice!==205000||review!==4800||archive!==17970){
    throw Error('Chemistry coverage changed. Verify the worksheet catalog before publishing.');
  }
}
