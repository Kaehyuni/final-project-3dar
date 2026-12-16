// BioBridge handouts/topics/old-11.pdf (Common polyatomic ions). Keep
// atom counts and net charges separate, including when parsing plain text.
const ions=[
  ['acetate','C2H3O2',-1,'CH3COO','CH3CO2'],['ammonium','NH4',1],
  ['carbonate','CO3',-2],['chlorate','ClO3',-1],['chlorite','ClO2',-1],
  ['chromate','CrO4',-2],['cyanide','CN',-1],['dichromate','Cr2O7',-2],
  ['dihydrogen phosphate','H2PO4',-1],['hydrogen carbonate','HCO3',-1,'bicarbonate'],
  ['hydrogen phosphate','HPO4',-2],['hydrogen sulfate','HSO4',-1,'bisulfate'],
  ['hydroxide','OH',-1],['hypochlorite','ClO',-1,'OCl'],['nitrate','NO3',-1],
  ['nitrite','NO2',-1],['oxalate','C2O4',-2],['perchlorate','ClO4',-1],
  ['permanganate','MnO4',-1],['peroxide','O2',-2],['phosphate','PO4',-3],
  ['sulfate','SO4',-2],['sulfite','SO3',-2],['thiosulfate','S2O3',-2]
];
const sign=n=>n>0?'+':'−';
const charge=n=>sign(n)+Math.abs(n);
const formula=([,base,n])=>base.replace(/\d/g,d=>'₀₁₂₃₄₅₆₇₈₉'[d])+['','','²','³'][Math.abs(n)]+(n>0?'⁺':'⁻');
const label=row=>row[0]+' '+formula(row);
const suffix='Within the same family, -ate has one more oxygen than -ite. Nitrate is NO₃⁻ and nitrite is NO₂⁻. The ending alone does not tell you the charge or the total oxygen count.';
const definition='A polyatomic ion is a group of bonded atoms with an overall charge. A subscript counts atoms. A superscript shows the charge of the whole group. For example, SO₄²⁻ has one sulfur and four oxygen atoms with a total charge of −2.';
const balance='Keep each ion together. In calcium nitrate, one Ca²⁺ needs two NO₃⁻ groups because (+2) + 2(−1) = 0. Write Ca(NO₃)₂. The outer 2 multiplies every atom inside the parentheses.';
function identify(input){
  const raw=input.replace(/\s/g,'').replace(/[₀-₉]/g,d=>'₀₁₂₃₄₅₆₇₈₉'.indexOf(d))
    .replace(/[¹²³⁴⁵⁶⁷⁸⁹]/g,d=>'^'+(' ¹²³⁴⁵⁶⁷⁸⁹'.indexOf(d))).replaceAll('⁺','+').replace(/[⁻−]/g,'-')
    .replace(/\(([+-]?\d?[+-]?)\)$/,'^$1').replace(/sulph/ig,'sulf');
  for(const ion of ions){
    for(const alias of [ion[0],ion[1],...ion.slice(3)]){
      if(/^[a-z]/.test(alias)){
        if(raw.toLowerCase()===alias.replaceAll(' ',''))return {ion};
        continue;
      }
      if(!raw.toLowerCase().startsWith(alias.toLowerCase()))continue;
      if(/^(?:Co3|No[23]|Nh4)/.test(raw))continue; // Distinct two-letter element symbols.
      const extra=raw.slice(alias.length);
      // ClO4− is perchlorate. Never read the 4 as a charge on ClO.
      if(/^\d/.test(extra)&&!/[0-9]$/.test(alias))continue;
      if(!extra)return {ion,bare:true};
      const match=/^\^?(?:(\d?)([+-])|([+-])(\d))$/.exec(extra);
      if(match){
        const entered=Number(match[1]||match[4]||1)*((match[2]||match[3])==='+'?1:-1);
        return {ion,wrong:entered!==ion[2]};
      }
    }
  }
}

