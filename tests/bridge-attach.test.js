import test from 'node:test';
import assert from 'node:assert/strict';
import {calculatorSnapshot} from '../learning-overlay/bridge-calculator.mjs';
import {calculatorFile} from '../learning-overlay/bridge-attach.mjs';
import {fileType} from '../learning-overlay/bridge-reader-guard.mjs';

test('calculator snapshots preserve the original numbers and only the corresponding display',()=>{
  const display={expression:'13.90 / 7.4',result:'1.87837837838 × 10^(0)'};
  const snapshot=calculatorSnapshot('  13.90 / 7.4  ',display);
  assert.deepEqual(snapshot,display);
  display.result='139/74';
  assert.equal(snapshot.result,'1.87837837838 × 10^(0)');
  assert.equal(calculatorSnapshot(display.expression,display).result,'139/74');
  assert.deepEqual(calculatorSnapshot('13.9 / 7.40',display),{expression:'13.9 / 7.40',result:''});
  assert.deepEqual(calculatorSnapshot('0.0100 × 2'),{expression:'0.0100 × 2',result:''});
  assert.equal(calculatorSnapshot('   ',display),null);
});

test('local image contains only the expression and optional result and wraps long input without truncation',t=>{
  const drawn=[];
  const ctx={
    measureText:value=>({width:[...value].length*33}),
    fillRect(){},
    fillText(value,x,y){
      assert.ok(x+ctx.measureText(value).width<=canvas.width&&y<canvas.height);
      drawn.push(value);
    }
  };
  const canvas={getContext:()=>ctx,toDataURL:()=> 'data:image/png;base64,iVBORw0KGgo='};
  globalThis.document={createElement(tag){assert.equal(tag,'canvas');return canvas;}};
  t.after(()=>{delete globalThis.document;});
  const input={expression:'13.9/7.4',result:'1.87837837838'};
  const file=calculatorFile(input);
  assert.equal(file.name,'calculator.png');
  assert.equal(file.type,'image/png');
  assert.equal(fileType(file),'image');
  assert.deepEqual(drawn,['Expression',input.expression,'Display',input.result]);
  drawn.length=0;
  const expression='0.0100 × '.repeat(24)+'2.00';
  calculatorFile({expression,result:''});
  assert.equal(drawn[0],'Expression');
  assert.equal(drawn.slice(1).join(''),expression);
  assert.equal(canvas.height,0);
  assert.throws(()=>calculatorFile({expression:'1/3',result:'3'.repeat(3000)}),/too long/);
});
