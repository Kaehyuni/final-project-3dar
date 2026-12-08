import assert from 'node:assert/strict';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const canonicalBank = fileURLToPath(new URL('./science-bank.jsonl', import.meta.url));
const courseTotals = {'BIOL 1406': 2600, 'BIOL 1407': 2400, 'CHEM 1411': 5000};
const biology = 'https://openstax.org/books/biology-2e/pages/';
const chemistry = 'https://openstax.org/books/chemistry-2e/pages/';

// These are further reading links for the topic. Questions remain the user's original material.
const biologySources = new Map([
  ['Cell counts and dilution', ['Studying Cells', '4-1-studying-cells']],
  ['Cell respiration', ['Oxidative Phosphorylation', '7-4-oxidative-phosphorylation']],
  ['Cell surface area and volume', ['Studying Cells', '4-1-studying-cells']],
  ['Cell-cycle timing', ['The Cell Cycle', '10-2-the-cell-cycle']],
  ['DNA base composition', ['DNA Structure and Sequencing', '14-2-dna-structure-and-sequencing']],
  ['Enzyme activity', ['Enzymes', '6-5-enzymes']],
  ['Field of view', ['Studying Cells', '4-1-studying-cells']],
  ['Meiosis and chromosome counts', ['The Process of Meiosis', '11-1-the-process-of-meiosis']],
  ['Mendelian inheritance', ['Laws of Inheritance', '12-3-laws-of-inheritance']],
  ['Microscope scale bars', ['Studying Cells', '4-1-studying-cells']],
  ['Osmosis and mass change', ['Passive Transport', '5-2-passive-transport']],
  ['Photosynthetic oxygen production', ['The Light-Dependent Reactions of Photosynthesis', '8-2-the-light-dependent-reactions-of-photosynthesis']],
  ['Recombination frequency', ['Chromosomal Theory and Genetic Linkage', '13-1-chromosomal-theory-and-genetic-linkage']],
  ['Allele frequencies', ['Population Evolution', '19-1-population-evolution']],
  ['Energy assimilation', ['Energy Flow through Ecosystems', '46-2-energy-flow-through-ecosystems']],
  ['Genetic drift', ['Population Genetics', '19-2-population-genetics']],
  ['Hardy–Weinberg expectations', ['Population Evolution', '19-1-population-evolution']],
  ['Mark–recapture', ['Population Demography', '45-1-population-demography']],
  ['Population change', ['Environmental Limits to Population Growth', '45-3-environmental-limits-to-population-growth']],
  ['Primary productivity', ['Energy Flow through Ecosystems', '46-2-energy-flow-through-ecosystems']],
  ['Quadrat sampling', ['Population Demography', '45-1-population-demography']],
  ['Species diversity', ['Community Ecology', '45-6-community-ecology']],
  ['Survivorship', ['Population Demography', '45-1-population-demography']],
  ['Transpiration', ['Transport of Water and Solutes in Plants', '30-5-transport-of-water-and-solutes-in-plants']],
  ['Trophic energy transfer', ['Energy Flow through Ecosystems', '46-2-energy-flow-through-ecosystems']]
]);
const formulaMass = ['Formula Mass and the Mole Concept', '3-1-formula-mass-and-the-mole-concept'];
const idealGas = ['The Ideal Gas Law', '9-2-relating-pressure-volume-amount-and-temperature-the-ideal-gas-law'];
const concentration = ['Other Units for Solution Concentrations', '3-4-other-units-for-solution-concentrations'];
const molarity = ['Molarity', '3-3-molarity'];
const empirical = ['Determining Empirical and Molecular Formulas', '3-2-determining-empirical-and-molecular-formulas'];
const stoichiometry = ['Reaction Stoichiometry', '4-3-reaction-stoichiometry'];
const yields = ['Reaction Yields', '4-4-reaction-yields'];
const chemistrySources = new Map([
  ['Atoms within a compound', formulaMass],
  ['Balancing and mole ratios', ['Writing and Balancing Chemical Equations', '4-1-writing-and-balancing-chemical-equations']],
  ['Boyle’s law', idealGas],
  ['Charles’s law', idealGas],
  ['Combined gas law', idealGas],
  ['Concentration in ppm', concentration],
  ['Density and displacement', ['Measurements', '1-4-measurements']],
  ['Dilution', molarity],
  ['Empirical formulas', empirical],
  ['Gas collected over water', ['Stoichiometry of Gaseous Substances, Mixtures, and Reactions', '9-3-stoichiometry-of-gaseous-substances-mixtures-and-reactions']],
  ['Gravimetric stoichiometry', stoichiometry],
  ['Heat capacity', ['Calorimetry', '5-2-calorimetry']],
  ['Hydrate composition', empirical],
  ['Isotopic abundance', ['Atomic Structure and Symbolism', '2-3-atomic-structure-and-symbolism']],
  ['Limiting reactants', yields],
  ['Mass percent', concentration],
  ['Molar gas volume', idealGas],
  ['Molarity from mass', molarity],
  ['Moles and particles', formulaMass],
  ['Percent yield', yields],
  ['Photon energy', ['Electromagnetic Energy', '6-1-electromagnetic-energy']],
  ['Preparing solutions', molarity],
  ['Solution mixing', molarity],
  ['Thermochemical equations', ['Enthalpy', '5-3-enthalpy']],
  ['Titration stoichiometry', ['Quantitative Chemical Analysis', '4-5-quantitative-chemical-analysis']]
]);

