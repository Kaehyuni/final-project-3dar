import test from 'node:test';
import assert from 'node:assert/strict';
import {ionOrTrend} from '../learning-overlay/bridge-ions.mjs';

const elements=[
  ['Li','Lithium',2,1],['Be','Beryllium',2,2],['B','Boron',2,13],
  ['N','Nitrogen',2,15],['O','Oxygen',2,16],['F','Fluorine',2,17],
  ['Na','Sodium',3,1],['Mg','Magnesium',3,2],['Al','Aluminum',3,13],
  ['Cl','Chlorine',3,17],['Ar','Argon',3,18],['K','Potassium',4,1],['Fe','Iron',4,8]
].map(([symbol,name,period,group])=>({symbol,name,period,group}));
const ask=(q,previous)=>ionOrTrend(q,elements,previous);

test('all 24 ions in the BioBridge handout resolve from names and charged formulas',()=>{
  const ions={
    acetate:'C₂H₃O₂⁻',ammonium:'NH₄⁺',carbonate:'CO₃²⁻',chlorate:'ClO₃⁻',chlorite:'ClO₂⁻',
    chromate:'CrO₄²⁻',cyanide:'CN⁻',dichromate:'Cr₂O₇²⁻','dihydrogen phosphate':'H₂PO₄⁻',
    'hydrogen carbonate':'HCO₃⁻','hydrogen phosphate':'HPO₄²⁻','hydrogen sulfate':'HSO₄⁻',
    hydroxide:'OH⁻',hypochlorite:'ClO⁻',nitrate:'NO₃⁻',nitrite:'NO₂⁻',oxalate:'C₂O₄²⁻',
    perchlorate:'ClO₄⁻',permanganate:'MnO₄⁻',peroxide:'O₂²⁻',phosphate:'PO₄³⁻',
    sulfate:'SO₄²⁻',sulfite:'SO₃²⁻',thiosulfate:'S₂O₃²⁻'
  };
  const list=ask('List the common polyatomic ions').text;
  for(const [name,formula] of Object.entries(ions)){
    assert.ok(list.includes(name+' '+formula),name);
    assert.ok(ask('What is the formula for the '+name+' ion?').text.includes(formula),name);
    const result=ask('What is '+formula+' called?');
    assert.equal(result?.ion,name,formula);
    assert.doesNotMatch(result.text,/check the charge|no charge marked/i);
  }
});

test('interprets the superscript separately from subscripts, warns on mismatch and keeps context',()=>{
  for(const q of ['SO4^2-','SO4 2-','SO₄²⁻','SO4-2','SO4(2-)','SO42-','What charge does sulfate have?', 'sulphate']){
    const result=ask(q);
    assert.equal(result?.ion,'sulfate',q);
    assert.match(result.text,/net charge is −2.*1 S \+ 4 O/);
    assert.doesNotMatch(result.text,/check the charge|no charge marked/i);
  }
  assert.match(ask('SO4-').text,/Check the charge/);
  assert.match(ask('What is SO4?').text,/no charge marked/);
  assert.match(ask('What is its charge?',ask('ammonium')).text,/\+1.*cation/);
  assert.equal(ask('What is its charge?'),null);
  assert.equal(ask('What ion is OCl-?').ion,'hypochlorite');
  assert.equal(ask('CH3COO-').ion,'acetate');
  assert.equal(ask('bicarbonate').ion,'hydrogen carbonate');
  assert.equal(ask('bisulfate').ion,'hydrogen sulfate');
  assert.match(ask('Compare nitrate and nitrite').text,/one more oxygen/);
  assert.match(ask('How many oxygen atoms are in a nitrate ion?').text,/3 oxygen atoms/);
  assert.match(ask('How many N atoms does it contain?',ask('nitrate')).text,/1 nitrogen atom/);
  assert.match(ask('How many atoms are in a sulfate ion?').text,/5 atoms in total/);
  assert.match(ask('What is a polyatomic ion?').text,/Ca\(NO₃\)₂/);
});

test('explains trends, comparisons and exceptions without inventing values',()=>{
  assert.match(ask('What are periodic trends?').text,/period.*decrease.*group.*increase/i);
  assert.match(ask('Which atom is larger, Li or K?').text,/Potassium .* > Lithium/);
  assert.match(ask('Compare atomic radius for Na and Cl').text,/Sodium .* > Chlorine/);
  assert.match(ask('Is fluorine more electronegative than chlorine?').text,/Fluorine .* > Chlorine/);
  assert.match(ask('Which is more metallic, chlorine or sodium?').text,/Sodium .* > Chlorine/);
  assert.match(ask('Compare ionization energies of nitrogen and oxygen').text,/N > O/);
  assert.match(ask('Compare first ionization energy of Al and Mg').text,/Mg > Al/);
  assert.match(ask('Electron affinity Cl vs F').text,/more exothermic/);
  assert.match(ask('Compare electron affinity and electronegativity').text,/gains an electron[\s\S]+shared electrons/);
  assert.match(ask('What about down a group?',ask('atomic radius')).text,/occupied shells/);
  assert.match(ask('Which is larger, F- or Na+?').text,/same number of electrons/);
  for(const q of ['Which is larger, Fe or Al?', 'Which is more electronegative, Ar or Cl?', 'Compare the atomic radius of N and Cl']){
    assert.match(ask(q).text,/arrows are not enough/,q);
  }
});

test('leaves mass, neutral molecules, individual elements, worksheets and unrelated follow-ups alone',()=>{
  for(const q of ['Co3+','O2','NO2','What is SO3?', 'What is the formula for sodium sulfate?',
    'Which has a larger atomic mass, Na or Mg?', 'What is the atomic number of F?', 'Which charge does magnesium have?',
    'Find the molar mass of sulfate.', 'How many grams of sulfate are in this compound?', 'Give me a practice question about periodic trends.',
    'Balance this equation with polyatomic ions', 'What about photosynthesis?', 'Why is DNA double stranded?']){
    assert.equal(ask(q,ask('atomic radius')),null,q);
  }
});
