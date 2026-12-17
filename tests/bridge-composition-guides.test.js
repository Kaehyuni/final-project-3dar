import test from 'node:test';
import assert from 'node:assert/strict';
import {compositionGuide} from '../learning-overlay/bridge-composition-guides.mjs';
import {energyGuide} from '../learning-overlay/bridge-energy-guides.mjs';
import {formulaFor} from '../learning-overlay/bridge-formulas.mjs';

const isotopes='Element X has an average atomic mass of 63.55 amu and two naturally occurring isotopes, ⁶³X (62.93 amu) and ⁶⁵X (64.93 amu). Calculate the percent natural abundance of ⁶³X.';
const aluminum='4Al(s) + 3O₂(g) → 2Al₂O₃(s). If 10.8 g of Al reacts with 12.8 g of O₂, identify the limiting reactant and calculate the theoretical yield (in grams) of Al₂O₃.';
const empirical='Molar mass 180.16 g/mol, 40.00 % C, 6.71% H, and 53.29% O by mass. Determine the empirical formula and the molecular formula.';
const propane='Calculate the standard enthalpy of reaction (ΔH°_rxn) for complete combustion of propane. C₃H₈(g) + 5O₂(g) → 3CO₂(g) + 4H₂O(g). Given standard enthalpies of formation C₃H₈(g) −103.85 kJ/mol, CO₂(g) −393.5 kJ/mol, H₂O(g) −241.8 kJ/mol.';

test('printed, ASCII and wrapped questions have blank rows and independent examples',()=>{
  for(const [guide,text] of [[compositionGuide,isotopes],[compositionGuide,aluminum],[compositionGuide,empirical],[energyGuide,propane]]){
    const plan=guide(text);
    assert.ok(plan?.prompt&&plan.example.problem&&plan.example.answer);
    assert.deepEqual(guide(text.normalize('NFKC').replaceAll('→','->').replaceAll(' ','\n')),plan);
    assert.equal(plan.steps.length,plan.example.steps.length);
    assert.doesNotMatch(JSON.stringify(plan.steps),/"(?:answer|value|result|lines|math)":/);
    for(const [measurement] of text.matchAll(/\d+\.\d+/g))assert.ok(!JSON.stringify(plan).includes(measurement),measurement);
    for(const step of plan.steps){
      assert.ok(step.title&&step.hint);
      if(step.model)continue;
      for(const row of step.rows){
        assert.match(formulaFor(step,row),/ = /);
        if(row.text)continue;
        assert.ok(row.end);
        if(row.operands)assert.equal(row.operands.length,row.operators.length+1);
        else assert.ok(row.start===row.bottom&&row.end===row.top);
      }
    }
  }
});

test('abundance uses measured masses and shows both labels when a superscript is damaged',()=>{
  const plan=compositionGuide(isotopes);
  assert.deepEqual(plan,compositionGuide(isotopes.replaceAll('⁶³','3').replace('⁶⁵','®°')));
  const light=100*(36.90-35.54)/(36.90-34.90);
  assert.equal(plan.example.answer,'Lighter isotope '+light.toFixed(1)+'%. Heavier isotope '+(100-light).toFixed(1)+'%.');
  assert.doesNotMatch(compositionGuide(isotopes.replace('62.93','34.90')).example.problem,/34\.90 u/);
});

test('limiting reagent compares two possible yields of the same product before finding mass',()=>{
  const plan=compositionGuide(aluminum);
  const damaged=aluminum.replace('of O₂,','of O,,');
  assert.equal(compositionGuide(damaged),null);
  assert.deepEqual(compositionGuide('Aluminum reacts with oxygen gas. '+damaged),plan);
  assert.deepEqual(plan.steps[0].model.left,['Al','O₂']);
  assert.deepEqual(plan.steps[2].rows.map(r=>r.end),['mol Al₂O₃','mol Al₂O₃']);
  const max=Math.min(16.2/26.98*2/4,9.60/32*2/3);
  assert.equal(plan.example.answer,'O₂ is limiting. The theoretical yield is '+(max*101.96).toPrecision(3)+' g Al₂O₃.');
  assert.doesNotMatch(compositionGuide(aluminum.replace('12.8','9.60')).example.problem,/9\.60 g/);
});

test('percent composition converts masses to mole ratios and scales all subscripts',()=>{
  const plan=compositionGuide(empirical);
  assert.deepEqual(plan.steps[0].rows.map(r=>r.end),['mol C','mol H','mol O']);
  assert.equal(plan.steps.filter(s=>s.rows.some(r=>r.text)).length,2);
  const ratios=[54.53/12.01,9.15/1.008,36.32/16.00];
  assert.deepEqual(ratios.map(x=>Math.round(x/Math.min(...ratios))),[2,4,1]);
  assert.equal(plan.example.answer,'Empirical formula C₂H₄O. Molecular formula C₄H₈O₂.');
  assert.doesNotMatch(compositionGuide(empirical.replace('180.16','88.10')).example.problem,/88\.10 g\/mol/);
});

test('reaction enthalpy alone stops at products minus reactants without inventing a mass',()=>{
  const plan=energyGuide(propane);
  assert.equal(plan.steps[0].model.left[0],'C₃H₈');
  assert.equal(plan.steps.at(-1).rows[0].operators[0],'−');
  assert.equal(plan.steps.at(-1).rows[0].end,'kJ/mol');
  assert.doesNotMatch(plan.example.problem,/sample|\d g of/);
  assert.equal(plan.example.answer,'ΔH°(rxn) = −803 kJ/mol of CH₄.');
  assert.equal(energyGuide(propane.replace('5O₂','2O₂')),null);
  assert.equal(energyGuide(propane.replace('−241.8','unknown')),null);
});

test('ambiguous, impossible and incomplete inputs pass through',()=>{
  for(const text of [
    null,'',isotopes.replace('two','three'),isotopes.replace('63.55','66.5'),isotopes.replace('62.93 amu','62.93 g'),
    aluminum.replace('10.8','0'),aluminum.replace('12.8 g','12.8 mol'),aluminum.replace('theoretical','percent'),
    empirical.replace('53.29%','5.329%'),empirical.replace('6.71% H','6.71% N'),empirical.replace('g/mol','g')
  ])assert.equal(compositionGuide(text),null,text);
});
