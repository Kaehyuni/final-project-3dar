import test from 'node:test';
import assert from 'node:assert/strict';
import {energyGuide} from '../learning-overlay/bridge-energy-guides.mjs';
import {formulaFor} from '../learning-overlay/bridge-formulas.mjs';
import {setupFor} from '../learning-overlay/bridge-reader.mjs';

const heat='A constant-pressure experiment uses 74.0 g of solution. Temperature rises from 18.60 °C to 21.80 °C as '+
  '0.0210 mol of reaction occurs. Use c = 4.05 J/(g·°C). Neglect heat loss. Find the reaction enthalpy per mole.';
const hess='Determine the enthalpy of formation using the three thermochemical equations. Target 4 C(s) + 2 H₂(g) → 2 C₂H₂(g).\n'+
  'C₂H₂(g) + 5/2 O₂(g) → 2 CO₂(g) + H₂O(l)    ΔH°₁ = −1299.5 kJ\n'+
  'C(s) + O₂(g) → CO₂(g)  ΔH°₂ = −393.5 kJ\n'+
  'H₂(g) + 1/2 O₂(g) → H₂O(l)   ΔH°₃ = −285.8 kJ';
const photons='A wavelength of 514 nm delivers 2.25 J. Find the energy per photon and the total number of photons emitted.';
const fuel='The complete combustion of propane is C₃H₈(g) + 5O₂(g) → 3CO₂(g) + 4H₂O(l). '+
  'Use standard enthalpies of formation −103.85 kJ/mol, −393.5 kJ/mol and −285.8 kJ/mol for the fuel, CO₂ and H₂O respectively. '+
  'Find the enthalpy of combustion per mole of fuel and total heat released by 36.0 g.';
const rows=p=>p.steps.flatMap(s=>s.rows||[]);

test('typed and scanned multi-part energy prompts keep original measurements out of all worksheet fields and examples',()=>{
  for(const [q,measurements] of [[heat,['74.0','18.60','21.80','0.0210','4.05']],
    [photons,['514','2.25']],[hess,['1299.5','393.5','285.8']],[fuel,['103.85','393.5','285.8','36.0']]]){
    const plan=setupFor(q);
    assert.deepEqual(plan,energyGuide(q));
    const ascii=q.replace(/[₀-₉]/g,x=>'₀₁₂₃₄₅₆₇₈₉'.indexOf(x)).replaceAll('→','->').replaceAll('−','-');
    assert.deepEqual(energyGuide(ascii),plan);
    assert.deepEqual(energyGuide(q.replaceAll(' ','\n')),plan);
    assert.equal(plan.steps.length,plan.example.steps.length);
    assert.doesNotMatch(JSON.stringify(plan.steps),/"(?:value|answer|math|result)":/);
    for(const v of measurements)assert.ok(!JSON.stringify(plan).includes(v),v);
    for(const step of plan.steps){
      assert.ok(step.title&&step.hint);
      if(step.model){assert.ok(step.model.elements.length);continue}
      for(const row of step.rows){
        assert.match(formulaFor(step,row),/ = /);
        if(row.text)continue;
        assert.ok(row.end);
        if(row.operands){
          assert.equal(row.operands.length,row.operators.length+1);
          assert.ok(row.operands.every(x=>x.label&&x.unit));
        }else assert.ok(row.start===row.bottom&&row.end===row.top);
      }
    }
    assert.doesNotMatch(JSON.stringify(plan.example),/undefined|NaN|Infinity/);
  }
});

test('constant pressure uses reaction heat with the opposite sign and divides by reaction amount',()=>{
  const plan=energyGuide(heat);
  assert.deepEqual(rows(plan).map(r=>r.end),['°C','J','J','kJ','kJ/mol']);
  assert.match(plan.example.steps[1].math,/868 J$/);
  assert.match(plan.example.steps[2].math,/−868 J$/);
  assert.equal(plan.example.steps[3].lines[0][3],'−0.868 kJ');
  const expected=-62*4*(24.50-21.00)/1000/.031;
  assert.ok(plan.example.answer.includes('−'+Math.abs(expected).toPrecision(3)+' kJ/mol'));
  assert.doesNotMatch(energyGuide(heat.replace('74.0','62.0')).example.problem,/62\.0 g/);
});

test('Hess example adjusts each signed reaction and cancels intermediates before summing',()=>{
  const plan=energyGuide(hess),work=plan.example.steps;
  assert.equal(rows(plan).filter(r=>r.operators?.[0]==='×').length,3);
  assert.ok(rows(plan)[3].text);
  assert.match(work[0].math,/−1 × \(−1780.6 kJ\) = \+1780.6 kJ/);
  assert.match(work[1].math,/0\.5 × .*−787\.0 kJ$/);
  assert.match(work[2].math,/2 × .*−1143\.2 kJ$/);
  assert.match(work[3].hint,/Cancel .*CO₂.*H₂O.*O₂/);
  assert.equal(work[3].math,'2 C(s) + 4 H₂(g) → 2 CH₄(g)');
  assert.ok(plan.example.answer.includes('−'+Math.abs(1780.6-1574/2-2*571.6).toFixed(1)+' kJ'));
  assert.doesNotMatch(energyGuide(hess.replace('1299.5','1780.6')).example.problem,/1780\.6/);
});

test('the photon count uses the unrounded energy per photon, including nm to m',()=>{
  const plan=energyGuide(photons);
  assert.deepEqual(rows(plan).map(r=>r.end),['m','s⁻¹','J/photon','photons']);
  assert.deepEqual(plan.example.steps[0].lines[0].slice(0,4),['486 nm','1 m','10⁹ nm','4.86 × 10⁻⁷ m']);
  const one=6.62607015e-34*299792458/486e-9;
  assert.equal(plan.example.answer,(one*1e19).toFixed(2)+' × 10⁻¹⁹ J per photon and '+(2.40/one*1e-18).toFixed(2)+' × 10¹⁸ photons.');
  assert.doesNotMatch(energyGuide(photons.replace('514','486')).example.problem,/486 nm|2\.40 J/);
});

test('combustion includes a balance check, signed products minus reactants and sample heat',()=>{
  const plan=energyGuide(fuel);
  assert.equal(plan.steps[0].model.left[0],'C₃H₈');
  assert.deepEqual(rows(plan).slice(-3).map(r=>r.end),['g/mol','mol','kJ']);
  const perMole=-394+2*(-242)-(-75),heat=perMole*8.02/(12.011+4*1.008);
  assert.equal(plan.example.answer,'ΔH°(rxn) = −'+Math.abs(perMole)+' kJ/mol of CH₄. The sample releases '+Math.abs(heat).toPrecision(3)+' kJ.');
  assert.doesNotMatch(energyGuide(fuel.replace('36.0','8.02')).example.problem,/8\.02 g/);
});

test('missing givens, unbalanced equations and single-topic questions do not select these multi-part guides',()=>{
  for(const q of [null,'',heat.replace('0.0210 mol','some'),fuel.replace('5O₂','3O₂'),fuel.replace('CO₂','CO'),
    hess.replace('1299.5 kJ','unknown'),photons.split(' and ')[0],photons.replace('nm','μm'),photons.replace('2.25 J','1.20 kJ'),
    'A salt dissolves in water at constant pressure. Find its molar enthalpy of dissolution.',
    'What is the molarity of a 0.1 mol sample in 10 mL?'])assert.equal(energyGuide(q),null,String(q));
});
