import test from 'node:test';
import assert from 'node:assert/strict';
import {breakdown,wordProblem} from '../learning-overlay/bridge-breakdown.mjs';
import {planFor} from '../learning-overlay/bridge-reader.mjs';
import {questionKey,findPrinted} from '../learning-overlay/bridge-matching.mjs';

const prompt='How many grams of NaCl are needed to prepare 225 mL of a 0.175 mM solution?';
const noMatch=async()=>null;
test('the source, target and unit glossary use only the actual problem',()=>{
  const {given,asked,terms}=breakdown(prompt);
  assert.deepEqual(asked,['How many grams of NaCl']);
  assert.ok(given.some(v=>v.includes('225 mL')&&v.includes('0.175 mM')));
  assert.ok(terms.some(t=>t.term==='Millimolar'));
  assert.ok([...given,...asked].every(s=>prompt.includes(s)));
  assert.deepEqual(breakdown('Calculate the molarity.').given,[]);
  assert.deepEqual(breakdown('A flask contains 20 mL of water.').asked,[]);
  assert.equal(wordProblem('Why is density a physical property?'),false);
  assert.equal(wordProblem('A gas at 273 K expands. Find its final pressure.'),true);
});

test('formatting can change, while signs, case, decimal places and powers cannot',()=>{
  assert.equal(questionKey(' H₃PO₄\n + NaOH → ?'),questionKey('H3PO4 + NaOH -> ?'));
  for(const [from,to] of [['mM','M'],['mM','mm'],['0.175','0.1750'],['225','-225'],['NaCl','NACL']]){
    assert.notEqual(questionKey(prompt),questionKey(prompt.replace(from,to)));
  }
  assert.notEqual(questionKey('cm²'),questionKey('cm2'));
});

test('a missing, offline or unmatched bucket never supplies a different problem',async()=>{
  const resolve=()=>assert.fail('unexpected candidate');
  for(const bytes of [[],[1,2],new Array(12).fill(0)]){
    const plan=await findPrinted(prompt,resolve,async(url,options)=>{
      assert.match(url,/^\/data\/bridge-questions\/[0-9a-f]{2}\.bin$/);
      assert.equal(options.credentials,'omit');
      return new Response(new Uint8Array(bytes));
    });
    assert.equal(plan,null);
  }
  const own=await planFor(prompt,async()=>{throw Error('offline');});
  assert.ok(own.steps.length);
  assert.doesNotMatch(JSON.stringify(own.steps),/0\.175|225 mL/);
});

test('exact text gets priority over a generic heat formula, and no shortcut infers missing volume',async()=>{
  const text='A calorimetry model mixes 31 g of water at 19.0 °C with 26 g at 61.0 °C. What is the final temperature?';
  const matched={question:text,steps:[{title:'Compare both portions'}]};
  assert.deepEqual(await planFor('Please explain step by step.\n'+text,async q=>q===text?matched:null),matched);
  assert.equal((await planFor(text,noMatch)).steps,undefined);
  const clarify=await planFor('A 3 g object sits in 15 mL of water. What is its density?',noMatch);
  assert.equal(clarify.steps,undefined);
  assert.match(clarify.prompt,/displaced volume/);
  const acid='A 25.00 mL sample of HCl needs 18.60 mL of 0.1000 M NaOH to reach equivalence. Find the acid molarity.';
  assert.ok((await planFor(acid,noMatch)).steps[0].model);
  assert.equal((await planFor(acid.replace('HCl','H3PO4'),noMatch)).steps,undefined);
});

test('later review parts and counted particles are not mistaken for choices or subscripts',()=>{
  const review='Can you help me work through all three checks?\nA. What is an isotope?\nB. A sample absorbs 6.20 kJ at constant pressure. What is the sign of ΔH?\nC. How many oxygen atoms are in one mole of CO2?';
  const {given,asked}=breakdown(review);
  assert.ok(given.some(g=>g.includes('6.20 kJ')));
  assert.ok(given.includes('one mole of CO2'));
  assert.equal(asked.length,3);
  const count='My diagram has 754 aluminum ions with charge +3 and 1131 sulfate ions with charge −2.';
  assert.deepEqual(breakdown(count+' What empirical formula and name fit?').given,[count]);
  const ion='A model contains 225 identical iron ions, each with mass number 56, atomic number 26, and charge +2.';
  assert.deepEqual(breakdown(ion+' How many electrons are in each ion? My thinking was 55 electrons.').given,[ion]);
});

test('worked examples and answer keys cannot select the worksheet or supply a missing value',async()=>{
  const q='A photon has a wavelength of 450 nm. Find the energy per photon.';
  assert.ok(wordProblem(q));
  for(const label of ['Worked example','Answer key','Solution']){
    const scan=q+'\n'+label+': A solid has mass 27.0 g and volume 10.0 mL. What is its density in g/mL?';
    let routed;
    const plan=await planFor(scan,async text=>{routed=text;return null;});
    assert.equal(routed,q);
    assert.deepEqual(breakdown(scan),breakdown(q));
    assert.deepEqual(plan,await planFor(q,noMatch));
    assert.doesNotMatch(JSON.stringify(plan),/density|27\.0/i);
  }
});

test('density calculations carry the requested unit through the worksheet and the parallel example',async()=>{
  for(const [question,from,to] of [
    ['A 10.0 g sample has density 2.0 g/mL. Find the volume in liters.','mL','L'],
    ['A 15.0 mL sample has density 1.2 g/mL. Find the mass in mg.','g','mg'],
    ['A rock raises the water level from 2 mL to 3 mL. Find the displaced volume in L.','mL','L']
  ]){
    const plan=await planFor(question,noMatch);
    const last=plan.steps.at(-1).rows[0];
    assert.equal(last.start,from);
    assert.equal(last.end,to);
    assert.ok(plan.example.problem.endsWith('in '+to+'.'));
    assert.ok(plan.example.answer.endsWith(' '+to));
  }
});

test('keep gas constraints and lab terminology with the question they describe',()=>{
  const conditions='Equal amounts of oxygen and an unknown gas effuse through the same tiny opening under the same conditions.';
  const effusion=breakdown(conditions+' O₂ takes 39.0 s and the unknown takes 85.0 s. Which time goes on top?');
  assert.ok(effusion.given.includes(conditions));
  assert.ok(effusion.terms.some(({term})=>term==='Effusion'));
  for(const [q,label] of [
    ['A check mass is 195.00 g. My readings are 208.70 and 209.30 g. Are they accurate?','Accuracy'],
    ['The product recovered was 201 g and 236 g was predicted. What is the fractional yield?','Fractional yield'],
    ['I mixed 6.6 g of KCl with 53.8 g of water. What denominator should I use, and what percent KCl is the solution?','Denominator'],
    ['A gas occupies 1.20 L at 300 K. The pressure stays constant. What is its volume at 375 K?','Constant pressure'],
    ['At constant P and n, volume is 3.00 L at 300. K. What is it at 450. K?','Kelvin']
  ])assert.ok(breakdown(q).terms.some(({term})=>term===label),label);
  const task='For “Charles” in Gas laws and choosing a formula, explain relationship, held constant.';
  assert.deepEqual(breakdown(task).asked,[task]);
  assert.deepEqual(breakdown('Find the heat. Include the signs.').asked,['Find the heat.','Include the signs.']);
  assert.ok(!breakdown('Balance 2 K + Cl₂ → 2 KCl').terms.some(({term})=>term==='Kelvin'));
});
