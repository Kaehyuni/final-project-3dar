import test from 'node:test';
import assert from 'node:assert/strict';
import {scriptText,typedScript,wrapQuestion} from '../learning-overlay/bridge-script-editor.mjs';

test('convert selected digits and signed exponents without changing other text',()=>{
  assert.equal(scriptText('0123456789','sub'),'₀₁₂₃₄₅₆₇₈₉');
  assert.equal(scriptText('−18','sup'),'⁻¹⁸');
  assert.equal(scriptText('3+','sup'),'³⁺');
  assert.equal(scriptText('₄-','sup'),'⁴⁻');
  assert.equal(scriptText('²','sub'),'₂');
  for(const text of ['','O2','A','2.0',' 12','^2','q_soln'])assert.equal(scriptText(text,'sub'),null);
});

test('keyboard shortcuts work for charges and powers without swallowing the next term',()=>{
  let text='',mode=null;
  for(const key of 'H_2O SO_4^2- Fe^3+ 10^-18 2^3+4 H_2+O_2 q_soln'){
    const edit=typedScript(text,key,mode);
    text=edit?text.slice(0,text.length-edit.replace)+edit.value:text+key;
    mode=edit?.mode;
  }
  assert.equal(text,'H₂O SO₄²⁻ Fe³⁺ 10⁻¹⁸ 2³+4 H₂+O₂ q_soln');
});

test('wrap questions and clear stale horizontal scroll without moving the vertical position',()=>{
  const field=Object.assign(new EventTarget(),{form:new EventTarget(),scrollTop:52});
  wrapQuestion(field);
  assert.equal(field.wrap,'soft');
  for(const type of ['input','focus','scroll','submit']){
    field.scrollLeft=39;
    (type==='submit'?field.form:field).dispatchEvent(new Event(type));
    assert.equal(field.scrollLeft,0);
    assert.equal(field.scrollTop,52);
  }
});
