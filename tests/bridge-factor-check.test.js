import test from 'node:test';
import assert from 'node:assert/strict';
import {checkCalculation,numericEntry} from '../learning-overlay/bridge-factor-check.mjs';
import {quantityPlan} from '../learning-overlay/bridge-quantities.mjs';

const factor=(start,end)=>({start,top:end,bottom:start,end});
const volume=quantityPlan('Convert 250.0 mL to L.').steps[0].rows[0];
const trial=(row,...inputs)=>checkCalculation(row,inputs);

test('mL to L checks both the fraction and the student result without providing it',()=>{
  const check=(result,top='1',bottom='1000')=>trial(volume,'250.0',top,bottom,result);
  for(const bad of ['25000','0.3','0.2','0.2501','0','-0.25','1/4','1e999','','.025']){
    const note=check(bad);
    assert.equal(note.state,'retry',bad);
    assert.deepEqual(note.fields,[3]);
    assert.doesNotMatch(note.message,/0?\.250*/);
  }
  for(const correct of ['0.2500','.250','2.5e-1','2.500 × 10⁻¹']){
    assert.equal(check(correct).state,'cancel',correct);
  }
  assert.match(check('.25').message,/4 significant figures/);
  assert.deepEqual(check('250000','1000','1').fields,[1,2]);
  assert.equal(check('0.2500','2','2,000').state,'cancel');
  for(const divisor of ['0','-1','1,00','1e-600','1,000 mL','']){
    assert.deepEqual(check('.25','1',divisor).fields,[2]);
  }
});

test('powers, pressure, signed temperature differences and heat keep their own scale',()=>{
  for(const [from,to,start,top,bottom,result] of [
    ['µg','mg','250','1','1000','.250'],['cm²','m²','55','1','10,000','.0055'],
    ['nm','m','530.','1','10⁹','5.30e-7'],['mmHg','atm','748.0','1','760','.9842'],
    ['J','kJ','−482','1','1000','−.482'],['°F','°C','-18','5','9','-10'],
    ['mol','molecules','0.4','6.022 × 10²³','1','2.4088e23'],
    ['mmol NaOH','mol NaOH','4.32','1','1000','.00432']
  ]){
    const row=factor(from,to);
    assert.equal(trial(row,start,top,bottom,result).state,'cancel',from);
    assert.equal(trial(row,start,bottom,top,result).state,'retry',from);
    assert.equal(trial(row,start,top,bottom,'0').state,'retry',from);
  }
  for(const bad of ['NaN','Infinity','0x10','2+2','1e','  ','5e-400'])assert.equal(numericEntry(bad),null);
});

test('student-entered ratios allow rounded chemistry results and keep small exponents distinct',()=>{
  const row=factor('mol O₂','mol KClO₃');
  assert.equal(trial(row,'1','2','3','.667').state,'cancel');
  assert.equal(trial(row,'1','2','3','.668').state,'retry');
  assert.equal(trial(row,'1e-23','2','3','6.67e-24').state,'cancel');
  assert.equal(trial(row,'1e-23','2','3','6.67e-25').state,'retry');
  const acid={start:'mol acid',top:'',bottom:'L',end:'mol/L'};
  assert.equal(trial(acid,'0.001845','1','0.0150','0.123').state,'ratio');
  assert.equal(trial(acid,'0.001845','2','0.0150','0.246').state,'retry');
});

test('arithmetic rows check the complete numerator, including signed and zero values',()=>{
  const row=ops=>({operands:Array.from({length:ops.length+1},()=>({label:'number'})),operators:[...ops]});
  assert.equal(trial(row('÷'),'0.785','0.2500','3.14').state,'correct');
  assert.equal(trial(row('÷'),'0.785','0.2500','31.4').state,'retry');
  assert.equal(trial(row('×÷'),'2','3','4','1.5').state,'correct');
  assert.equal(trial(row('×÷'),'2','3','0','1.5').state,'retry');
  assert.equal(trial(row('−'),'4','5','−1').state,'correct');
  assert.equal(trial(row('−'),'4','4','0').state,'correct');
  assert.equal(trial(row('+'),'0.10','0.20','0.30').state,'correct');
});
