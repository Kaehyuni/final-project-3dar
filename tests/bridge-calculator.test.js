import test from 'node:test';
import assert from 'node:assert/strict';
import {calculatorPosition} from '../learning-overlay/bridge-calculator.mjs';

test('calculator opens on the right under the workspace header and keeps an in-bounds drag',()=>{
  const view={width:1280,height:780,offsetLeft:0,offsetTop:0};
  const box={width:344,height:450};
  assert.deepEqual(calculatorPosition(view,box,null,60),{x:924,y:72});
  const dragged={x:121,y:183};
  assert.deepEqual(calculatorPosition(view,box,dragged,60),dragged);
});

test('phone bounds follow the visible viewport after zooming or opening the keyboard',()=>{
  const view={width:330,height:315,offsetLeft:42,offsetTop:115};
  const box={width:304,height:240};
  assert.deepEqual(calculatorPosition(view,box,{x:-44,y:-99},115),{x:48,y:121});
  assert.deepEqual(calculatorPosition(view,box,{x:1220,y:600},115),{x:62,y:184});
  assert.deepEqual(calculatorPosition(view,box,null,115),{x:62,y:121});
});
