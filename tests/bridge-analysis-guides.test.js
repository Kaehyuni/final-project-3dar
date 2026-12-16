import test from 'node:test';
import assert from 'node:assert/strict';
import {analysisGuide,continuedAnalysis} from '../learning-overlay/bridge-analysis-guides.mjs';
import {countAtoms,ionicSkeleton,parseEquation} from '../learning-overlay/bridge-atoms.mjs';
import {formulaFor} from '../learning-overlay/bridge-formulas.mjs';
import {setupFor} from '../learning-overlay/bridge-reader.mjs';
import {checkCounts} from '../learning-overlay/bridge-worked.mjs';

const combustion='A 0.2500 g sample containing only carbon, hydrogen, and oxygen gives 0.3664 g of CO₂ and 0.1500 g of H₂O in complete combustion. Its molar mass is 180.16 g/mol. Find the empirical formula and molecular formula.';
const precipitate='Mix 40.0 mL of 0.250 M Pb(NO₃)₂ with 60.0 mL of 0.300 M KI. Write the net ionic equation and calculate the theoretical yield.';
const peroxide='In acidic solution, 20.00 mL of H₂O₂ is titrated with 28.40 mL of 0.0250 M KMnO₄. Write the net ionic equation and determine the molarity of H₂O₂.';
const rows=p=>p.steps.flatMap(s=>s.rows||[]);
const skeleton=p=>p.steps.find(s=>s.model).model;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+' ≠ '+b);

test('combustion analysis, precipitation and redox keep a complete guide with changed measurements, OCR wraps or plain digits',()=>{
  for(const [question,variant,measurements] of [
    [combustion,'Combustion of 1.543 g of C_xH_yO_z produces 2.130 g carbon dioxide and 0.922 g water. Use 128.25 g/mol to find the empirical and molecular formulas.', ['0.2500','0.3664','0.1500','180.16']],
    [precipitate,'Combine 32.0 mL of 0.105 M potassium iodide and 11.0 mL of 0.145 M lead(II) nitrate. Write a net ionic equation and find the mass of the precipitate.', ['40.0','0.250','60.0','0.300']],
    [peroxide,'In acid, 17.20 mL of 0.0350 M potassium permanganate reacts with 22.00 mL of hydrogen peroxide. Balance the net ionic equation and calculate the concentration of hydrogen peroxide.', ['20.00','28.40','0.0250']]
  ]){
    const plan=analysisGuide(question);
    assert.ok(plan?.steps.length&&plan.example?.problem&&plan.example.steps.length&&plan.example.answer);
    assert.deepEqual(setupFor(question),plan);
    assert.deepEqual(analysisGuide(variant),plan);
    assert.deepEqual(analysisGuide(question.replace(/[₀-₉]/g,x=>'₀₁₂₃₄₅₆₇₈₉'.indexOf(x)).replaceAll(' ','\n')),plan);
    for(const x of measurements)assert.ok(!JSON.stringify(plan).includes(x),x);
    assert.doesNotMatch(JSON.stringify(plan.steps),/"(?:value|result|answer|math)":/);
    assert.doesNotMatch(JSON.stringify(plan.example),/undefined|NaN|Infinity/);
    for(const step of plan.steps)for(const row of step.rows||[]){
      assert.ok(formulaFor(step,row));
      if(row.text)continue;
      assert.match(formulaFor(step,row),/ = /);
      assert.ok(row.end);
      if(row.operands){
        assert.equal(row.operators.length+1,row.operands.length);
        assert.ok(row.operands.every(o=>o.unit&&o.label));
      }else{
        assert.ok(row.start&&row.bottom);
        assert.equal(row.reverse,false);
        if(row.top)assert.deepEqual([row.bottom,row.top],[row.start,row.end]);
        else assert.deepEqual([row.bottom,row.end],['L','mol/L']);
      }
    }
    for(const [amount,top,bottom,result,cancel] of plan.example.steps.flatMap(s=>s.lines||[])){
      assert.ok(amount.endsWith(cancel)&&bottom.endsWith(cancel));
      close(parseFloat(amount)*parseFloat(top)/parseFloat(bottom),parseFloat(result));
    }
  }
});

