import {problemText} from './bridge-problem-text.mjs';
import {termsFor} from './bridge-glossary.mjs';

// Unrecognized quantitative questions can still be read together. Leave
// concept questions, resource navigation and unrelated tutoring alone.
export function wordProblem(text){
  if(/^(?:why\b|explain why\b|how does\b|define\b|give me\b|what is (?:an? )?(?:atom|molecule|molarity|density)\?)/i.test(text))return false;
  return /\d/.test(text)&&/\b(?:moles?|molar\w*|titr\w*|equilibrium|solut\w*|acid|base|density|gas|pressure|dilut\w*|specific heat|enthalpy|temperature|photons?|wavelengths?|electrons?|atoms?|grams?|molecules?|yield|calorim\w*)\b|\d\s*(?:m?M|[mµμ]?mol|mL|k?J|g\/mol|amu|atm|kPa|°C)\b/i.test(text)
    &&/(?:\?|(?:^|\s)(?:find|determine|calculate|balance|convert|estimate|how many|how much|solve for|compute|predict)\b)/i.test(text);
}

export function breakdown(text){
  const {given,asked}=problemText(text);
  // Limit definitions to the student's question. Never parse a solution,
  // a parallel example, or generated hints to recover missing measurements.
  return {given,asked,terms:termsFor([...given,...asked].join(' '))};
}

function node(tag,text,cls){
  const el=document.createElement(tag);
  if(text)el.textContent=text;
  if(cls)el.className=cls;
  return el;
}

// Keep the editable transcript lossless (q_soln, C_xH_yO_z). Typeset
// recognized science variables in the question and its breakdown only.
export function formatIndices(paragraph){
  if(!paragraph?.textContent?.includes('_'))return;
  for(const child of [...paragraph.childNodes]){
    if(child.nodeType!==3)continue;
    const text=child.data;
    const fragments=[];
    let cursor=0;
    for(const match of text.matchAll(/(?<![\p{L}\p{N}_])(?:C_xH_yO_z|(?:q|ΔH°?)_(?:soln|surr|sys|cal|rxn|f)|T_[if]|R_H)(?![\p{L}\p{N}_])/gu)){
      const group=node('span','','bridge-symbol');
      for(const [,base,index] of match[0].matchAll(/([^_]+)_([a-zH]+)/g)){
        const sub=node('sub',index);
        if(index.length===1)sub.className='bridge-variable';
        group.append(/^[CHO]$/.test(base)?base:node('i',base),sub);
      }
      fragments.push(text.slice(cursor,match.index),group);
      cursor=match.index+match[0].length;
    }
    if(cursor)child.replaceWith(...fragments,text.slice(cursor));
  }
}

// Mark quantities in place so the reader can see the associated substance,
// condition, sign and units. Insert only text, including for pasted markup.
const measurement=/(?<![\p{L}\p{N}_.])[+−-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+−-]?\d+|\s*[×x]\s*10(?:\^[+−-]?\d+|[⁺⁻⁰-⁹]+))?\s*(?:%|°[CF]|(?:[μµmk]?mol|[μµmk]?g|[μµm]?L|[μµm]?M|k?J|[kM]?Pa|atm|torr|mmHg|K|[ncmµμ]?m[²³]?|amu|u|Hz|mol(?:es?)?|grams?|liters?|milliliters?)(?:\/(?:mol|[mµμ]?L|g|K|cm³|\(g[·⋅]°C\)))?)(?![\p{L}\p{N}])/gu;
function excerpt(text){
  const p=node('p');
  let cursor=0;
  for(const match of text.matchAll(measurement)){
    p.append(text.slice(cursor,match.index),node('strong',match[0],'bridge-measure'));
    cursor=match.index+match[0].length;
  }
  p.append(text.slice(cursor));
  formatIndices(p);
  return p;
}

export function renderBreakdown(text,statedGoal){
  const {given,asked,terms}=breakdown(text);
  const section=node('section','','bridge-breakdown');
  section.setAttribute('aria-label','Problem breakdown');
  function group(title,items,missing,cls){
    const block=node('div','',cls);
    block.append(node('h5',title));
    if(items.length)block.append(...items.map(excerpt));
    else block.append(node('p',missing,'bridge-missing'));
    section.append(block);
  }
  group('Given',given,'Which measurements or conditions are stated in your question?','bridge-given');
  group('Find',statedGoal&&!asked.length?[statedGoal]:asked,'What quantity do you need to find, and in which units?','bridge-find');
  if(terms.length){
    const block=node('div','','bridge-terms');
    block.append(node('h5','Key terms'));
    for(const {term,definition} of terms){
      const line=node('p');
      line.append(node('strong',term+'.'),' '+definition);
      block.append(line);
    }
    section.append(block);
  }
  return section;
}
