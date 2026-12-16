import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {cardPlan} from '../learning-overlay/bridge-cards.mjs';
import {countAtoms,parseEquation} from '../learning-overlay/bridge-atoms.mjs';

const bank=JSON.parse(await readFile(new URL('../learning-overlay/bridge-practice.json',import.meta.url)));
const plan=id=>cardPlan(bank.find(card=>card.id==='BB-'+id));
const rows=id=>plan(id).steps.flatMap(step=>step.rows);
const units=id=>rows(id).map(row=>row.end);

test('every curated card yields a fresh worksheet from the ID and problem alone',()=>{
  assert.equal(bank.length,28);
  for(const card of bank){
    const {id,problem}=card;
    const guide=cardPlan({id,problem});
    assert.ok(guide?.prompt&&guide.steps.length,id);
    assert.deepEqual(guide,cardPlan({...card,steps:'hidden work',reason:'hidden reason',answer:'hidden answer'}),id);
    const {example,...student}=guide;
    assert.doesNotMatch(JSON.stringify(student),/\d|"answer"|"value"|"math"|"lines"/,id);
    assert.ok(example.problem&&example.answer&&example.steps.length,id);
    assert.notEqual(example.problem,problem,id);
    assert.doesNotMatch(JSON.stringify(example),/NaN|undefined|Infinity/,id);
    for(const field of [card.answer,card.steps,card.reason]){
      if(field)assert.ok(!JSON.stringify(guide).includes(field),id+' reused the solution');
    }
    // Ignore stoichiometric coefficients and the physical constant R.
    const givens=text=>[...text.matchAll(/(\d+\.?\d*)\s*(?:g|mol|M|mL|L|cm|m|J|kPa|K|%)(?![a-zA-Z·/])/g)].map(m=>Number(m[1]));
    const source=givens(problem);
    assert.ok(givens(example.problem).length,id);
    for(const n of givens(example.problem))assert.ok(!source.includes(n),id+' repeated a measurement');
    guide.steps[0].rows.length=0;
    assert.ok(cardPlan(card).steps[0].rows.length,id+' shared mutable rows');
  }
  for(const unknown of [null,{},'BB-PRACTICE-01',{id:'BB-PRACTICE-99',problem:bank[0].problem},{id:'constructor'}]){
    assert.equal(cardPlan(unknown),null);
  }
});

test('manual rows contain matched factor units or a labeled operand for every operation',()=>{
  for(const card of bank){
    for(const {title,hint,rows} of cardPlan(card).steps){
      assert.ok(title&&hint&&rows.length,card.id);
      for(const row of rows){
        assert.ok(row.label&&row.end,card.id);
        if(row.start){
          assert.equal(row.bottom,row.start);
          assert.equal(row.top,row.end);
          assert.notEqual(row.top,row.bottom);
        }else if(row.operands){
          assert.ok(row.operands.length>=2&&row.operands.every(o=>o.label&&o.unit));
          assert.equal(row.operators.length,row.operands.length-1);
          assert.ok(row.operators.every(op=>['+','−','×','÷'].includes(op)));
        }else assert.deepEqual(Object.keys(row).sort(),['end','label']);
      }
    }
  }
});

test('example fractions cancel matching units and give the displayed result within rounding',()=>{
  function quantity(text){
    const value=parseFloat(text.replaceAll(',',''));
    return value*(text.includes('× 10²')?100:text.includes('× 10³')?1000:1);
  }
  for(const card of bank){
    for(const step of cardPlan(card).example.steps){
      assert.ok(step.title&&step.hint&&(step.math||step.lines?.length),card.id);
      for(const [value,top,bottom,result,cancel] of step.lines||[]){
        assert.ok(cancel&&value.endsWith(cancel)&&bottom.endsWith(cancel),card.id);
        const expected=quantity(value)*quantity(top)/quantity(bottom);
        assert.ok(Math.abs(expected-quantity(result))<=expected*0.0011,card.id+' '+result);
      }
    }
  }
});

test('displacement, powers, concentration and yield use the requested operation and unit',()=>{
  assert.deepEqual(rows('PRACTICE-01')[0].operators,['−']);
  assert.deepEqual(rows('PRACTICE-03').flatMap(row=>row.operators),['−','÷']);
  assert.deepEqual(units('PRACTICE-04'),['mm²']);
  assert.deepEqual(units('PRACTICE-05'),['mm','mm²']);
  assert.deepEqual(units('PRACTICE-06'),['cm²']);
  assert.deepEqual(units('PRACTICE-07'),['mm³']);
  assert.deepEqual(units('PRACTICE-08'),['cm³','mL']);
  assert.deepEqual(rows('PRACTICE-08')[0].operators,['×','×']);
  assert.deepEqual(units('PRACTICE-09'),['mL','L']);
  for(const id of ['PRACTICE-02','PRACTICE-10'])assert.deepEqual(units(id),['L','mol']);
  assert.deepEqual(units('PRACTICE-11'),['L','mL']);
  for(const id of ['PRACTICE-12','RESEARCH-09'])assert.deepEqual(units(id),['L','mol/L']);
  assert.deepEqual(units('PRACTICE-16'),['%']);
  assert.deepEqual(units('PRACTICE-17'),['g actual']);
  assert.equal(plan('PRACTICE-18').example.answer,'0.620 kJ');
});

test('reaction skeletons have no coefficients and alternate examples conserve atoms',()=>{
  const reactions=bank.filter(card=>card.problem.includes('→'));
  assert.equal(reactions.length,12);
  for(const card of reactions){
    const {equation,example}=cardPlan(card);
    assert.ok(parseEquation(equation),card.id);
    assert.doesNotMatch(equation,/\d/);
    const model=parseEquation(example.equation);
    assert.ok(model,card.id);
    assert.notDeepEqual(model,parseEquation(equation));
    assert.equal(example.steps[0].math,example.equation);
    const coefficients=example.equation.split('→').map(side=>side.split('+').map(term=>parseInt(term)||1));
    for(const [left,right] of Object.values(countAtoms(model,...coefficients)))assert.equal(left,right);
  }
});

test('product, consumption and remainder stay distinct, including ties and gas inputs',()=>{
  assert.deepEqual(units('PRACTICE-13'),['mol H₂O','mol H₂O','mol H₂O']);
  assert.equal(units('PRACTICE-14').at(-1),'mol O₂');
  for(const id of ['PRACTICE-15','RESEARCH-04','RESEARCH-05']){
    assert.deepEqual(rows(id).at(-1).operators,['−']);
  }
  assert.deepEqual(units('RESEARCH-01'),['mol MgO']);
  assert.deepEqual(units('RESEARCH-02'),['mol MgO','mol MgO','mol MgO']);
  assert.equal(units('RESEARCH-03').at(-1),'mol Mg');
  assert.deepEqual(rows('RESEARCH-06').filter(row=>row.operators).map(row=>row.end),['mol Mg','mol O₂']);
  assert.deepEqual(units('RESEARCH-07').slice(-2),['g MgO','%']);
  assert.deepEqual(units('RESEARCH-08'),['L·kPa','L·kPa/mol','mol O₂','mol MgO','mol MgO','mol MgO']);
  assert.equal(plan('RESEARCH-08').example.answer,'0.333 mol NH₃');
  assert.equal(plan('RESEARCH-10').equation,'Al + O₂ → Al₂O₃');
  assert.deepEqual(units('RESEARCH-10'),['mol Al₂O₃','mol Al₂O₃','mol Al₂O₃']);
});