test('oxygen by difference and the molecular scale use the example compound only',()=>{
  const plan=analysisGuide(combustion),r=rows(plan);
  assert.deepEqual(r.map(x=>x.end||'entry'),[
    'mol CO₂','mol C','mol H₂O','mol H','g C','g H','g O','mol O',
    'ratio','ratio','ratio','entry','g/mol','factor','entry'
  ]);
  assert.deepEqual(r[6].operators,['−','−']);
  assert.deepEqual(r[13].operands.map(x=>x.label),['Molecular','Empirical']);
  const carbon=1.7604/44.01,hydrogen=2*.72064/18.016;
  const oxygen=(.88104-carbon*12.01-hydrogen*1.008)/16;
  close(carbon/oxygen,2);
  close(hydrogen/oxygen,4);
  close(88.104/(2*12.01+4*1.008+16),2);
  assert.match(plan.example.answer,/C₂H₄O.*C₄H₈O₂/);
  assert.doesNotMatch(JSON.stringify(plan.steps),/C₂H₄O|C₄H₈O₂|CH₂O|C₆H₁₂O₆/);
});

test('precipitation checks the two reagent routes, zero net charge and example limiting ion',()=>{
  const p=analysisGuide(precipitate),model=skeleton(p);
  assert.deepEqual(model.left,['Pb²⁺','I⁻']);
  assert.deepEqual(model.right,['PbI₂']);
  assert.deepEqual(countAtoms(model,[1,2],[1]),{Pb:[1,1],I:[2,2],Charge:[0,0]});
  const counts={Pb:['1','1'],I:['2','2'],Charge:['0','0']};
  assert.match(checkCounts(model,['1','2','1'],counts),/^Balanced/);
  assert.match(checkCounts(model,['1','2','1'],{...counts,Charge:['0','']}),/Enter.*Charge/i);
  assert.deepEqual(rows(p).map(r=>r.end),['L','mol Pb²⁺','L','mol I⁻','mol PbI₂','mol PbI₂','g PbI₂']);
  assert.equal(p.example.steps[0].math,'Ca²⁺(aq) + 2 F⁻(aq) → CaF₂(s)');
  const fromCalcium=.025*.180,fromFluoride=.035*.200/2;
  assert.ok(fromFluoride<fromCalcium);
  assert.ok(p.example.answer.includes((fromFluoride*78.08).toPrecision(3)+' g CaF₂'));
  assert.match(p.example.answer,/Fluoride is limiting/);
});

test('acidic redox checks both atoms and charge, then uses the student ratio and original sample volume',()=>{
  const p=analysisGuide(peroxide),model=skeleton(p);
  assert.deepEqual(model.left,['MnO₄⁻','H₂O₂','H⁺']);
  assert.deepEqual(model.right,['Mn²⁺','O₂','H₂O']);
  assert.equal(rows(p).filter(r=>r.text).length,2);
  assert.deepEqual(rows(p).slice(-5).map(r=>r.end),['L','mol MnO₄⁻','mol H₂O₂','L','mol/L']);
  const correct={Mn:[2,2],O:[18,18],H:[16,16],Charge:[4,4]};
  assert.deepEqual(countAtoms(model,[2,5,6],[2,5,8]),correct);
  const values=['2','5','6','2','5','8'];
  const counts={Mn:['2','2'],O:['18','18'],H:['16','16'],Charge:['+4','4']};
  assert.match(checkCounts(model,values,counts),/^Balanced/);
  assert.match(checkCounts(model,values,{...counts,Charge:['−4','4']}),/charge.*reactants/i);
  // All atoms match in this incorrect trial. It must fail on charge alone.
  const trial={Mn:['2','2'],O:['18','18'],H:['12','12'],Charge:['0','4']};
  assert.match(checkCounts(model,['2','5','2','2','6','6'],trial),/differ for Charge/);
  assert.doesNotMatch(JSON.stringify(p.steps),/2 MnO₄⁻|5 H₂O₂|0\.001775|0\.08875/);
  const example=ionicSkeleton(['MnO₄⁻','H⁺','Fe²⁺'],['Mn²⁺','H₂O','Fe³⁺']);
  assert.deepEqual(countAtoms(example,[1,8,5],[1,4,5]),{Mn:[1,1],O:[4,4],H:[8,8],Fe:[5,5],Charge:[17,17]});
  assert.match(p.example.steps[2].math,/5 Fe²⁺.*5 Fe³⁺/);
  assert.ok(p.example.answer.includes((.015*.018*5/.030).toPrecision(3)+' M'));
});

