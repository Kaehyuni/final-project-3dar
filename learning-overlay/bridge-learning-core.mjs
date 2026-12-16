export const KEY = 'biobridge.practice-learning.v1';
export const TOPICS = Object.freeze({
  distractors: ['Relevant numbers', 'distractor', 'which numbers', 'flask capacity', 'ignore a number', 'water level'],
  'square-units': ['Square units', 'square units', 'area', 'cm²', 'mm²', 'cm^2', 'mm^2', 'cm2', 'mm2'],
  'cubic-units': ['Cubic units', 'cubic units', 'volume', 'cube', 'cm³', 'mm³', 'cm^3', 'mm^3', 'cm3', 'mm3'],
  molarity: ['mL, L, and molarity', 'milliliters', 'ml to l', 'molarity', 'mol/l', 'molar concentration'],
  'limiting-reactants': ['Made, used, or left', 'limiting reactant', 'excess reactant', 'how much is made', 'how much is used', 'how much is left', 'left over', 'product formed'],
  'percent-yield': ['Percent yield', 'percent yield', 'actual yield', 'theoretical yield'],
  'research-handoff': ['Gas laws and balancing equations', 'ideal gas', 'balance the equation', 'equation balancing'],
  'significant-figures': ['Significant figures', 'sig fig', 'sig figs', 'significant digit', 'significant digits', 'significant figure', 'significant figures', 'rounding']
});
export function findTopics(query) {
  const normal = String(query || '').slice(0, 220).normalize('NFKC').toLowerCase()
    .replace(/[^\p{L}\p{N}/^]+/gu, ' ').trim().replace(/\s+/g, ' ');
  if (!normal) return [];
  return Object.entries(TOPICS).flatMap(([skill, phrases]) => {
    const score = Math.max(0, ...phrases.slice(1).filter(phrase =>
      (' ' + normal + ' ').includes(' ' + phrase.normalize('NFKC') + ' ')).map(phrase => phrase.length));
    return score ? [{skill, score}] : [];
  }).sort((a,b) => b.score-a.score).map(x=>x.skill);
}
const blank = () => ({choice:'unset', marks:{}});
// Only an allowlisted practice ID and one of two ratings can reach storage.
export function localLearning(storage, bank) {
  const ids = new Set(bank.map(q=>q.id));
  const allowed = new Set(['review','got-it']);
  function read() {
    try {
      const raw = JSON.parse(storage.getItem(KEY) || 'null');
      if (!raw || !['on','off'].includes(raw.choice)) return blank();
      const marks = Object.create(null);
      if(raw.choice === 'on') for(const id of ids) {
        if(allowed.has(raw.marks?.[id])) marks[id] = raw.marks[id];
      }
      return {choice:raw.choice, marks};
    } catch {return blank();}
  }
  function persist(choice, marks) {
    try { storage.setItem(KEY, JSON.stringify(choice === 'on' ? {choice,marks} : {choice:'off'})); return true; }
    catch {return false;}
  }
  return Object.freeze({
    read,
    choose(enabled) {
      if(!enabled) {
        // Remove ratings even if replacing the preference later fails.
        try { storage.removeItem(KEY); } catch { /* blocked storage */ }
        return persist('off',{});
      }
      return persist('on',read().marks);
    },
    reset() {return read().choice === 'on' ? persist('on',{}) : false;},
    mark(id, rating) {
      const current = read();
      if(current.choice !== 'on' || !ids.has(id) || !allowed.has(rating)) return false;
      return persist('on', {...current.marks,[id]:rating});
    },
    recommend(skills=[]) {
      const state = read();
      const pool = skills.length ? bank.filter(q=>skills.includes(q.skill)) : bank;
      const order = q=>({'review':0, 'got-it':2}[state.marks[q.id]] ?? 1);
      return [...pool].sort((a,b)=>order(a)-order(b));
    },
    // No text, identifiers, exact times, or answer values. Download is manual.
    summary() {
      const state = read();
      if(state.choice !== 'on') return null;
      const topics = {};
      for(const q of bank) {
        const mark=state.marks[q.id];
        if(mark) {
          topics[q.skill] ??= {review:0, understood:0};
          topics[q.skill][mark === 'review' ? 'review' : 'understood']++;
        }
      }
      return {version:1,topics};
    }
  });
}
