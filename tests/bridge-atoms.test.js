import test from 'node:test';
import assert from 'node:assert/strict';
import {parseEquation,countAtoms} from '../learning-overlay/bridge-atoms.mjs';

test('atom worksheet keeps formulas and element order but discards submitted coefficients',()=>{
  const model=parseEquation('Balance C2H6 + O2 -> CO2 + H2O');
  assert.deepEqual(model,{left:['C₂H₆','O₂'],right:['CO₂','H₂O'],elements:['C','H','O']});
  assert.deepEqual(parseEquation('Can you balance this chemical equation: 4 C₂H₆(g) + 5O₂ (g) → CO₂(g) + H₂O(l)?'),model);
  assert.deepEqual(parseEquation('Balance this: C2H6 + O2 -> CO2 + H2O'),model);
  assert.deepEqual(countAtoms(model,[1,1],[1,1]),{C:[2,1],H:[6,2],O:[2,3]});
  assert.deepEqual(countAtoms(model,[3,5],[2,1]),{C:[6,2],H:[18,2],O:[10,5]});
  assert.deepEqual(model.elements,['C','H','O']);
});

test('groups multiply every atom, repeated elements accumulate, and phases are excluded',()=>{
  const grouped=parseEquation('Balance the equation: Ca(OH)₂(aq) + HCl(aq) ⟶ CaCl2(aq) + H2O(l).');
  assert.deepEqual(grouped.left,['Ca(OH)₂','HCl']);
  assert.deepEqual(grouped.elements,['Ca','O','H','Cl']);
  assert.deepEqual(countAtoms(grouped,[1,1],[1,1]),{Ca:[1,1],O:[2,1],H:[3,2],Cl:[1,2]});
  const nested=parseEquation('Ca(CH3(CH2)2COO)2 -> Ca + C + H2 + O2');
  assert.deepEqual(countAtoms(nested,[1],[1,1,1,1]),{Ca:[1,1],C:[8,1],H:[14,2],O:[4,2]});
  const repeated=parseEquation('Count atoms in C12H22O11 + O2 => CO2 + H2O');
  assert.equal(repeated.left[0],'C₁₂H₂₂O₁₁');
  assert.deepEqual(countAtoms(repeated,[1,1],[1,1]),{C:[12,1],H:[22,2],O:[13,3]});
});

test('manual and Unicode input preserve case and first appearance across both sides',()=>{
  const model=parseEquation('H₃PO₄(aq)+NaOH(aq)=Na₃PO₄(aq)+H₂O(l)');
  assert.deepEqual(model,{left:['H₃PO₄','NaOH'],right:['Na₃PO₄','H₂O'],elements:['H','P','O','Na']});
  assert.deepEqual(countAtoms(model,[1,1],[1,1]),{H:[4,2],P:[1,1],O:[5,5],Na:[1,3]});
  const missing=parseEquation('Co + CO -> Co + CO₂ + H₂O');
  assert.deepEqual(missing.elements,['Co','C','O','H']);
  assert.deepEqual(countAtoms(missing,[1,1],[1,1,1]),{Co:[1,1],C:[1,1],O:[1,3],H:[0,2]});
});

test('reject malformed equations, uncertain OCR, charged species and unsupported notation',()=>{
  for(const text of [
    null,{},'','Balance the equation','C2H6 + O2','H2 ->',' -> O2','H2 + -> H2','H2 -> H -> H2',
    'H2 + O2 -> H2O and explain','H2 + Xx2 -> H2Xx','h2 + o2 -> h2o','H; PO, + NaOH -> Na3PO4 + H2O',
    'H+ + OH- -> H2O','Fe³⁺ + Cl⁻ → FeCl3','Na+(aq)+Cl-(aq) -> NaCl(aq)','H₂ + O² → H₂O',
    'CuSO4·5H2O -> CuSO4 + H2O','H2 + 1/2 O2 -> H2O','0H2+O2->H2O','H02+O2->H2O',
    'H0+O2->H2O','H2 O2 -> H2O','Ca(OH2 -> Ca + OH','CaOH)2 -> Ca + OH','Mg()2 -> Mg',
    'Na(unknown) -> Na','C + O2 -> CO2 <script>','('.repeat(50)+'H'+')'.repeat(50)+'->H',
    'H+'.repeat(20)+'H->H2','H'.repeat(2001)+'->H'
  ])assert.equal(parseEquation(text),null,String(text).slice(0,100));
});

test('invalid and incomplete trial inputs never generate partial counts',()=>{
  const model=parseEquation('Mg + O2 -> MgO');
  for(const bad of [null,[],[1],[1,1,1],[1,0],[1,-1],[1,1.5],[1,NaN],[1,Infinity],['1',1],[,1],[1,Number.MAX_SAFE_INTEGER]]){
    assert.equal(countAtoms(model,bad,[1]),null);
  }
  assert.equal(countAtoms(model,[1,1],['']),null);
  assert.equal(countAtoms(null,[1],[1]),null);
  assert.equal(countAtoms({left:['Xx'],right:['H']},[1],[1]),null);
  assert.deepEqual(countAtoms(parseEquation('H2 + O2 -> H2O'),[4,2],[4]),{H:[8,8],O:[4,4]});
});

test('manual counting distinguishes an atom tally error from an unbalanced or reducible trial',async()=>{
  const {checkCounts}=await import('../learning-overlay/bridge-worked.mjs');
  const model=parseEquation('H2 + O2 -> H2O');
  const blank=['','',''];
  assert.match(checkCounts(model,blank,{H:['2','2'],O:['1','1']}),/Recount O.*reactants/);
  assert.match(checkCounts(model,blank,{H:['2','2'],O:['2','1']}),/still differ for O/);
  assert.match(checkCounts(model,['1','1/2','1'],{H:['2','2'],O:['1','1']}),/clear the fractions/);
  assert.match(checkCounts(model,['4','2','4'],{H:['8','8'],O:['4','4']}),/smallest whole-number/);
  assert.match(checkCounts(model,['2','1','2'],{H:['4','4'],O:['2','2']}),/^Balanced/);
});

test('manual setup exposes no coefficient or worksheet result in a titration',async()=>{
  const {setupFor}=await import('../learning-overlay/bridge-reader.mjs');
  const {checkCalculation}=await import('../learning-overlay/bridge-factor-check.mjs');
  const x=setupFor('Find the molarity of 25.00 mL H3PO4. Complete neutralization requires 32.00 mL 0.180 M NaOH.');
  assert.equal(x.steps.length,4);
  assert.deepEqual(x.steps[0].model.elements,['H','P','O','Na']);
  assert.match(checkCalculation(x.steps[2],['0.015','1','3','0.005']).message,/mol NaOH cancels/);
  assert.equal(checkCalculation(x.steps[2],['0.015','1','3','0.05']).state,'retry');
  assert.doesNotMatch(JSON.stringify(x.steps),/25\.00|32\.00|0\.180|0\.00576|0\.00192|0\.0768|3 NaOH/);
  assert.equal(x.example.answer,'0.0900 M H₂SO₄ (3 significant figures)');
});