test('a cropped redox prompt reuses an explicit concentration goal only when the titrant is known',()=>{
  const stem='The concentration of hydrogen peroxide (H₂O₂) is determined by titrating in acid. A 16.00 mL sample requires 18.75 mL of 0.0165 M KMnO₄ to reach the endpoint.';
  const plan=analysisGuide(stem);
  assert.deepEqual(setupFor(stem),plan);
  assert.deepEqual(plan.steps,analysisGuide(peroxide).steps);
  assert.match(plan.statedGoal,/concentration of hydrogen peroxide/i);
  const lesson={source:stem,plan};
  const tasks='1. Write the balanced net ionic equation for this redox reaction in acidic solution.\n2. Calculate the molarity of the H₂O₂ solution.';
  const paired=continuedAnalysis(tasks,lesson);
  assert.equal(paired.contextSource,stem+'\n\n'+tasks);
  assert.deepEqual(paired.steps,plan.steps);
  assert.equal(continuedAnalysis(tasks),null);
  assert.equal(continuedAnalysis('Use 12.5 mL. '+tasks,lesson),null);
  assert.equal(continuedAnalysis(tasks.replace('H₂O₂','KMnO₄'),lesson),null);
  for(const q of [
    stem.replace('is determined by titrating','changes'),
    stem.replace('0.0165 M KMnO₄','KMnO₄'),
    stem+' Explain the color change.',
    stem+' What mass of permanganate is needed?',
    stem+' Write a net ionic equation and find the concentration of KMnO₄.',
    stem.replace('0.0165 M KMnO₄','0.0165 M H₂O₂').replace('sample','sample of KMnO₄')+' Write a net ionic equation.'
  ])assert.equal(analysisGuide(q),null,q);
});

test('signed negative charge totals accept both minus glyphs and reject incorrect or missing signs',()=>{
  const model=ionicSkeleton(['SO₄²⁻','H⁺'],['HSO₄⁻']);
  assert.deepEqual(countAtoms(model,[1,1],[1]),{S:[1,1],O:[4,4],H:[1,1],Charge:[-1,-1]});
  const check=Charge=>checkCounts(model,['','',''],{S:['1','1'],O:['4','4'],H:['1','1'],Charge});
  assert.match(check(['−1','-1']),/^Balanced/);
  assert.match(check(['-1','1']),/charge.*products/i);
  assert.match(check(['+1','-1']),/charge.*reactants/i);
  assert.match(check(['−','-1']),/Enter.*Charge/i);
  assert.equal(parseEquation('SO₄²⁻ + H⁺ → HSO₄⁻'),null);
});

test('decline unsupported compositions, units, reagents, media and reversed redox targets',()=>{
  for(const q of [
    '',null,'x'.repeat(2001)+combustion,
    combustion.replace('hydrogen, and oxygen','hydrogen, and nitrogen'),combustion.replace('180.16 g/mol','unknown'),
    combustion.replace('0.3664 g','0.3664 mg'),combustion.replace('molecular formula','molecular geometry'),
    precipitate.replace('KI','KCl'),precipitate.replace('0.250 M','0.250 mM'),precipitate.replace('Pb(NO₃)₂','AgNO₃'),
    peroxide.replace('KMnO₄','K₂Cr₂O₇'),peroxide.replace('0.0250 M','0.0250 mM'),peroxide.replace('28.40 mL','0.02840 L'),
    peroxide.replace('acidic','basic'),peroxide.replace('acidic','neutral'),peroxide+' MnO₂ is produced.',
    'In acid, 26.00 mL of 0.150 M H₂O₂ reacts with 21.0 mL KMnO₄. Write the net ionic equation and find the concentration of KMnO₄.'
  ])assert.equal(analysisGuide(q),null,String(q).slice(0,140));
});
