import test from 'node:test';
import assert from 'node:assert/strict';
import {elementPosition,findElement,moveElement} from '../learning-overlay/bridge-elements.mjs';

// Reconstruct only the main-body coordinates for the layout test. The
// production element data comes from the existing release asset at runtime.
const periods=[[1,18],[1,2,13,14,15,16,17,18],[1,2,13,14,15,16,17,18]];
const full=Array.from({length:18},(_,i)=>i+1);
const extended=[1,2,...Array(15).fill(null),...full.slice(3)];
periods.push(full,full,extended,extended);
const rows=periods.flatMap((groups,i)=>groups.map(group=>({group,period:i+1})))
  .map((item,index)=>({...item,z:index+1}));

test('all 118 elements have distinct locations including the two detached series',()=>{
  const locations=rows.map(elementPosition);
  assert.equal(new Set(locations.map(({row,col})=>row+','+col)).size,118);
  for(const [z,row,col] of [[1,1,1],[2,1,18],[26,4,8],[57,8,4],[71,8,18],[72,6,4],
    [89,9,4],[103,9,18],[104,7,4],[118,7,18]]){
    assert.deepEqual(locations[z-1],{row,col});
  }
  assert.equal(locations.some(p=>p.row>=6&&p.col===3),false);
});

test('search prioritizes exact symbols, supports names and atomic numbers, and rejects invalid queries',()=>{
  const sample=[{z:8,name:'Oxygen',symbol:'O'},{z:26,name:'Iron',symbol:'Fe'},
    {z:53,name:'Iodine',symbol:'I'},{z:118,name:'Oganesson',symbol:'Og'}];
  for(const value of ['fe','IRON','iro',' Iron ','26','#26','026'])assert.equal(findElement(sample,value)?.z,26);
  assert.equal(findElement(sample,'i').z,53);
  assert.equal(findElement(sample,'O').z,8);
  assert.equal(findElement(sample,'Og').z,118);
  for(const value of ['',' ','119','0','-26','2.6','26foo','O₂','Fe3+'])assert.equal(findElement(sample,value),null);
});

test('keyboard navigation follows visual neighbors across gaps and the detached block',()=>{
  const move=(z,key,list=false,ctrl=false)=>moveElement(rows,rows[z-1],key,list,ctrl).z;
  assert.equal(move(1,'ArrowRight'),2);
  assert.equal(move(2,'ArrowDown'),10);
  assert.equal(move(4,'ArrowRight'),5);
  assert.equal(move(56,'ArrowRight'),72);
  assert.equal(move(72,'ArrowDown'),104);
  assert.equal(move(104,'ArrowDown'),57);
  assert.equal(move(57,'ArrowDown'),89);
  assert.equal(move(57,'End'),71);
  assert.equal(move(89,'ArrowUp'),57);
  assert.equal(move(118,'ArrowDown'),71);
  assert.equal(move(118,'ArrowRight'),118);
  assert.equal(move(56,'ArrowDown',true),57);
  assert.equal(move(57,'Home',true),1);
  assert.equal(move(101,'End',false,true),118);
});
