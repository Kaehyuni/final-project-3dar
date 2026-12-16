import test from 'node:test';
import assert from 'node:assert/strict';
import {referenceAnswer as ask} from '../learning-overlay/bridge-reference.mjs';
import {loadElements} from '../learning-overlay/bridge-element-data.mjs';

// Exercise the production reference weights against the full atomic-number
// sequence. Only the sample columns used in these questions need fixtures.
const symbols='H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'.split(' ');
const names={H:'Hydrogen',O:'Oxygen',Fe:'Iron',Na:'Sodium',Li:'Lithium',Co:'Cobalt',Cl:'Chlorine',C:'Carbon',No:'Nobelium',Cn:'Copernicium'};
const elements=symbols.map((symbol,i)=>({z:i+1,symbol,name:names[symbol]||symbol,
  family:'sample',mass:'0',period:symbol==='Na'?3:1,group:symbol==='Na'?1:2,charge:({Fe:'+2, +3',Na:'+1',Cl:'−1'})[symbol]||''}));
test.before(t=>{
  t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(url,'/data/elements.json');
    return {ok:true,json:async()=>elements};
  });
});
test('all element symbols, reverse atomic numbers and reference weights',async()=>{
  const catalog=await loadElements();
  assert.equal(catalog.filter(e=>e.mass!=='—').length,84);
  for(const {symbol,z} of elements){
    for(const question of ['What is '+symbol+'?', 'What element has atomic number '+z+'?', 'What is the atomic mass of '+symbol+'?', 'What is the charge of '+symbol+'?']){
      assert.equal((await ask(question))?.element,z,question);
    }
  }
  assert.match((await ask('What is the mass of lithium?')).text,/6\.94 u/);
  assert.match((await ask('Atomic mass of Tc?')).text,/no standard atomic weight/);
  assert.match((await ask('Element 119')).text,/1 through 118/);
});
test('charge context, electron counts, follow-ups, table coordinates and symbols',async()=>{
  const a=await ask('Can you tell me what element is Fe?');
  assert.equal(a.element,26);
  assert.match((await ask('What is its charge?',a)).text,/charge 0.*\+2, \+3.*Roman numeral/);
  assert.match((await ask('How many electrons does Fe³⁺ have?')).text,/23 electrons/);
  assert.match((await ask('What is the atomic mass of iron and its charge?')).text,/55\.845 u.*\+2, \+3/);
  assert.match((await ask('What is the symbol of chlorine?')).text,/Chlorine \(Cl\)/);
  assert.equal((await ask('What element is in period 3 group 1?')).element,11);
  assert.match((await ask('How do I read the periodic table?')).text,/Rows are periods/);
  assert.equal((await ask('What is Co?')).element,27);
  assert.match((await ask('What is CO?')).text,/carbon monoxide/);
  assert.match((await ask('O2-')).text,/superoxide/);
  assert.match((await ask('What is SO4^2-?')).text,/SO₄²⁻/);
});
test('preserves calculations, quiz answers, non-chemistry and unrecognized formulas',async()=>{
  for(const input of ['How many moles are in 2.50 g of Fe?', 'A','C','Option B','Fe + O2 → Fe2O3',
    '3.1 g ÷ 2.0 mL','Hi','no','who is my professor','What is the mass of NaCl?', 'What is the charge of XYZ?']){
    assert.equal(await ask(input),null,input);
  }
});
