import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileType,cleanText,checkDocx} from '../learning-overlay/bridge-reader-guard.mjs';
import {explainMolar,explainSolution} from '../learning-overlay/bridge-molar.mjs';
import {explainReaction} from '../learning-overlay/bridge-reaction.mjs';

test('accept known file types; reject misleading or broken input containers',()=>{
  assert.equal(fileType({name:'worksheet.png'}),'image');
  for(const suffix of ['jpg','gif','bmp','avif','heic','heif','tiff'])assert.equal(fileType({name:'photo.'+suffix}),'image');
  assert.equal(fileType({name:'preview.svg',type:'image/svg+xml'}),null);
  assert.equal(fileType({name:'worksheet.pdf'}),'pdf');
  assert.equal(fileType({name:'worksheet.docx'}),'docx');
  assert.equal(fileType({name:'worksheet.doc'}),null);
  assert.equal(fileType({name:'worksheet.docx.exe'}),null);
  assert.throws(()=>checkDocx(new ArrayBuffer(100)),/damaged/);
  assert.equal(cleanText(' NaCl\r\n0.175 mM\u0000 '),'NaCl\n0.175 mM');
});
test('explains g/mol in either direction and refuses an unrelated problem',()=>{
  const g=explainMolar('How many grams of Na for 2.00 mol if the molar mass is 23.0 g/mol?');
  assert.equal(g.answer,'46.0 g');
  assert.deepEqual(g.factor,{value:'2.00',from:'mol',to:'g',num:'23.0 g',den:'1 mol'});
  const n=explainMolar('How many moles are in 46.0 g Na given a molar mass of 23.0 g/mol?');
  assert.equal(n.answer,'2.00 mol');assert.equal(n.factor.den,'23.0 g');
  assert.match(explainMolar('Calculate the molar mass of NaCl.').answer,/58.44 g\/mol/);
  assert.equal(explainMolar('How many grams of magnesium oxide does the reaction yield?'),null);
});
test('M/mM change stays material; mL becomes L and flask capacity is irrelevant',()=>{
  const phrase='How many grams of NaCl are needed to prepare 225 mL of a 0.175 UNIT solution in a 500 mL flask?';
  const M=explainSolution(phrase.replace('UNIT','M'));
  const mM=explainSolution(phrase.replace('UNIT','mM'));
  assert.equal(M.answer,'2.30 g NaCl');
  assert.equal(mM.answer,'0.00230 g NaCl');
  assert.match(M.steps[0],/0.225 L/);
  assert.match(M.steps[1],/not the capacity/);
  assert.equal(explainSolution('Find the molarity of 0.100 mol NaCl in 250.0 mL of water.').answer,undefined);
});
test('research packet holdouts: correct value for solved prompts and no invented answers otherwise',async()=>{
  const cases=JSON.parse(await readFile(new URL('../chemistry-research/router-holdouts.json',import.meta.url)));
  assert.equal(cases.length,24);
  for(const {id,prompt,expected} of cases){
    const actual=explainReaction(prompt)||explainSolution(prompt)||explainMolar(prompt);
    if(expected.status==='solved'){
      assert.ok(actual?.answer,id);
      const parsed=Number.parseFloat(actual.answer);
      assert.ok(Math.abs(parsed-expected.value)<=0.005,id+': '+actual.answer);
      const units=actual.answer.replace(/[₂₃]/g,x=>x==='₂'?'2':'3');
      assert.ok(units.includes(expected.unit),id+': '+units);
    }else{
      assert.equal(actual?.answer,undefined,id);
    }
  }
});

test('worksheet setup distinguishes a molar mass conversion from a missing solution volume',()=>{
  const question='How many moles of Na are in 46 g at 23 g/mol?';
  assert.equal(explainSolution(question),null);
  const setup=explainMolar(question);
  assert.equal(setup.answer,'2.0 mol');
  assert.equal(setup.factor.den,'23 g');
  assert.equal(explainSolution('How many grams of NaCl are needed for a 0.175 M solution?').target,'solution volume');
});
test('use the requested product unit even when a starting amount has different units',()=>{
  assert.equal(explainReaction('How many moles of MgO form from 24.305 g Mg and excess oxygen?').answer,'1.0000 mol MgO');
  assert.equal(explainReaction('How many grams of MgO form from 1.0000 mol Mg and excess oxygen?').answer,'40.304 g MgO');
});
test('guided routing protects student work with or without a typed instruction',async()=>{
  const {setupFor}=await import('../learning-overlay/bridge-reader.mjs');
  const question='How many grams of NaCl are needed to prepare 225 mL of a 0.175 M solution?';
  for(const value of [question,'Please solve this. '+question.replace(' M ',' mM ')]){
    const {example, ...guide}=setupFor(value);
    assert.ok(example.answer);
    assert.doesNotMatch(JSON.stringify(guide),/0\.175|225|answer|0\.225/);
  }
  assert.equal(setupFor('What is a chloroplast?'),null);
});

test('denominator help stays with the current mass worksheet and leaves the arithmetic to the learner',async()=>{
  const {massFollowup}=await import('../learning-overlay/bridge-reader.mjs');
  const question='How many moles are in 46 g at 23 g/mol?';
  const why='Why is 23 on the bottom?';
  const reply=massFollowup(why,question);
  assert.match(reply.prompt,/grams below the fraction bar/);
  assert.doesNotMatch(reply.prompt,/46|23|2 mol/);
  const turn={};
  reply.showSteps(turn);
  assert.match(massFollowup('Give me an easier one.',turn.bridgeMassQuestion).prompt,/simpler example/);
  assert.equal(massFollowup(why,undefined),null);
  assert.equal(massFollowup('What is a cell?',question),null);
});
