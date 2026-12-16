import test from 'node:test';
import assert from 'node:assert/strict';
import {restoreSubscripts,subscriptCandidates} from '../learning-overlay/bridge-subscripts.mjs';
import {explainMolar} from '../learning-overlay/bridge-molar.mjs';

const symbol=(text,x0,y0,x1,y1)=>({text,bbox:{x0,y0,x1,y1}});
function line(text,symbols){
  const baseline={x0:0,y0:30,x1:120,y1:30};
  return {text,blocks:[{paragraphs:[{lines:[{baseline,words:[{symbols}]}]}]}]};
}
test('only lowered glyphs become subscripts, preserving normal punctuation',()=>{
  const data=line('CO,,',[
    symbol('C',0,0,20,30),symbol('O',22,0,42,30),
    symbol(',',43,16,54,36),symbol(',',58,24,60,34)
  ]);
  const hits=subscriptCandidates(data);
  assert.equal(hits.length,1);
  assert.equal(restoreSubscripts(data.text,hits,{text:'2\n',confidence:95}),'CO₂,');
  assert.equal(restoreSubscripts(data.text,hits,{text:'2',confidence:45}),data.text);
  assert.equal(restoreSubscripts(data.text,hits,{text:'22',confidence:95}),data.text);
  assert.deepEqual(subscriptCandidates({...data,text:'unknown'}),[]);
});
test('join OCR spacing inside formulas only when the second pass agrees',()=>{
  const data=line('H2 O',[symbol('H',0,0,20,30),symbol('2',21,16,32,36),symbol('O',34,0,54,30)]);
  const hits=subscriptCandidates(data);
  assert.equal(restoreSubscripts(data.text,hits,{text:'2',confidence:90}),'H₂O');
  assert.equal(restoreSubscripts(data.text,hits,{text:'3',confidence:90}),data.text);
  assert.deepEqual(explainMolar('Find the molar mass of H₂O'),explainMolar('Find the molar mass of H2O'));
});
