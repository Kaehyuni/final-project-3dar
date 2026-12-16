import test from 'node:test';
import assert from 'node:assert/strict';
import {guideFor} from '../learning-overlay/bridge-reader.mjs';

// A tiny event/element fixture keeps the scanner's confirmation tests offline.
function fixture(t){
  const original=globalThis.fetch;
  globalThis.fetch=async()=>({ok:false});
  t.after(()=>{globalThis.fetch=original;delete globalThis.document;});
  const nodes=[];
  function createElement(tag){
    const node={tag,isConnected:true,children:[],hidden:false,
      append(...items){this.children.push(...items);},
      replaceChildren(...items){this.children=items;},
      addEventListener(event,fn){this[event]=fn;},
      querySelector(selector){return this.children.find(item=>item.tag===selector);},
      setAttribute(){},focus(){},scrollIntoView(){},closest(){return null;}};
    nodes.push(node);
    return node;
  }
  globalThis.document={createElement};
  const reply=createElement('article');
  reply.append(createElement('p'));
  const find=key=>nodes.find(n=>n.className===key||n.tag===key);
  return {reply,find,nodes};
}
const unknown='Find the point group for the molecule C₂H₂ at 20.00 °C.';
const known='How many moles are in 46 g at 23 g/mol?';

test('unverified positions block the worksheet until a student checks the image',async t=>{
  const {reply,find}=fixture(t);
  let opened=false;
  const original={querySelector:()=>({getAttribute:()=>'data:image/jpeg;base64,local'}),click(){opened=true;}};
  reply.previousElementSibling={querySelector:()=>original};
  const guide=await guideFor(known,null,null,{fromImage:true,analysis:{review:'Check the lower index.'}});
  assert.match(guide.prompt,/Check the lower index/);
  guide.showSteps(reply);
  assert.equal(find('textarea').value,known);
  assert.equal(find('bridge-photo-review').hidden,false);
  assert.equal(find('bridge-breakdown'),undefined);
  assert.equal(find('bridge-template'),undefined);
  assert.equal(find('img').src,'data:image/jpeg;base64,local');
  find('bridge-compare-photo').click();
  assert.equal(opened,true);
  assert.doesNotMatch((await guideFor(known,null,null,{fromImage:true})).prompt,/confirm/i);
});

test('a correction is accepted without a worksheet method and may be revised in the same turn',async t=>{
  const {reply,find,nodes}=fixture(t);
  const edits=[];
  const guide=await guideFor(unknown,null,null,{fromImage:true,analysis:{uncertain:true},update:value=>edits.push(value)});
  guide.showSteps(reply);
  const field=find('textarea'),use=find('bridge-confirm-question'),change=find('bridge-edit-scan');
  const corrected=unknown.replace('20.00','28.40');
  assert.equal(field.value,unknown);
  assert.equal(find('bridge-breakdown'),undefined);
  field.value=' ';
  await use.click();
  assert.deepEqual(edits,[]);
  field.value=corrected;
  await use.click();
  assert.deepEqual(edits,[corrected]);
  assert.equal(find('bridge-photo-review').hidden,true);
  assert.equal(change.hidden,false);
  assert.ok(find('bridge-breakdown'));
  assert.ok(nodes.some(n=>/verified worksheet/.test(n.textContent)));
  assert.equal(reply.bridgeLesson,undefined);
  change.click();
  assert.equal(field.value,corrected);
  field.value=unknown;
  await use.click();
  assert.deepEqual(edits,[corrected,unknown]);
  assert.equal(nodes.filter(n=>n.tag==='textarea').length,1);
});

test('confident unsupported scans offer optional corrections while typed questions keep the original route',async t=>{
  const {reply,find}=fixture(t);
  const question='Identify the arrangement of atoms in C₂H₂.';
  assert.equal(await guideFor(question),null);
  assert.equal(await guideFor('Why do cells divide?',null,null,{fromImage:true}),null);
  assert.equal(await guideFor('What is DNA?',null,null,{fromImage:true}),null);
  const guide=await guideFor(question,null,null,{fromImage:true});
  guide.showSteps(reply);
  assert.ok(find('bridge-breakdown'));
  assert.equal(find('bridge-photo-review').hidden,true);
  assert.equal(find('bridge-edit-scan').hidden,false);
  find('bridge-edit-scan').click();
  assert.equal(find('bridge-photo-review').hidden,false);
});
