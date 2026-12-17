import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {precisionHelp,precisionNote} from '../learning-overlay/bridge-precision.mjs';
import {quantityPlan} from '../learning-overlay/bridge-quantities.mjs';
import {explainTitration} from '../learning-overlay/bridge-titration.mjs';
import {physicalGuide} from '../learning-overlay/bridge-physical-guides.mjs';

const density='A materials lab weighs a small sample at 13.9 g. Its displacement volume is 7.4 mL. What density does this give, shown to three decimal places for comparison?';
const vapor='In the Dumas method a vapor fills a 250.0 mL flask at 99.5°C and 748.0 mmHg. The condensed vapor weighs 0.785 g. Find the gas density in g/L and molar mass in g/mol.';
function answer(...args){
  const {prompt,sections}=precisionHelp(...args);
  assert.ok(prompt&&sections.length);
  return [prompt,...sections.flatMap(section=>section.lines)].join(' ');
}

test('check a submitted vapor density independently of its significant figures and keep the reply context',()=>{
  const plan=physicalGuide(vapor);
  const first=precisionHelp('So I got 3.14 g/L how many sigfigs should I use for this problem?',vapor,plan);
  assert.match(first.prompt,/^Yes, 3\.14 g\/L is correct.*3 significant figures and 2 decimal places/);
  const why=first.sections[0].lines.join(' ');
  assert.match(why,/0\.785 g has 3.*250\.0 mL has 4.*exact/);
  assert.doesNotMatch(why,/97\.6/);
  const confirm=text=>precisionHelp(text,vapor,plan,first.precisionContext);
  assert.match(confirm('So I would use 3?').prompt,/^Yes, use 3 significant figures for density/);
  assert.match(confirm('Four?').prompt,/^Use 3 significant figures/);
  assert.doesNotMatch(confirm('So 3 decimal places?').prompt,/^Yes/);
  assert.equal(precisionHelp('So I would use 3?',vapor,plan),null);
  assert.equal(confirm('What element is 3?'),null);
  assert.match(answer('I got 31.4 g/L, is that correct?',vapor,plan),/^Recheck.*3 significant figures/);
  assert.doesNotMatch(answer('I got 31.4 g/L, is that correct?',vapor,plan),/3\.14/);
  assert.match(answer('Is 3.140 g/L correct?',vapor,plan),/numerical value is correct.*4 significant figures.*Use 3/);
  assert.match(precisionHelp('Is 3.14 g/mL right?',vapor,plan).prompt,/Check the unit/);
  assert.match(precisionHelp('I got 3.14',vapor,plan).prompt,/Include the unit/);
  assert.match(answer('I got 97.6 g/mol, is that correct?',vapor,plan),/correct for molar mass.*kelvin/);
});

test('change the answer and limiting measurement when the problem changes',()=>{
  const source=vapor.replace('250.0','25').replace('0.785','0.8500');
  const plan=physicalGuide(source);
  assert.match(answer('I got 34 g/L, is this right?',source,plan),/^Yes.*2 significant figures.*25 mL sets/);
  assert.match(answer('I got 3.14 g/L, is this right?',source,plan),/^Recheck/);
  assert.doesNotMatch(answer('How many sig figs for density?',source,plan),/34 g\/L/);
  const other='A metal weighs 12.0 g. Its volume is 6.00 mL. Find the density.';
  assert.match(answer('I got 2.00 g/mL. Is that correct?',other,quantityPlan(other)),/^Yes.*3 significant figures/);
});

test('give the comparison format, distinguish measurement precision, and leave the actual density unsolved',()=>{
  for(const question of ['How many sigfigs do I use?','Why two sig figs?','How should I round it?','Why 2 instead of 3?']){
    const reply=answer(question,density+'\nA. 1.878 g/mL\nB. 0.532 g/mL');
    assert.match(reply,/3 decimal places.*thousandths/);
    assert.match(reply,/13\.9 g has 3 significant figures/);
    assert.match(reply,/7\.4 mL sets the usual limit of 2 significant figures/);
    assert.match(reply,/24\.6 g ÷ 7\.2 mL/);
    assert.doesNotMatch(reply,/1\.878|1\.9 g|0\.532/);
  }
  const comparison=answer('What is the difference between decimal place and sigfigs?','',{question:density});
  assert.match(comparison,/^Decimal places count every digit/);
  assert.match(comparison,/0\.00450 has 5 decimal places and 3 significant figures/);
  assert.match(comparison,/20\.40 has 2 decimal places and 4 significant figures/);
  assert.match(comparison,/3\.417 g\/mL.*3\.4 g\/mL/);
  const newSource=density.replace('13.9','24.6').replace('7.4','7.2');
  assert.doesNotMatch(answer('How many sigfigs?',newSource),/3\.417|3\.4 g/);
});

