// Case matters: Co is cobalt, while CO contains carbon and oxygen.
const symbols=new Set((
  'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr '+
  'Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu '+
  'Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg '+
  'Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'
).split(' '));
const subscripts='₀₁₂₃₄₅₆₇₈₉';
const positive=n=>Number.isSafeInteger(n)&&n>0;
const validSide=side=>Array.isArray(side)&&side.length>0&&side.length<=16;

export function formulaAtoms(formula){
  if(typeof formula!=='string'||!formula||formula.length>160)return null;
  // Convert only subscript digits. Superscripts, ionic charges and hydrate
  // separators must never silently turn into neutral atom counts.
  const ascii=formula.replace(/[₀-₉]/g,d=>subscripts.indexOf(d));
  const tokens=ascii.match(/[A-Z][a-z]?|\d+|[()]/g)??[];
  if(tokens.join('')!==ascii)return null;
  const groups=[new Map()];
  for(let i=0;i<tokens.length;i++){
    const token=tokens[i];
    if(token==='('){
      if(groups.length>6)return null;
      groups.push(new Map());
      continue;
    }
    let part;
    if(token===')'){
      if(groups.length===1)return null;
      part=groups.pop();
      if(!part.size)return null;
    }else{
      if(!symbols.has(token))return null;
      part=[[token,1]];
    }
    let multiplier=1;
    if(/^\d/.test(tokens[i+1])){
      const digits=tokens[++i];
      if(!/^[1-9]\d{0,2}$/.test(digits))return null;
      multiplier=Number(digits);
    }
    const group=groups.at(-1);
    for(const [element,atoms] of part){
      const total=(group.get(element)??0)+atoms*multiplier;
      if(!positive(total))return null;
      group.set(element,total);
    }
  }
  return groups.length===1&&groups[0].size?groups[0]:null;
}

// Parse the skeleton only. Never prefill a student's coefficient from the prompt.
export function parseEquation(text){
  if(typeof text!=='string'||text.length>2000)return null;
  const equation=text.trim()
    .replace(/^(?:\d+[.)]\s+)?(?:(?:can you|could you|help me)\s+)?(?:please\s+)?(?:balance|count (?:the )?atoms (?:in|for))\b\s*/i,'')
    .replace(/^(?:this|the following)\b\s*/i,'')
    .replace(/^(?:the\s+)?(?:chemical\s+|molecular\s+)?(?:reaction|equation)\b(?:\s+for\b)?\s*/i,'')
    .replace(/^:\s*/,'').replace(/[.?!]$/,'');
  const sides=equation.split(/--?>|=>|→|⟶|⇒|=/);
  if(sides.length!==2)return null;
  const elements=new Set();
  const model={left:[],right:[]};
  for(const [index,key] of ['left','right'].entries()){
    const terms=sides[index].split('+');
    if(!validSide(terms))return null;
    for(const term of terms){
      const formula=term.trim().replace(/^[1-9]\d{0,3}\s*/,'').replace(/\s*\((?:aq|s|l|g)\)$/,'');
      const composition=formulaAtoms(formula);
      if(!composition)return null;
      model[key].push(formula.replace(/\d/g,d=>subscripts[d]));
      for(const element of composition.keys())elements.add(element);
    }
  }
  return {...model,elements:[...elements]};
}

// Only authored ionic skeletons opt in. Keep the free-text equation parser
// conservative so ambiguous signs in scans never become stoichiometric data.
function species(formula,ionic){
  if(!ionic)return formulaAtoms(formula);
  const suffix=/([²³]?)([⁺⁻])$/.exec(formula);
  const atoms=formulaAtoms(suffix?formula.slice(0,suffix.index):formula);
  if(!atoms)return null;
  const magnitude=suffix?({'':1,'²':2,'³':3})[suffix[1]]:0;
  atoms.set('Charge',suffix?.[2]==='⁻'?-magnitude:magnitude);
  return atoms;
}

export function ionicSkeleton(left,right){
  const elements=new Set();
  for(const term of [...left,...right]){
    for(const symbol of species(term,true).keys())if(symbol!=='Charge')elements.add(symbol);
  }
  return {left,right,elements:[...elements,'Charge'],ionic:true};
}

// Count the student's own trial, including an element missing from one side.
// A blank, malformed or overflowing trial has no meaningful count.
export function countAtoms(model,leftCoefficients,rightCoefficients){
  const counts={};
  for(const [index,key] of ['left','right'].entries()){
    const side=model?.[key];
    const coefficients=index===0?leftCoefficients:rightCoefficients;
    if(!validSide(side)||!Array.isArray(coefficients)||side.length!==coefficients.length)return null;
    for(let i=0;i<side.length;i++){
      const coefficient=coefficients[i];
      if(!positive(coefficient))return null;
      const composition=species(side[i],model.ionic);
      if(!composition)return null;
      for(const [element,atoms] of composition){
        const pair=counts[element]??=[0,0];
        pair[index]+=atoms*coefficient;
        if(!Number.isSafeInteger(pair[index])||(element!=='Charge'&&pair[index]<=0))return null;
      }
    }
  }
  return counts;
}
