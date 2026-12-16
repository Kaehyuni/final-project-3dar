import {loadElements} from './bridge-element-data.mjs';
import {ionOrTrend} from './bridge-ions.mjs';

const properties=/\b(?:atomic (?:mass|weight|number|no)|molar mass|weight|mass|element(?: name)?|symbol|charge|ionic charge|name|group|period|family|protons?|electrons?|valence|configuration|periodic table)\b/i;
const aliases={aluminium:'aluminum',cesium:'caesium',caesium:'cesium',sulphur:'sulfur',tungsten:'wolfram',wolfram:'tungsten'};
const ionNames={chloride:'Cl',fluoride:'F',bromide:'Br',iodide:'I',oxide:'O',sulfide:'S',nitride:'N',phosphide:'P',hydride:'H'};
const roman=['','I','II','III','IV','V','VI','VII','VIII'];
const clean=text=>text.trim().replace(/[’]/g,"'").replace(/\s+/g,' ').replace(/[.!?]+$/,'')
  .replace(/^(?:hi |hey |hello )?(?:please )?(?:(?:can|could|would) you )?(?:please )?/i,'')
  .replace(/(?:,? please| on (?:the )?periodic table)$/i,'').trim();

function elementFor(token,elements){
  const lower=token.toLowerCase();
  const lookup=lower==='aluminum'?'aluminium':aliases[lower];
  return elements.find(e=>e.name.toLowerCase()===lower||e.name.toLowerCase()===lookup
    ||e.symbol===ionNames[lower]||e.symbol===token||e.symbol.toLowerCase()===lower&&
      !['CO','NO','NH','CN','CS','SN','HF','HS','SO','OS','SC','SI','NI','NP','AS','IN'].includes(token));
}

function describe(row,q,specified,asIon){
  const {name,symbol,z,period,group,family,mass,charge}=row;
  const heading=name+' ('+symbol+')';
  const location='Period '+period+(group?', group '+group:'')+' · '+family.replaceAll('-',' ')+'.';
  const count='Atomic number '+z+' means '+z+' proton'+(z===1?'':'s')+'.';
  const weight=mass==='—'?name+' has no standard atomic weight. Choose a specific isotope to look up its mass.':
    'Average atomic mass ≈ '+mass+' u'+(/\bmolar mass\b/i.test(q)?'. One mole of '+symbol+' atoms has a mass of about '+mass+' g.':'.');
  const typical=charge?(charge.includes(',')?'Common ion charges include ':'A common ion charge is ')+charge+'.':'';
  const neutral='Neutral '+name.toLowerCase()+' has charge 0 and '+z+' electron'+(z===1?'':'s')+'.';
  const lines=[];
  if(specified!==undefined){
    const electrons=z-specified;
    if(electrons<0)return 'That charge would require removing more electrons than the neutral atom has. Check the symbol and the charge.';
    lines.push('The '+symbol+' ion with charge '+(specified>0?'+':'−')+Math.abs(specified)+' has '+electrons+' electron'+(electrons===1?'':'s')+'.');
  }else if(asIon||/\b(?:charge|ions?|electrons?)\b/i.test(q)){
    lines.push(neutral);
    if(charge){
      lines.push(typical);
      if(charge.includes(','))lines.push('Use the compound formula or the Roman numeral in the ion name to identify which charge applies.');
      else lines.push('A positive ion has lost electrons. A negative ion has gained them.');
    }else lines.push('I don’t have a verified common single-atom ion charge here. Which compound or ion do you mean?');
  }
  if(/\b(?:electron configuration|configuration)\b/i.test(q)&&!specified&&row.config)lines.push('Neutral atom configuration '+row.config+'.');
  if(/\bvalence\b/i.test(q)&&!specified)lines.push(row.valence==null?'For this element, the electrons involved in bonding can depend on the compound.':'The neutral atom has '+row.valence+' valence electron'+(row.valence===1?'':'s')+'.');
  if(/\b(?:mass|weight)\b/i.test(q))lines.unshift(weight);
  else if(!lines.length)lines.push(weight);
  lines.push(count);
  lines.push(location);
  if(lines.length===3&&charge&&!/\b(?:charge|ions?|electrons?)\b/i.test(q)&&!specified)lines.push(typical);
  return heading+' · '+lines.join(' ');
}