function describe({ion,wrong,bare}){
  const [name,base,n]=ion;
  const counts=Array.from(base.matchAll(/([A-Z][a-z]?)(\d*)/g),m=>[m[1],Number(m[2]||1)]);
  const atoms=counts.map(([symbol,count])=>count+' '+symbol).join(' + ');
  const total=counts.reduce((sum,[,n])=>sum+n,0);
  const other=ion.slice(3).find(word=>/^[a-z]/.test(word));
  const alias=other?' (also called '+other+')':'';
  const text=name[0].toUpperCase()+name.slice(1)+alias+' is '+formula(ion)+'. Its net charge is '+charge(n)+', so it is '+(n>0?'a cation':'an anion')+'. One ion contains '+atoms+', or '+total+' atoms in total.';
  const intro=wrong?'Check the charge you entered. It differs from the common ion in the handout. ':
    bare?'The formula alone has no charge marked. If you mean the polyatomic ion, use its superscript. ':'';
  return {text:intro+text,ion:name};
}

function ionAnswer(q,previous,elements){
  const count=/^how many(?: ([a-z]+))? atoms (?:are (?:there )?in|in|does) (?:a |an |one |the )?(.+?)(?: ion)?(?: have| contain)?$/i.exec(q);
  if(count){
    const target=count[2]==='it'?previous?.ion:count[2];
    const found=target&&identify(target);
    if(!found||found.bare&&!/\bion\b/i.test(q))return null;
    const answer=describe(found);
    if(!count[1]||count[1]==='total')return answer;
    const element=elements.find(e=>e.symbol===count[1]||e.name.toLowerCase()===count[1].toLowerCase());
    if(!element)return null;
    const match=Array.from(found.ion[1].matchAll(/([A-Z][a-z]?)(\d*)/g)).find(m=>m[1]===element.symbol);
    const n=match?Number(match[2]||1):0;
    return {...answer,text:'One '+found.ion[0]+' ion contains '+n+' '+element.name.toLowerCase()+' atom'+(n===1?'':'s')+'. '+answer.text};
  }
  if(/^(?:what (?:is|are) |define |explain )?(?:an? )?(?:(?:mono|poly)atomic )?(?:cat|an)ions?(?: (?:vs\.?|and|or) (?:an? )?(?:cat|an)ions?)?$/i.test(q)){
    return {text:'A cation has a positive charge, such as Na⁺ or NH₄⁺. An anion has a negative charge, such as Cl⁻ or SO₄²⁻. Monatomic means one atom. Polyatomic means several bonded atoms.'};
  }
  if(/\b(?:polyatomic(?: ions?|s)?|monatomic ions?)\b/i.test(q)&&!/[\d₀-₉]/.test(q)){
    if(/\b(?:list|chart|table|common|all|examples|show me)\b/i.test(q))return {text:'The 24 ions in the BioBridge handout, grouped by net charge\n\n'+
      [1,-1,-2,-3].map(n=>charge(n)+'   '+ions.filter(row=>row[2]===n).map(label).join(' · ')).join('\n\n')};
    if(/\b(?:balance|brackets|parentheses|formula writing|write (?:ionic )?formulas)\b/i.test(q))return {text:balance};
    if(/^(?:(?:what (?:are|is)|explain|define|tell me about|help me with) )?(?:(?:an?|the) )?polyatomics?(?: ions?)?$/i.test(q))return {text:definition+'\n\n'+balance};
  }
  const pair=/^(?:(?:what(?: is|'s) the )?difference between |compare )?(.+?) (?:and|versus|vs\.?) (.+)$/i.exec(q);
  if(pair){
    if(/^-?ate$/i.test(pair[1])&&/^-?ite$/i.test(pair[2]))return {text:suffix};
    const a=identify(pair[1])?.ion,b=identify(pair[2])?.ion;
    if(a&&b)return {text:label(a)+' has charge '+charge(a[2])+'. '+label(b)+' has charge '+charge(b[2])+'.'+
      (a[0].replace(/ate$/,'ite')===b[0]||b[0].replace(/ate$/,'ite')===a[0]?' '+suffix:'')};
  }
  if(previous?.ion&&/^(?:what(?: is|'s) (?:its|the) (?:charge|name|formula)|what charge does it have|how many atoms (?:are in it|does it have))$/i.test(q)){
    const ion=ions.find(row=>row[0]===previous.ion);
    if(ion)return describe({ion});
  }
  const item=q.replace(/^(?:what|which) (?:polyatomic )?ion is (.+)$/i,'$1')
    .replace(/^is (.+?) (?:a |an )?polyatomic ion$/i,'$1')
    .replace(/^what (?:is )?(?:the )?(?:charge|formula) (?:is|does) (.+?)(?: have)?$/i,'$1')
    .replace(/^(?:what(?: is|'s)|what are|give me|show me|look up|tell me about|name|identify|define|explain) /i,'')
    .replace(/^(?:the |an? )?/i,'')
    .replace(/^(?:(?:net|ionic|chemical|overall|ion) )?(?:name|charge|formula|symbol)(?: and (?:name|charge|formula|symbol))? (?:of|on|for) (?:the |an? )?/i,'')
    .replace(/^polyatomic ion /i,'').replace(/(?:'s)? (?:charge|formula|name|symbol|called)$/i,'').replace(/ ion$/i,'');
  const found=identify(item);
  if(!found)return null;
  // Uncharged O2, NO2, SO3 and similar formulas also name neutral molecules.
  if(found.bare&&/^(?:O2|NO2|SO3|CN|OH)$/i.test(found.ion[1])&&!/\b(?:ion|charge|polyatomic)\b/i.test(q))return null;
  return describe(found);
}

// Trend conventions and exceptions: OpenStax Chemistry 2e §§6.5 and 7.2.
// A row's position supports predictions, not invented numerical properties.
const trends={
  periodic:[/\b(?:periodic(?: table)? trends?|periodicity|trends? (?:in|on|of) (?:the )?periodic table)\b/i,
    'Across a period (left → right), atomic radius generally decreases. First ionization energy and electronegativity generally increase. Down a group (top → bottom), radius generally increases and the other two generally decrease. For example, Na is larger than Cl in period 3 and K is larger than Li in group 1. There are exceptions.'],
  ionic:[/\b(?:ionic (?:radii|radius|size)|ion (?:radii|radius|size)|isoelectronic)\b/i,
    'A cation is smaller than its parent atom. An anion is larger than its parent atom. For ions with the same number of electrons, more protons pull that electron cloud closer. For example, O²⁻, F⁻ and Na⁺ each have 10 electrons. Their sizes decrease in that order.'],
  radius:[/\b(?:atomic (?:radii|radius|size)|atom size|size of (?:an? )?atoms?|larger atom|smaller atom|atoms? (?:get|become) (?:larger|smaller|bigger))\b/i,
    'Atomic radius measures atomic size. Across a period it generally decreases as added protons pull electrons in the same shell closer. Down a group it increases as atoms gain occupied shells.'],
  affinity:[/\belectron affinit(?:y|ies)\b/i,
    'Electron affinity describes the energy change when an isolated gaseous atom gains an electron. Using the energy-change convention, more negative means more energy released. The change often becomes more negative across a period. Down a group, the pattern is less reliable. Chlorine releases more energy than fluorine because an added electron encounters less crowding in chlorine’s larger shell.'],
  energy:[/\b(?:ioni[sz]ation (?:energ(?:y|ies)|potential)|energy (?:needed |required )?to remove an electron)\b/i,
    'First ionization energy is the energy needed to remove one electron from a neutral gaseous atom in its ground state. It generally rises across a period as nuclear attraction strengthens and falls down a group as distance and shielding increase.'],
  electronegativity:[/\belectronegativ(?:ity|ities|e)\b/i,
    'Electronegativity describes how strongly a bonded atom attracts shared electrons. It generally rises across a period and falls down a group. Fluorine is highest on the Pauling scale. Noble gases are usually left out of these comparisons.'],
  metallic:[/\b(?:metallic (?:character|trend|properties)|more metallic|less metallic)\b/i,
    'Metallic character generally increases toward the lower left of the main groups. The outer electrons are easier to remove when distance and shielding reduce the pull they feel.'],
  shielding:[/\b(?:shielding(?: effect)?|effective nuclear charge|Z_?eff)\b/i,
    'Inner electrons shield outer electrons from some of the nucleus’s attraction. The remaining pull is related to effective nuclear charge. Across a main-group period, shielding by inner electrons changes little as proton count rises. Down a group there are more inner shells.']
};

function namedElements(q,elements){
  const words=q.match(/[A-Za-z]+/g)||[];
  return elements.filter(e=>words.some(word=>word===e.symbol||word.toLowerCase()===e.name.toLowerCase()||
    e.symbol.length===2&&!/^(?:he|as|in|at|no|be|am|to|it|me|is|on|of|or|up|do|by|so|we|my|an|if|ne)$/i.test(word)&&word.toLowerCase()===e.symbol.toLowerCase()));
}

function compare([a,b],key){
  const pair=[a.symbol,b.symbol].sort().join(' ');
  if(key==='affinity')return pair==='Cl F'?'Chlorine has the more exothermic first electron affinity.':'Use a table of measured electron affinities for this pair. Position alone can be misleading.';
  if(!['energy','radius','electronegativity','metallic'].includes(key))return '';
  if(key==='energy'){
    if(['B Be','Al Mg'].includes(pair))return (pair==='B Be'?'Be > B':'Mg > Al')+' for first ionization energy. A new p subshell starts on the right, so the first p electron is easier to remove.';
    if(['N O','P S'].includes(pair))return (pair==='N O'?'N > O':'P > S')+' for first ionization energy. Pairing electrons in one p orbital creates repulsion that makes one easier to remove.';
  }
  const dx=a.group-b.group,dy=a.period-b.period;
  if([a,b].some(e=>!e.group||!e.period||e.group>2&&e.group<13||e.group===18&&key!=='energy'||e.period>4||e.symbol==='Ga')||
     dx*dy>0||!dx&&!dy||key==='metallic'&&[a,b].some(e=>e.symbol==='H')){
    return 'The simple arrows are not enough for this pair. Compare values measured using the same definition and scale.';
  }
  const up=key==='energy'||key==='electronegativity';
  const [high,low]=((dx||-dy)>0)===up?[a,b]:[b,a];
  const property={radius:'atomic radius',energy:'first ionization energy',metallic:'metallic character',electronegativity:'electronegativity'}[key];
  return 'Predicted '+property+' from larger to smaller is '+high.name+' ('+high.symbol+') > '+low.name+' ('+low.symbol+'). '+
    (dy===0?'They are in the same period.':dx===0?'They are in the same group.':'The row and column trends point the same way.');
}

export function ionOrTrend(question,elements=[],previous){
  const q=question.replace(/’/g,"'").trim().replace(/[.!?]+$/,'').replace(/\s+/g,' ')
    .replace(/^(?:(?:can|could|would) you )?(?:please )?/i,'');
  if(!q||q.length>320||/\b(?:worksheet|practice|quiz|exam|homework|balance (?:this|the) (?:reaction|equation)|grams?|moles?|molality|molarity|yield|mol(?:ar)? mass|molar masses|oxidation (?:state|number)|calculate|stoichiometr\w*)\b|→|->|\d\s*(?:mL|k?g|mol|M|k?J)\b/i.test(q))return null;
  const ion=ionAnswer(q,previous,elements);
  if(ion)return ion;
  const topics=Object.keys(trends).filter(k=>trends[k][0].test(q));
  if(topics.length===2&&!topics.includes('periodic')&&/\b(?:difference|and|versus|vs|compare)\b/i.test(q)){
    return {text:topics.map(k=>trends[k][1]).join('\n\n')};
  }
  let key=topics[0];
  if(!key&&previous?.trend&&Object.hasOwn(trends,previous.trend)&&/^(?:(?:what|how) about )?(?:(?:across|down|up) (?:the |a )?(?:group|period)|why(?: is that)?)$/i.test(q)){
    key=previous.trend;
  }
  if(!key&&/\b(?:mass|protons?|weight|number|charge|valence|density|reactivity)\b/i.test(q))return null;
  if(!key&&!/\b(?:bigger|larger|smaller|largest|smallest)\b/i.test(q))return null;
  const atoms=namedElements(q,elements);
  if(!key&&atoms.length!==2)return null;
  key||='radius';
  const charged=/[A-Za-z][\d⁰-⁹²³¹]*[+−⁺⁻-](?:\s|,|$)/.test(q);
  if(charged&&key==='radius')key='ionic';
  const lead=atoms.length===2&&!charged?compare(atoms,key):'';
  return {text:(lead?lead+'\n\n':'')+trends[key][1],trend:key};
}