function changeUnits(tally, unit, shift) {
  for (const term of unit.split('·').filter(Boolean)) {
    const remaining = (tally.get(term) ?? 0) + shift;
    if (remaining) tally.set(term, remaining);
    else tally.delete(term);
  }
}

const numberPattern = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const isNumber = text => typeof text === 'string' && numberPattern.test(text) && Number.isFinite(Number(text));
const hasText = text => typeof text === 'string' && text.trim().length > 0;

function roundingAllowance(display, result) {
  const [mantissa, exponent] = display.toLowerCase().split('e');
  const [, decimals] = mantissa.split('.');
  // Whole-number approximations such as 14730 omit the decimal marker
  // used to show that the last zero is at the tens rounding position.
  if (decimals === undefined && exponent === undefined) {
    return 0.5 * 10 ** Math.max(0, Math.floor(Math.log10(Math.abs(result))) - 3);
  }
  return 0.5 * 10 ** (Number(exponent ?? 0) - (decimals?.length ?? 0));
}

function validateStep(step, recordId) {
  assert(hasText(step.label) && hasText(step.latex), recordId + ' is missing a worked step label or equation');
  assert(isNumber(step.result), recordId + ' has an invalid step result');
  assert.equal(typeof step.approximate, 'boolean', recordId + ' must state whether the result is rounded');
  assert.equal(typeof step.unit, 'string', recordId + ' has an invalid result numerator unit');
  assert.equal(typeof step.per, 'string', recordId + ' has an invalid result denominator unit');
  assert(Array.isArray(step.factors) && step.factors.length > 0, recordId + ' has no structured factors');
  let product = 1;
  const units = new Map();
  for (const factor of step.factors) {
    assert(Array.isArray(factor) && factor.length === 4, recordId + ' must have 4 values per factor');
    const [top, topUnit, bottom, bottomUnit] = factor;
    assert(isNumber(top) && isNumber(bottom) && Number(bottom) !== 0, recordId + ' has an invalid factor');
    assert(typeof topUnit === 'string' && typeof bottomUnit === 'string', recordId + ' has an invalid factor unit');
    product *= Number(top) / Number(bottom);
    changeUnits(units, topUnit, 1);
    changeUnits(units, bottomUnit, -1);
  }
  const result = Number(step.result);
  const precision = Math.max(Math.abs(product), Math.abs(result)) * Number.EPSILON * step.factors.length * 8;
  const allowedError = precision + (step.approximate ? roundingAllowance(step.result, result) : 0);
  assert(Number.isFinite(product) && Math.abs(product - result) <= allowedError,
    recordId + ' factor result ' + product + ' disagrees with ' + step.result);
  changeUnits(units, step.unit, -1);
  changeUnits(units, step.per, 1);
  assert.equal(units.size, 0, recordId + ' factor units do not reduce to the displayed answer units');
}