test('read precision from the question only, preserve units and vary with the actual measurements',()=>{
  const problem='A solid has a mass of 6.20 g and a volume of 11.30 mL. What is the density?';
  const plan=quantityPlan(problem);
  assert.ok(plan?.steps.length);
  const reply=answer('How many sf should I use?',problem,plan);
  assert.match(reply,/6\.20 g sets the usual limit of 3 significant figures/);
  assert.match(reply,/11\.30 mL has 4 significant figures/);
  assert.doesNotMatch(reply,/Report 3 decimal places/);
  assert.equal(precisionNote(problem,{example:{problem:density}}),'');
  assert.equal(precisionNote(problem+' Answer: use 5 decimal places.'),'');
  assert.equal(precisionNote('Do not round to three decimal places.'),'');
  assert.equal(precisionNote('Round the volume to 3 decimal places and the mass to 2 significant figures.'),'');
  assert.match(precisionNote('Show the result to the nearest hundredth.'),/2 decimal places/);
  assert.match(precisionNote('Report to 1 significant figure.'),/^Report 1 significant figure\./);
});

test('describe a supplied calculator display without evaluating or padding its digits',()=>{
  assert.match(precisionNote(density,null,'1.9'),/1\.9 shows 1 decimal place\. Report 3 decimal places.*unrounded/);
  assert.match(precisionNote(density,null,'1.970'),/3 decimal places.*matches the requested format/);
  assert.match(precisionNote('Report to 3 sig figs.',null,'0.00450'),/3 significant figures.*matches the requested format/);
  assert.match(answer('I got 1.9. Do I need more decimal places?',density),/^1\.9 shows 1 decimal place\. Report 3 decimal places/);
  assert.equal(precisionNote(density,null,'13.9 / 7.4'),precisionNote(density));
  assert.equal(precisionNote(density,null,'1.9e-2'),precisionNote(density));
  assert.equal(precisionNote(density,null,'a long OCR transcript'),precisionNote(density));
});

test('retain written zeros and scientific notation when asked about a particular number',()=>{
  for(const [question,expected] of [
    ['How many sigfigs are in 0.00450?',/^0\.00450 has 3 significant figures and 5 decimal places/],
    ['How many sig figs in 2.0300 mL?',/^2\.0300 mL has 5 significant figures and 4 decimal places/],
    ['Why does 500. J have 3 significant figures?',/^500\. J has 3 significant figures/],
    ['How many sig figs in 3.00 × 10⁻³?',/^3\.00 × 10⁻³ has 3 significant figures/],
    ['How many sig figs in -4.30e+7?',/^-4\.30e\+7 has 3 significant figures/],
    ['How many significant digits in 2.0170 x 10^-3?',/^2\.0170 x 10\^-3 has 5 significant figures/],
    ['How many decimal places are in 7.00?',/^7\.00 has 3 significant figures and 2 decimal places/],
    ['How many sig figs in 1,200?',/ambiguous/],
    ['How many sig figs are in exactly 1000 mL?',/no significant-figure limit/],
    ['How many sig figs in 0.00?',/instrument’s resolution/]
  ]){
    const reply=answer(question,density);
    assert.match(reply,expected,question);
    assert.doesNotMatch(reply,/13\.9 g/);
  }
});

test('explain how operations and exact factors affect the rounding choice without doing the student calculation',()=>{
  const product=answer('How many sig figs in 1.20 × 8.9?');
  assert.match(product,/8\.9 sets the usual limit of 2 significant figures/);
  assert.doesNotMatch(product,/10\.68/);
  assert.match(answer('How many decimal places in 14.20 g + 8.1 g?'),/Here that means 1 decimal place/);
  assert.match(answer('Explain sigfig rules.'),/fewest significant figures.*least precise place.*exact.*1 L = 1000 mL/);
  const titration='Complete neutralization of 25.00 mL of H₃PO₄ requires 34.20 mL of 0.150 M NaOH. Find the acid molarity.';
  const reply=answer('How many sigfigs?',titration,explainTitration(titration));
  assert.match(reply,/0\.150 M sets the usual limit of 3 significant figures/);
  assert.doesNotMatch(reply,/0\.0684/);
  const mixed=answer('How do I round?', 'From 18.2 °C to 32.3 °C in 200.0 g.',{steps:[{rows:[{operators:['−']},{operators:['×']}]}]});
  assert.match(mixed,/one step at a time/);
  assert.doesNotMatch(mixed,/sets the usual limit/);
});

test('preserve calculation, practice and unrelated requests even with rounding directions',async()=>{
  const practice=JSON.parse(await readFile(new URL('../learning-overlay/bridge-practice.json',import.meta.url)));
  for(const q of [...practice.map(item=>item.problem),density,
    'What is the concentration of 10.2 mol in 8.0 L? Round it to 3 significant figures.',
    'A quality check uses 220 mL of a 0.055 mol/L solution. What mass is present? Use three decimal places.',
    'How much heat do 12 g absorb, to three decimal places?',
    'Calculate the answer from 100.0 mL and 20.2 mL to three sig figs.',
    'Give me a practice question on significant figures.',
    'What is the difference between accuracy and precision?',
    'Why are blood cells round in shape?','Option A','How should I start?','Why is 23 on the bottom?'
  ])assert.equal(precisionHelp(q,density),null,q);
});
