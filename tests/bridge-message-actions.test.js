import test from 'node:test';
import assert from 'node:assert/strict';
import {messageAction,savedDraft} from '../learning-overlay/bridge-message-actions.mjs';

function turn(user,text){
  return {
    classList:{contains:name=>name==='user'&&user},
    dataset:{},
    matches:selector=>!user&&selector.includes('.assistant'),
    querySelector:selector=>selector==='p'?{textContent:text}:null
  };
}

test('edit uses the raw formula and the latest corrected scan, never the displayed fractions or buttons',()=>{
  const row=turn(true,'34.201000 Here is the answer Edit Reply');
  row.dataset.questionText='  Convert this\n\n34.20 mL × (1 L / 1000 mL)  ';
  row.bridgePrivateText=true;
  const action=messageAction(row,'edit');
  assert.equal(action.text,'Convert this\n\n34.20 mL × (1 L / 1000 mL)');
  assert.equal(action.quote,'Convert this 34.20 mL × (1 L / 1000 mL)');
  assert.ok(action.privateText);
  row.dataset.questionText='Corrected H₃PO₄';
  assert.equal(messageAction(row,'edit').text,'Corrected H₃PO₄');
  assert.equal(messageAction(turn(false,'Here is a hint.'),'edit'),null);
});

test('earlier replies use the selected answer, while edits of follow-ups retain the original context',()=>{
  const initial=turn(false,'First worksheet');
  const question=turn(true,'next step');
  const answer=turn(false,'Step 2');
  question.previousElementSibling=initial;
  question.nextElementSibling=answer;
  assert.equal(messageAction(question,'edit').context,initial);
  assert.equal(messageAction(question,'reply').context,answer);
  assert.equal(messageAction(answer,'reply').context,answer);
  question.bridgeReplyContext=turn(false,'A different worksheet');
  assert.equal(messageAction(question,'edit').context,question.bridgeReplyContext);
  question.nextElementSibling=turn(true,'Unrelated message');
  assert.equal(messageAction(question,'reply').context,null);
});

test('a generated worksheet quote names its problem without copying the worked solution',()=>{
  const row=turn(false,'Let’s break down the problem.');
  row.bridgeLesson={source:'Find the mass of NaCl. '+('📚'.repeat(120)),guide:{textContent:'Example answer'}};
  row.querySelector=selector=>selector==='p'?{textContent:'Let’s break down the problem.'}:selector.includes('.bridge-template')?{}:null;
  const reply=messageAction(row,'reply');
  assert.equal(reply.who,'BridgeAssist');
  assert.match(reply.quote,/^Find the mass of NaCl/);
  assert.ok(reply.quote.endsWith('📚…'));
  assert.ok(Array.from(reply.quote).length<=112);
  assert.doesNotMatch(reply.quote,/Example answer/);
  assert.equal(messageAction(turn(true,''),'reply'),null);
});

test('saving during an edit keeps a parked draft and attachment without changing either',()=>{
  const file=Object.freeze({image:'local image',id:3,text:'worksheet',pending:false});
  assert.equal(savedDraft(file,''),file);
  assert.equal(savedDraft(null,undefined),null);
  const prior='Text being drafted\n2.00 g';
  const snapshot=savedDraft(file,prior);
  assert.ok(snapshot.text.includes(prior));
  assert.ok(snapshot.text.includes('worksheet'));
  assert.equal(snapshot.image,file.image);
  assert.equal(snapshot.id,3);
  assert.equal(file.text,'worksheet');
  assert.equal(savedDraft({...file,pending:true},prior).pending,true);
  assert.ok(savedDraft(null,prior).text.includes(prior));
});
