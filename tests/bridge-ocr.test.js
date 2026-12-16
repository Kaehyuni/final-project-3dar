import test from 'node:test';
import assert from 'node:assert/strict';
import {calculatorDisplay,readDisplay,divisionGlyph,enhanceContrast,loweredDigit,checkDivisions} from '../learning-overlay/bridge-ocr.mjs';

const input=(line,result)=>calculatorDisplay({text:[
  ':: Calculator - x','Math expression',line,'Operation Answer format','Calculate  Decimal',result,
  '1. 16.2 + 2.7 = 6','7 8 9 + (','4 5 6 x )','1 2 3 = X'
].join('\n'),confidence:93});

test('calculator input and displayed value take precedence over worked steps and keypad',()=>{
  assert.deepEqual(readDisplay(input('16.2/2.7','6'),{text:'16.2 ÷ 2.7',confidence:91}),
    {text:'16.2/2.7 = 6',calculator:true,confidence:93,uncertain:false});
  assert.equal(readDisplay(input('(8.50-1.5)*3','')).text,'(8.50-1.5)*3');
  assert.equal(readDisplay(input('100 + 23','123')).text,'100 + 23 = 123');
  const phone=calculatorDisplay({text:'0.65 × 2.0\n1.3\n789 +\n4 56 x\n123 =',confidence:91});
  assert.equal(readDisplay(phone).text,'0.65 × 2.0 = 1.3');
});

test('calculator split inputs and conflicting scans trigger review without deducing the intended operation',()=>{
  const missing=readDisplay(input('16.2\n2.7','6'));
  assert.equal(missing.uncertain,true);
  assert.equal(missing.text,'16.2\n2.7 = 6');
  const conflict=readDisplay(input('1.35+2.00','3.35'),{text:'1.35/2.00',confidence:62});
  assert.equal(conflict.uncertain,true);
  assert.equal(conflict.text,'1.35+2.00 = 3.35');
  const low=readDisplay(input('135/200','0.675'),{text:'1.35/2.00',confidence:98});
  assert.equal(low.uncertain,true);
  assert.equal(low.text,'1.35/2.00 = 0.675');
});

test('ordinary questions, calculator mentions and numbers alone do not become calculator screens',()=>{
  for(const text of ['Use a calculator. What is the density?','1 2 3\n4 5 6\n7 8 9','What is the result?\n7 8 9 +\n4 5 6 -',
    '12.0 g / 3.2 mL = 3.75 g/mL','Math expression for molarity?','Calculate 7 8 9 + 4 5 6']){
    assert.equal(calculatorDisplay({text}),null,text);
  }
});

const glyph=rows=>({width:rows[0].length,height:rows.length,
  data:new Uint8ClampedArray(Array.from(rows.join(''),c=>c==='#'?[0,0,0,255]:[255,255,255,255]).flat())});

test('only visible separated dots and a horizontal bar can disambiguate a division sign',()=>{
  const division=glyph(['...##...','...##...','........','########','........','...##...','...##...']);
  const plus=glyph(['...##...','...##...','...##...','########','...##...','...##...','...##...']);
  assert.equal(divisionGlyph(division),true);
  assert.equal(divisionGlyph(plus),false);
  assert.equal(divisionGlyph(glyph(['##......','........','########','........','......##'])),false);
  const source={getContext:()=>({getImageData:x=>x===0?division:plus})};
  const sign=x=>({text:'+',bbox:{x0:x,x1:x+8,y0:0,y1:7}});
  const lines=[{words:[{symbols:[sign(0),sign(28)]}]}];
  assert.equal(checkDivisions('4 + 2 + 6',lines,source),'4 ÷ 2 + 6');
  assert.equal(checkDivisions('4 + 2',lines,source),'4 + 2');
});

test('contrast retry preserves alpha and never creates marks on a blank page',()=>{
  const page=new Uint8ClampedArray([200,200,200,255,235,235,235,255,235,235,235,255]);
  enhanceContrast(page);
  assert.deepEqual([...page],[0,0,0,255,255,255,255,255,255,255,255,255]);
  const blank=new Uint8ClampedArray(400).fill(255);
  enhanceContrast(blank);
  assert.ok(blank.every(value=>value===255));
});

test('a lowered, separated 9 resembling the unit g requires confirmation',()=>{
  const shape=(x,y)=>({text:'9',bbox:{x0:x,y0:y,x1:x+12,y1:y+20}});
  const testLine=s=>[{words:[{symbols:[shape(0,0),s]}]}];
  assert.equal(loweredDigit(testLine(shape(21,5))),true);
  assert.equal(loweredDigit(testLine(shape(14,0))),false);
});
