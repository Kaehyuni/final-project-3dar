import test from 'node:test';
import assert from 'node:assert/strict';
import {glyphFeature,restoreNotation} from '../learning-overlay/bridge-notation.mjs';
import {restoreSubscripts,subscriptCandidates} from '../learning-overlay/bridge-subscripts.mjs';

// Simulate independently recognized glyphs and Tesseract's word boxes.
// '_' and '^' place just the next glyph below or above the baseline.
function row(text,print=text,base=32){
  const marks=[],words=[],raw=text.split(' ');
  let x=8;
  function mark(char,left,top,width,height,level){
    marks.push({char,left,top,width,height,right:left+width-1,bottom:top+height-1,level,score:.03});
  }
  for(const [i,token] of print.split(' ').entries()){
    const x0=x;
    for(const [,script,char] of token.matchAll(/([_^]?)(.)/gu)){
      if(script==='_')mark(char,x,base-8,9,15,'low');
      else if(script==='^')mark(char,x,base-24,9,12,'high');
      else if(char==='='){
        mark('−',x,base-15,14,2);
        mark('−',x,base-9,14,2);
      }else if(char==='½'){
        mark('−',x,base-11,16,2);
        mark('1',x+3,base-28,9,14);
        mark('2',x+3,base-6,9,14);
      }else mark(char,x,base-23,14,24);
      x=marks.at(-1).right+3;
    }
    words.push({text:raw[i],bbox:{x0,x1:x-2,y0:base-25,y1:base+8}});
    x+=12;
  }
  return {
    line:{text,words,bbox:{x0:0,x1:x,y0:base-28,y1:base+8}},
    band:{marks,base,height:24,top:base-28,bottom:base+7}
  };
}
function scan(...rows){
  const lines=rows.map(r=>r.line);
  return {text:lines.map(l=>l.text).join('\n'),blocks:[{paragraphs:[{lines}]}]};
}

test('nine-pixel subscripts retain their shapes when compared with full-size glyphs',()=>{
  function pixels(rows,scale){
    const width=rows[0].length*scale,height=rows.length*scale,ink=[];
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      if(rows[Math.floor(y/scale)][Math.floor(x/scale)]==='#')ink.push(y*width+x);
    }
    return glyphFeature({left:0,top:0,width,height,ink},width).pixels;
  }
  const three=['.###.','#...#','....#','...#.','..##.','....#','....#','#...#','.###.'];
  const four=['...#.','..##.','.#.#.','.#.#.','#..#.','#..#.','#####','...#.','...#.'];
  const error=(a,b)=>a.reduce((sum,x,i)=>sum+(x-b[i])**2,0)/a.length;
  for(const numeral of [three,four]){
    assert.ok(error(pixels(numeral,1),pixels(numeral,4))<.01);
  }
  assert.ok(error(pixels(three,1),pixels(four,4))>.17);
});

test('distinguish lowered atom counts from raised ion charges and preserve measured digits',()=>{
  const r=row('Use 12.50 mL of CaCl, with Fe3+ and Cl-','Use 12.50 mL of CaCl_2 with Fe^3^+ and Cl^−');
  assert.deepEqual(restoreNotation(scan(r),[r.band]),{
    text:'Use 12.50 mL of CaCl₂ with Fe³⁺ and Cl⁻',review:false
  });
});

test('protect a decimal measurement and flag any change to a visible formula digit',()=>{
  const r=row('2.50M H2O','H_2O H_2O');
  assert.deepEqual(restoreNotation(scan(r),[r.band]),{text:'2.50M H₂O',review:false});
  const conflict=row('CO3','CO_2');
  assert.deepEqual(restoreNotation(scan(conflict),[conflict.band]),{text:'CO₂',review:true});
});

test('a disconnected dot over a lowered stem distinguishes italic i from digit 1',()=>{
  const r=row('T1 for CxHyOz','T_1 for C_xH_yO_z');
  const stem=r.band.marks[1];
  r.band.marks.splice(2,0,{char:'?',left:stem.left+2,right:stem.left+4,width:3,
    top:stem.top-6,bottom:stem.top-4,height:3});
  assert.equal(restoreNotation(scan(r),[r.band]).text,'T_i for C_xH_yO_z');
});

test('only a compact centered mark in a compound unit becomes a multiplication dot',()=>{
  const r=row('H2O 4.184 J/(g-°C) 25-5','H_2O 4.184 J/(g-°C) 25-5');
  for(const word of r.line.words.slice(2)){
    const x0=word.bbox.x0+24;
    word.symbols=[{text:'-',bbox:{x0,x1:x0+4,y0:20,y1:24}}];
  }
  assert.equal(restoreNotation(scan(r),[r.band]).text,'H₂O 4.184 J/(g·°C) 25-5');
  r.line.words[2].symbols[0].bbox.x1+=9;
  assert.equal(restoreNotation(scan(r),[r.band]).text,'H₂O 4.184 J/(g-°C) 25-5');
});

test('rejoin a split specific heat unit without shifting the formula or the next measurement',()=>{
  const r=row('4.184 J/(g -° C) NH,NO; 12.50 g','4.184 J/(g -° C) NH_4NO_3 12.50 g');
  const split=r.line.words[2];
  split.bbox.y0=13;
  split.bbox.y1=25;
  split.symbols=[{text:'-',bbox:{x0:split.bbox.x0,x1:split.bbox.x0+5,y0:20,y1:25}}];
  assert.equal(restoreNotation(scan(r),[r.band]).text,'4.184 J/(g·°C) NH₄NO₃ 12.50 g');
  split.symbols[0].bbox.x1+=10;
  assert.equal(restoreNotation(scan(r),[r.band]).text,'4.184 J/(g -° C) NH₄NO₃ 12.50 g');
});