// Deliberately narrow grammar. A number alone may be an answer to a quiz,
// and symbols such as "In" and "He" can also be ordinary words.
export function elementAnswer(text,elements,previous){
  const q=clean(text).replace(/^tell me (?=(?:what|which|how|where)\b)/i,'').replace(/^whats /i,"what's ").replace(/ atomic #\s*/i,' atomic number ')
    .replace(/\s+and (?:its|the) (?:charge|mass|symbol|name|atomic number)$/i,'');
  if(!q||q.length>175||/\b(?:calculate|solve|balance|equation|grams?|convert|isotope|neutrons?|mass number|lewis|orbitals?|molecules?|moles?|oxidation|example|handout|video|quiz|practice|draw)\b/i.test(q))return null;
  if(/^(?:(?:what(?: is|'s)|show me|explain|how (?:do i|to) (?:read|use)) )?(?:the |a )?periodic table(?: of elements)?$/i.test(q)
    ||/^(?:what is|what are|what's|explain) (?:the difference between |an? )?(?:groups?|periods?)(?: (?:and|vs\.?) (?:periods?|groups?))?$/i.test(q)){
    return {table:true,text:'The periodic table arranges elements by atomic number, the number of protons. Rows are periods. Columns are groups, and elements in a group often behave similarly. For example, sodium (Na) is in period 3 and group 1. Its atomic number is 11 and its average atomic mass is about 22.990 u. Search by 11, Na or sodium to find the same tile.'};
  }
  const position=/^(?:(?:what|which|list|show me) (?:the )?elements? (?:are |is )?(?:in )?)?(group|period) (\d{1,2})(?: (?:and |, )?(group|period) (\d{1,2}))?$/i.exec(q);
  if(position){
    const list=elements.filter(e=>e[position[1].toLowerCase()]===Number(position[2])&&
      (!position[3]||e[position[3].toLowerCase()]===Number(position[4])));
    if(list.length===1)return {element:list[0].z,text:describe(list[0],q)};
    if(list.length)return {table:true,text:'In the BioBridge table, '+position[1].toLowerCase()+' '+position[2]+' includes '+list.map(e=>e.name+' ('+e.symbol+')').join(', ')+'.'};
  }
  if(/^(?:what(?:'s| is) (?:the )?charge (?:of|on) (?:an? )?neutral atom|what charge does (?:an? )?neutral atom have)$/i.test(q))
    return {text:'A neutral atom has net charge 0. The number of positive protons equals the number of negative electrons. Losing one electron makes a +1 ion and gaining one makes a −1 ion.'};
  const explicit=q.match(/^(?:what(?:'s| is| are)|which|identify|find|tell me(?: about)?|show me|give me|look up|name|how many|what|and|how about|what about)\s+/i);
  const pair=/^(.+\b(?:mass|weight|symbol|number|charge|group|period)s? (?:of|for) )([A-Za-z]+) (?:and|vs\.?) ([A-Za-z]+)$/i.exec(q);
  if(pair){
    const rows=pair.slice(2).map(value=>elementFor(value,elements));
    if(rows.every(Boolean))return {text:rows.map(row=>describe(row,q)).join('\n\n')};
  }
  const number=/^(?:what|which) (?:element|atom) is (?:number |#)?(\d{1,3})$/i.exec(q)
    ||/^(?:(?:what|which|name|identify) (?:is )?(?:the |an? )?)?(?:(?:element|atom) )?(?:(?:has|with) )?(?:the |an? )?(?:atomic (?:number|no\.?)|element(?: number)?|#|z)\s*(?:of|is|=|:|#)?\s*(\d{1,3})$/i.exec(q)
    ||/^(?:what|which) (?:element|atom) (?:has|contains) (\d{1,3}) protons?$/i.exec(q);
  let row,charge,asIon=false;
  if(number){
    row=elements.find(e=>e.z===Number(number[1]));
    if(!row)return {text:'The periodic table has atomic numbers 1 through 118. Check the number and try again.'};
  }else{
    const target=q.replace(/^(?:what about |where is |what does |what(?:'s| is| are) |which |what |how many |find |identify |give me |tell me (?:about )?|show me |look up |name |(?:and )?(?:what|how) about |and )/i,'')
      .replace(/^(?:what|how) about /i,'')
      .replace(/ (?:stand for|mean|represent|have|form|is it|is this)$/i,'')
      .replace(/^(?:the |an? )/i,'')
      .replace(/^(?:element|atom) (?:has|is|with) (?:the )?(?:chemical )?(?:symbol (?:of )?)?/i,'')
      .replace(/^(?:is )?(?:the )?(?:(?:(?:average |relative |standard |common |usual |typical |net |neutral |chemical |ionic |ion |atomic |element |molar |valence |electron )*(?:symbols?|charges?|name|number|mass|weight|family|group|period|protons?|electrons?|configuration)|element|atom|ion|periodic table)(?:,? and |,\s*|\s+(?:(?:of|for|on|in|does|is|are|would|has|belongs to) )?(?:the |an? )?|$))+/i,'')
      .replace(/(?:'s)? (?:is in |belongs to )?(?:(?:an? |the |neutral |common |average |standard |chemical |ionic |ion |element |atomic |molar |valence |electron )*(?:charge|symbol|mass|number|name|group|weight|period|family|atom|ion|element|protons?|electrons?|configuration))$/i,'')
      .replace(/^(?:a |an |the |neutral )/i,'').replace(/(?:'s| in)$/i,'').trim();
    if(!target||/^(?:it|its|this|that|that element|this element)$/i.test(target)){
      if(properties.test(q)&&previous?.element&&!/^what(?: is|'s) (?:an? )?atomic (?:number|mass|weight)$/i.test(q))row=elements.find(e=>e.z===previous.element);
    }else{
      if(!explicit&&!properties.test(q)&&/^(?:a|b|c|d|i|no|ok|hi|am|as|at|he|be|in|it|is|or|to|by|me|us|so|we|do|go|yes|on|if|oh)$/i.test(target)&&!(/^(?:He|In|Am|As|At|Be)$/.test(target)))return null;
      const parts=/^([A-Za-z]{1,18})(?:\s*(?:\(([IV]+)\)|\^?(\d)?([+−-])|([+-])(\d)))?$/i.exec(target.normalize('NFKC'));
      if(!parts)return null;
      row=elementFor(parts[1],elements);
      asIon=Boolean(ionNames[parts[1].toLowerCase()]||/\bion\b/i.test(q));
      if(parts[2])charge=roman.indexOf(parts[2].toUpperCase());
      else if(parts[4]||parts[5])charge=Number(parts[3]||parts[6]||1)*((parts[4]||parts[5])==='+'?1:-1);
      if(parts[2]&&charge<=0||charge===0)return null;
    }
  }
  if(row)return {element:row.z,text:describe(row,text,charge,asIon)};
  if(/^(?:what is |what's )?(?:an? |the )?atomic number$/i.test(q))return {text:'The atomic number counts protons in the nucleus. Oxygen always has 8 protons, so its atomic number is 8. Gaining electrons changes the charge and leaves the atomic number alone.'};
  if(/^(?:what is |what's )?(?:an? |the )?(?:average )?atomic (?:mass|weight)$/i.test(q))return {text:'The average atomic mass on a periodic table accounts for the masses and abundances of an element’s isotopes. Chlorine averages about 35.45 u. A mass number counts protons plus neutrons in one isotope and is a whole number.'};
  return null;
}

export async function referenceAnswer(question,previous){
  if(!question||question.length>250||/[\n=]/.test(question)&&!/^(?:what is )?z\s*=/i.test(question))return null;
  question=question.replace(/^what is (?=z\s*=)/i,'');
  let elements;
  try{
    elements=await loadElements();
  }catch{
    return properties.test(question)&&question.length<75?{text:'The periodic table couldn’t load. Check your connection and try again.'}:null;
  }
  const atom=elementAnswer(question,elements,previous);
  if(atom?.element&&/\bCn\b/.test(question))return atom;
  if(/\bO2[−-](?=\s|$|[.?!])/.test(question))return {text:'Do you mean oxide, O²⁻ (one oxygen with charge −2), or superoxide, O₂⁻ (two oxygen atoms sharing charge −1)? A subscript counts atoms and a superscript shows charge.'};
  if(clean(question).replace(/^(?:what is|what's|identify|name|what does) /i,'').replace(/ stand for$/i,'')==='CO')return {text:'CO is carbon monoxide, one carbon atom and one oxygen atom. Co with a lowercase o is the symbol for cobalt.'};
  return ionOrTrend(question,elements,previous)||atom;
}