function wordingPattern(question) {
  return question.replace(/(?<![\p{L}\p{N}])-?\d+(?:,\d{3})*(?:\.\d+)?(?:e[+-]?\d+)?/giu, '#');
}

export async function buildScienceBank(releaseDirectory, sourcePath = canonicalBank) {
  const contents = (await readFile(sourcePath, 'utf8')).replace(/^\uFEFF/, '');
  const rows = contents.trimEnd().split(/\r?\n/).map((line, index) => {
    try {
      return JSON.parse(line);
    } catch (error) {
      throw new Error('Invalid science bank JSON on line ' + (index + 1), {cause: error});
    }
  });
  const countByCourse = Object.fromEntries(Object.keys(courseTotals).map(course => [course, 0]));
  const ids = new Set();
  const questions = new Set();
  const groups = new Map();
  let checkedSteps = 0;
  for (const row of rows) {
    const {id, course, topic, question, answer, explanation, steps} = row;
    assert(/^BA-\d{5}$/.test(id) && !ids.has(id), 'Missing, invalid, or duplicate science question ID: ' + id);
    ids.add(id);
    assert(Object.hasOwn(courseTotals, course), id + ' has an unsupported course');
    countByCourse[course]++;
    assert([topic, question, answer, explanation].every(hasText), id + ' is missing student-facing text');
    assert(!questions.has(question), id + ' duplicates a question exactly');
    questions.add(question);
    assert(Array.isArray(steps) && steps.length > 0, id + ' has no worked steps');
    for (const step of steps) validateStep(step, id);
    checkedSteps += steps.length;
    const key = course + '|' + topic;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  assert.deepEqual(countByCourse, courseTotals);
  assert.equal(groups.size, 50, 'Unexpected topic count in the attached bank');
  assert.equal(questions.size - new Set([...questions].map(question => question.toLowerCase())).size, 11,
    'The archived case-sensitive question pairs were changed');

  const outputDirectory = join(releaseDirectory, 'data', 'science-bank');
  await mkdir(outputDirectory, {recursive: true});
  const topics = [];
  const index = [];
  for (const key of [...groups.keys()].sort()) {
    const records = groups.get(key);
    const [{course, topic}] = records;
    const count = records.length;
    assert.equal(count, 200, key + ' does not have the expected 200 questions');
    const isChemistry = course === 'CHEM 1411';
    const section = (isChemistry ? chemistrySources : biologySources).get(topic);
    assert(section, key + ' is missing its related reading');
    const [title, slug] = section;
    const source = {label: 'OpenStax · ' + title, url: (isChemistry ? chemistry : biology) + slug};
    const topicIndex = topics.length;
    const file = 'topic-' + String(topicIndex + 1).padStart(2, '0') + '.json';
    const stems = [...new Set(records.map(row => wordingPattern(row.question)))].slice(0, 8);
    topics.push({course, topic, count, file, stems, source});
    for (const row of records) index.push([Number(row.id.slice(3)), topicIndex, row.question]);
    await writeFile(join(outputDirectory, file), JSON.stringify(records));
  }
  index.sort((first, second) => first[0] - second[0]);
  const manifest = {count: rows.length, topics};
  await Promise.all([
    writeFile(join(outputDirectory, 'index.json'), JSON.stringify(manifest)),
    writeFile(join(outputDirectory, 'questions.json'), JSON.stringify(index))
  ]);
  return {count: rows.length, topics: topics.length, countByCourse, checkedSteps};
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const releaseDirectory = process.argv[2];
  if (!releaseDirectory) throw new Error('Usage: node build-science-bank.mjs <release-directory> [source-jsonl]');
  const result = await buildScienceBank(resolve(releaseDirectory), process.argv[3]);
  console.log(JSON.stringify(result));
}
