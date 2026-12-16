import test from 'node:test';
import assert from 'node:assert/strict';
import {termsFor} from '../learning-overlay/bridge-glossary.mjs';

const labels=text=>termsFor(text).map(item=>item.term);

test('titration terms are specific, capped and independent of the measured values',()=>{
  const sample=volume=>'A '+volume+' mL sample undergoes complete neutralization. The titration uses a standardized base and phenolphthalein indicator. Give the balanced molecular equation and molarity.';
  const terms=termsFor(sample('18.742'));
  assert.deepEqual(terms.map(t=>t.term),['Molarity','Complete neutralization','Balanced molecular equation','Phenolphthalein']);
  assert.deepEqual(termsFor(sample('27.199')),terms);
  for(const item of terms){
    assert.deepEqual(Object.keys(item),['term','definition']);
    assert.ok(item.definition.length>20);
    assert.doesNotMatch(item.definition,/[0-9=→]/);
  }
  assert.match(terms[0].definition,/liter of the entire solution/i);
  assert.deepEqual(labels('Compare the titration endpoint and equivalence point.'),['Titration','Equivalence point','Endpoint']);
  assert.deepEqual(labels('A pipette transfers an aliquot of a standardized solution.'),['Standardized solution','Aliquot','Pipette']);
});

test('measured concentration symbols preserve case and do not confuse lengths with molarity',()=>{
  const question=unit=>'Find the mass needed to prepare 142 mL of a 0.317 '+unit+' solution.';
  assert.deepEqual(labels(question('M')),['Molarity','Milliliter']);
  assert.deepEqual(labels(question('mM')),['Millimolar','Milliliter']);
  assert.match(termsFor('8mM')[0].definition,/millimoles.*per liter/);
  assert.deepEqual(labels('0.142M and 24 mM'),['Millimolar','Molarity']);
  for(const unit of ['mm','m','Mm','MM'])assert.deepEqual(labels(question(unit)),['Milliliter']);
  assert.deepEqual(labels('Compare mol/L with mmol/L.'),['Millimolar','Molarity']);
  assert.deepEqual(labels('Express the volume in mL.'),['Milliliter']);
  assert.deepEqual(labels('A new ML model'),[]);
});

test('OCR typography and aliases match without turning a specific phrase into a second concept',()=>{
  assert.deepEqual(labels('A calorimeter measures speciﬁc\nheat capacity. Find the molar enthalpy of dissolution.'),
    ['Molar enthalpy of dissolution','Specific heat capacity','Calorimeter']);
  assert.deepEqual(labels('specific heat, specific heat capacity and specific heat'),['Specific heat capacity']);
  assert.deepEqual(labels('How do ΔH and Δ T differ?'),['Temperature change','Enthalpy change']);
  assert.deepEqual(labels('Hydronium [H₃O⁺] and pH'),['Hydronium','pH']);
  assert.deepEqual(labels('Boyle’s law and Charles\'s law'),['Boyle’s law','Charles’s law']);
  assert.deepEqual(labels('The molar mass in g/mol'),['Molar mass']);
});

test('the glossary covers chemical composition, measurement, gas, reaction and atomic terms',()=>{
  for(const [text,expected] of [
    ['Find mass percent and the empirical formula.',['Mass percent','Empirical formula']],
    ['Measure density by water displacement.',['Density','Water displacement']],
    ['A limiting reagent sets the theoretical yield.',['Limiting reactant','Theoretical yield']],
    ['Isotopic abundance and average atomic mass',['Isotopic abundance','Average atomic mass']],
    ['Mole fraction and partial pressure',['Mole fraction','Partial pressure']],
    ['An ideal gas occupies a volume at constant pressure.',['Ideal gas','Constant pressure']],
    ['A photon of known wavelength',['Photon','Wavelength']],
    ['Predict molecular geometry from lone pairs.',['Molecular geometry','Lone pair']],
    ['Compare molarity and osmolarity.',['Molarity','Osmolarity']]
  ])assert.deepEqual(labels(text),expected);
});

test('no inferred formula, malformed OCR guess, unknown term, or caller mutation leaks into a definition',()=>{
  for(const input of [null,{},42,'','  ','Can you explain the solution?','What is my next step?',
    'H;PO, AH q M m','The API endpoint for a standardized test','molecular machine and atomic habits',
    'A span of 12 mm by 9 m','What is the name of H₃PO₄?'])assert.deepEqual(termsFor(input),[]);
  const original=termsFor('Density <img src=x>');
  assert.deepEqual(original,termsFor('Density'));
  original[0].definition='edited';
  assert.notEqual(termsFor('Density')[0].definition,'edited');
});