test('resolve a joined italic index only when the base and complete letter group agree',()=>{
  const r=row('heat (q,,) and (AH)','heat (q_s_o_l_n) and (ΔH_s_o_l_n)');
  const marks=r.band.marks;
  const first=marks.findIndex(m=>m.level==='low');
  // The digit classifier alone would read 80. The joined ln spans one box.
  marks[first].letter={char:'s',score:.11};marks[first].char='8';
  marks[first+1].letter={char:'o',score:.08};marks[first+1].char='0';
  const joined=marks[first+2];
  joined.char='?';joined.score=.32;
  joined.letter={char:'ln',score:.04};joined.right=marks[first+3].right;
  marks.splice(first+3,1);
  assert.equal(restoreNotation(scan(r),[r.band]).text,'heat (q_soln) and (ΔH_soln)');
  joined.letter.score=.35;
  assert.equal(restoreNotation(scan(r),[r.band]).text,'heat (q,,) and (ΔH_soln)');
  for(const raw of ['q2','q_sys','AH','q=3.50']){
    const conflict=row(raw,'q_s_o_l_n');
    assert.equal(restoreNotation(scan(conflict),[conflict.band]),undefined);
  }
});

test('restore a reaction, stacked fraction, and enthalpy label with its original unit suffix',()=>{
  const r=row('CO + 1/2 O2 - CO2 AH = -283.0 kJ/mol','CO + ½ O_2 → CO_2 ΔH^°_r_x_n = −283.0 kJ');
  const result=restoreNotation(scan(r),[r.band]);
  assert.equal(result.text.replace(/ +/g,' '),'CO + 1/2 O₂ → CO₂ ΔH°_rxn = −283.0 kJ/mol');
  assert.equal(result.review,true);
});

test('insert a missing complete equation between neighboring lines only with review',()=>{
  const data=scan(row('Balance'),row('Then count oxygen','Then count oxygen',132));
  const {band}=row('','2H_2 + O_2 → 2H_2O',82);
  const result=restoreNotation(data,[band]);
  assert.deepEqual(result.text.split(/\n+/),['Balance','2H₂ + O₂ → 2H₂O','Then count oxygen']);
  assert.equal(result.review,true);
  band.marks.at(-1).score=.6;
  assert.equal(restoreNotation(data,[band]),undefined);
  assert.equal(restoreNotation(data,[row('','Xx_2 + O_2 → XxO_2',82).band]),undefined);
});

test('insert a missing equation without overwriting corrections at the same offset',()=>{
  const title=row('Heat');
  const equation=row('','2KClO_3(s) → 2KCl(s) + 3O_2(g)',82);
  const line=row('O, at 25.0°C','O_2 at 25.0°C',132);
  const result=restoreNotation(scan(title,line),[title.band,equation.band,line.band]);
  assert.deepEqual(result,{text:'Heat\n2KClO₃(s) → 2KCl(s) + 3O₂(g)\nO₂ at 25.0°C',review:true});
});

test('recover exponent signs, preposed mass numbers and a raised orbital occupation',()=>{
  const line=row('isotope 3X 2.17 x 107# J 3d>','isotope ^6^3X 2.17 x 10^−^1^8 J 3d^5');
  assert.deepEqual(restoreNotation(scan(line),[line.band]),{
    text:'isotope ⁶³X 2.17 x 10⁻¹⁸ J 3d⁵',review:true
  });
});

test('skip ambiguous line geometry and avoid duplicating OCR lines with failed text alignment',()=>{
  const {band}=row('','H_2 + Cl_2 → 2HCl',82);
  assert.equal(restoreNotation(scan(row('First','First',82),row('Second','Second',82)),[band]),undefined);
  const data=scan(row('First'),row('Unreadable','Unreadable',82));
  data.text='First\nDifferent text';
  assert.equal(restoreNotation(data,[band]),undefined);
  assert.equal(restoreNotation({text:'First'},[band]),undefined);
});

test('skip one misaligned OCR line without losing later subscript positions',()=>{
  const first=row('C, extra'),second=row('H,',undefined,82);
  for(const {line} of [first,second]){
    const y=line.bbox.y1-8;
    line.baseline={x0:0,x1:120,y0:y,y1:y};
    line.words[0].symbols=[{text:line.text[0],bbox:{x0:0,x1:20,y0:y-30,y1:y}},
      {text:',',bbox:{x0:21,x1:32,y0:y-14,y1:y+6}}];
  }
  first.line.words[1].symbols=[{text:'?'}];
  const data=scan(first,second);
  const hits=subscriptCandidates(data);
  assert.deepEqual(hits.map(hit=>hit.start),[data.text.lastIndexOf(',')]);
});

test('a skipped, split, or uncertain crop cannot shift neighboring subscript digits',()=>{
  const text='O, N, S, H, C, Cl2';
  const hits=Array.from(text.matchAll(/[,2]/g),m=>({start:m.index,end:m.index+1,original:m[0]}));
  const cell=(i,text,confidence=98)=>({text,confidence,bbox:{x0:31+48*i,x1:41+48*i}});
  const symbols=[cell(1,'2'),cell(2,'3'),cell(2,'4'),cell(3,'2',50),cell(4,'6'),cell(5,'3')];
  const recognition={text:'234263',confidence:95,blocks:[{paragraphs:[{lines:[{words:[{symbols}]}]}]}]};
  assert.equal(restoreSubscripts(text,hits,recognition),'O, N₂ S, H, C₆ Cl2');
});
