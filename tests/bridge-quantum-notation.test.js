import test from 'node:test';
import assert from 'node:assert/strict';
import {quantumLabels,quantumTuple} from '../learning-overlay/bridge-quantum-notation.mjs';

// Synthetic glyph components in reading order, with the fraction stacked.
function tuple(source='E)(4,2,−1,+½)'){
  const marks=[];
  let x=10;
  function add(char,top,width,height,level){
    marks.push({char,top,width,height,bottom:top+height-1,left:x,right:x+width-1,score:.04,level});
  }
  for(const c of source){
    if(c===',')add('?',36,6,10,'low');
    else if(c==='('||c===')')add(c,10,12,37);
    else if(c==='−')add(c,28,22,2);
    else if(c==='='){
      add('−',24,22,2);
      add('−',32,22,2);
    }else if(c==='L'||c==='S'){
      add('?',31,6,18,'low');
      marks.at(-1).letter={char:c.toLowerCase(),score:.08};
    }
    else if(c==='½'){
      add('−',28,15,2);
      add('2',34,12,18,'low');
      add('1',4,12,18,'high');
    }else add(c,15,c==='+'?24:17,26);
    x+=marks.at(-1).width+5;
  }
  return {marks,base:40,height:26};
}

test('recover signs and stacked halves from the row without solving the quantum check',()=>{
  assert.equal(quantumTuple(tuple(),'E) (4,2,1, +2)'),'E) (4, 2, −1, +½)');
  assert.equal(quantumTuple(tuple('F)(1,3,0,−½)'),'(130, —3)'),'F) (1, 3, 0, −½)');
});

test('both lowered letters must agree with a damaged heading or wrapped assignment',()=>{
  const title='Which sets of quantum numbers (n, I, m;, m,) are allowed?';
  const band=tuple('(n,l,mL,mS)');
  assert.equal(quantumLabels(title,[band]),'Which sets of quantum numbers (n, ℓ, mℓ, mₛ) are allowed?');
  band.marks[9].letter.char='l';
  assert.equal(quantumLabels(title,[band]),title);

  const raw='The quantum number set n\n\n1\n\n=41=1,m=-1,m= + >';
  const rows=[tuple('setn'),tuple('=4,l=1,mL=−1,mS=+½.')];
  assert.equal(quantumLabels(raw,rows),'The quantum number set n = 4, ℓ = 1, mℓ = −1, mₛ = +½.');
  const conflict=raw.replace('-1','+1');
  assert.equal(quantumLabels(conflict,rows),conflict);
  rows[1].marks[10].letter.score=.6;
  assert.equal(quantumLabels(raw,rows),raw);
});

test('skip damaged tuples with conflicting OCR, incomplete punctuation or ambiguous signs and fractions',()=>{
  for(const raw of ['E) (4,2,1,+1/3)','F) (4,2,1,+2)','E) (4,1,1,+2)','E) (4,2,+1,+2)','E) (4,2,1,-2)','421+2','']){
    assert.equal(quantumTuple(tuple(),raw),undefined);
  }
  for(const [i,change] of [
    [0,{score:.45}],[3,{score:.5}],[4,{height:4}],[7,{top:6}],[11,{width:5}],
    [12,{char:'3'}],[13,{left:600}],[13,{score:.6}],[14,{char:'?'}]
  ]){
    const band=tuple();
    Object.assign(band.marks[i],change);
    assert.equal(quantumTuple(band,'E) (4,2,1,+2)'),undefined);
  }
});
