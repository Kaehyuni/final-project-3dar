import {problemSource} from './bridge-problem-text.mjs';

// Direct titrations only. The NaOH coefficient counts the acidic protons
// neutralized per molecule at the specified endpoint.
const acids=[
  {name:'phosphoric acid',formula:'H3PO4',label:'H₃PO₄',ratio:3},
  {name:'sulfuric acid',formula:'H2SO4',label:'H₂SO₄',ratio:2},
  {name:'hydrochloric acid',formula:'HCl',label:'HCl',ratio:1}
];
const number=String.raw`(?<![\w.,+−-])(\d+(?:\.\d+)?|\.\d+)\s*`;
const milliliters=m=>Number(m[1])*(m[2]==='L'?1000:1);


// A small lowered 4 sometimes appears as a comma. Only use an intact
// repetition AND the matching acid name in the question as evidence.
// Never change a digit, a measurement or an ambiguous acid. Keep the original paste intact.
function repeatedAcid(text){
  if(!/O,/.test(text)||problemSource(text).trim()!==text.trim()||
     /\b(?:phosphorous|sulfurous|hypophosphorous) acid\b|\b(?:my thinking|i (?:used|think|got)|my answer)\b/i.test(text))return;
  const matches=acids.filter(a=>a.ratio>1&&new RegExp('\\b'+a.name+'\\b','i').test(text));
  if(matches.length!==1)return;
  const {name,formula,label}=matches[0];
  const stem=formula==='H3PO4'?'H[3₃]PO':'H[2₂]SO';
  if(!new RegExp('\\b'+stem+'[4₄](?=$|[\\s),.;?!])').test(text))return;
  const damaged=new RegExp('\\b'+stem+',(?=\\)|\\s+(?:solution|sample|acid)\\b)','g');
  const correctedQuestion=text.replace(damaged,label);
  if(correctedQuestion===text)return;
  return {correctedQuestion,formulaNote:'I used '+label+' for the unclear formula because the name '+name+' and a clear copy of the formula agree. Check the image to confirm.'};
}

export function explainTitration(text){
  if(typeof text!=='string'||text.length>2000)return null;
  const repair=repeatedAcid(text);
  const plan=directTitration(repair?.correctedQuestion||text);
  // All original checks for formula conflicts, units, endpoint and reagent
  // roles must pass before the correction is used in a worksheet.
  return repair&&plan?.steps?{...plan,...repair}:plan;
}

function directTitration(text){
  const input=String(text).replace(/[₀-₉]/g,d=>'₀₁₂₃₄₅₆₇₈₉'.indexOf(d)).replace(/\s+/g,' ').trim();
  if(input.length>2000||!/\b(?:titrat\w*|neutraliz\w*|neutralis\w*|reach(?:es|ed)? (?:the )?equivalence(?: point)?|equivalence point)\b/i.test(input)||
     !/\b(?:molarity|concentration)\b/i.test(input)||!/\b(?:NaOH|sodium hydroxide)\b/i.test(input))return null;
  const found=acids.filter(a=>new RegExp('\\b(?:'+a.name+'|'+a.formula+')\\b','i').test(input));
  const ask=prompt=>({prompt});
  if(found.length!==1)return found.length?ask('Which acid is being titrated? Check the names and formulas in the worksheet.'):null;
  const {name,formula,label,ratio}=found[0];
  if(/\b(?:back titration|excess|mixture|dilut\w*|purity|partially|incomplete)\b/i.test(input))return null;
  const acidTokens=input.match(/\bH[\d;:,.]*\s*[PS]\s*[O0]\d*\b/gi)??[];
  if(/\bNa0H\b/i.test(input)||acidTokens.some(token=>token!==formula)){
    return ask('Please check the subscripts and chemical formulas in the preview before calculating the mole ratio.');
  }
  if(/\b(?:unknown|molarity of|concentration of)\s+(?:the\s+)?(?:NaOH|sodium hydroxide|base)\b/i.test(input))return null;
  const full=/\b(?:complete neutrali[sz]ation|(?:completely|fully) neutrali[sz]e[ds]?|neutrali[sz]e[ds]? completely)\b/i.test(input);
  if(ratio>1&&(!full||/\b(?:first|second|1st|2nd)\s+(?:equivalence|end)\s*point\b/i.test(input))){
    return ask('Which endpoint does the given NaOH volume represent? Check the question before choosing your mole ratio.');
  }
  const volumes=[...input.matchAll(new RegExp(number+'(mL|L)\\b','g'))];
  const strengths=[...input.matchAll(new RegExp(number+'(mM|M)\\b','g'))];
  if(volumes.length!==2||strengths.length!==1||[...volumes,...strengths].some(m=>!(Number(m[1])>0))){
    return ask('Check the acid sample volume, the volume of NaOH added and the NaOH concentration. Include a unit for each measurement.');
  }
  // Associate quantities with the reagent they modify, even in reverse order.
  const after=m=>input.slice(m.index+m[0].length).trim();
  const reagent=m=>after(m).replace(/^(?:(?:sample of|of|a|an|the|standardized|standard|unknown|aqueous)\s+)+/i,'')
    .replace(/^(?:\d+(?:\.\d+)?|\.\d+)\s*m?M\s+/,'');
  const isBase=m=>/^(?:sodium hydroxide|NaOH|base)\b/i.test(reagent(m));
  const isAcid=m=>new RegExp('^(?:'+formula+'|'+name+'|acid)\\b','i').test(reagent(m));
  const acid=volumes.find(isAcid),base=volumes.find(isBase),strength=strengths[0];
  if(!acid||!base||!isBase(strength))return ask('Label each volume with its reagent and confirm the concentration belongs to NaOH.');

  const acidML=milliliters(acid),baseML=milliliters(base);
  const baseM=Number(strength[1])/(strength[2]==='mM'?1000:1);
  // Use readings only to choose different example data. Never solve the worksheet.
  const acidMoles='mol '+label;
  const baseUnit=strength[2]==='mM'?'mmol NaOH':'mol NaOH';
  const liters={start:'mL',top:'L',bottom:'mL',end:'L',reverse:true};
  const steps=[
    {title:'Convert the NaOH volume to moles',
      formula:strength[2]==='mM'?'n (mmol) = C (mM) × V (L)':'n (mol) = M (mol/L) × V (L)',
      hint:'Start with the volume of base. Use the concentration as a conversion factor. '+(strength[2]==='mM'?'A millimolar concentration gives millimoles per liter.':'Molarity gives moles per liter.'),
      rows:[
        ...(base[2]==='mL'?[{...liters,label:'Convert the NaOH volume to liters'}]:[]),
        {label:'Use the NaOH concentration',start:'L',top:baseUnit,bottom:'L',end:baseUnit},
        ...(strength[2]==='mM'?[{label:'Convert millimoles to moles',start:baseUnit,top:'mol NaOH',bottom:baseUnit,end:'mol NaOH'}]:[])
      ]},
    {title:'Use the mole ratio to find moles of '+label,hint:'Use a for the acid coefficient and b for the NaOH coefficient in your balanced equation. Which substance should cancel so that only moles of acid remain?',
      formula:'n(acid) = n(base) × a ÷ b',
      start:'mol NaOH',top:acidMoles,bottom:'mol NaOH',end:acidMoles,reverse:true},
    {title:'Calculate the molarity of '+label,formula:'M = n (mol) ÷ V (L)',
      hint:'Use the original acid volume. The target is moles of acid per liter of acid solution. Use 1 for the unitless part of the reciprocal.',
      rows:[
        ...(acid[2]==='mL'?[{...liters,label:'Convert the acid volume to liters'}]:[]),
        {label:'Use the reciprocal of the acid volume',start:acidMoles,top:'',bottom:'L',end:'mol/L',reverse:true}
      ]}
  ];
  const salt={H3PO4:'Na₃PO₄',H2SO4:'Na₂SO₄',HCl:'NaCl'}[formula];
  return {equation:label+' + NaOH → '+salt+' + H₂O',prompt:'Build each conversion factor and check which units cancel. You do the arithmetic.',
    steps,example:referenceExample(label,new Set([acidML,baseML,baseM,Number(acid[1]),Number(base[1]),Number(strength[1])]))};
}

// A different acid and base keep the worksheet equation and its coefficients private.
function referenceExample(studentAcid,used){
  const [a,b,m]=[[20,30,.120],[15,36,.175],[12,18,.160],[25,45,.250],[16,24,.100],[10,32,.400],[40,60,.300]]
    .find(values=>values.every(n=>!used.has(n)));
  const diprotic=studentAcid!=='H₂SO₄';
  const acid=diprotic?'H₂SO₄':'HCl',salt=diprotic?'K₂SO₄':'KCl';
  const ratio=diprotic?2:1;
  const c=diprotic?'2 ':'';
  const equation=acid+'(aq) + '+c+'KOH(aq) → '+salt+'(aq) + '+c+'H₂O(l)';
  const baseMol=b/1000*m,acidMol=baseMol/ratio;
  const concentration=(acidMol/(a/1000)).toPrecision(3);
  const show=x=>x.toPrecision(4);
  return {equation,
    problem:'A '+a.toFixed(2)+' mL sample of '+acid+' needs '+b.toFixed(2)+' mL of '+m.toFixed(3)+' M KOH for complete neutralization. Balance the equation and find the acid molarity.',
    steps:[
      {title:'Balance the equation',hint:acid+' supplies '+(diprotic?'two acidic hydrogens':'one acidic hydrogen')+' per molecule. Each reacts with one hydroxide ion.',math:equation},
      {title:'Convert KOH volume to moles',hint:'Put mL below the line first. Then put L below the line to leave moles of KOH.',
        lines:[
          [b.toFixed(2)+' mL','1 L','1000 mL',show(b/1000)+' L','mL'],
          [show(b/1000)+' L',m.toFixed(3)+' mol KOH','1 L',show(baseMol)+' mol KOH','L']
        ]},
      {title:'Apply the mole ratio',hint:'Read the coefficients from this example equation. Put mol KOH on the bottom to cancel it.',
        lines:[[show(baseMol)+' mol KOH','1 mol '+acid,ratio+' mol KOH',show(acidMol)+' mol '+acid,'mol KOH']]},
      {title:'Divide by the original acid volume',hint:'Convert the acid volume to liters, then multiply by its reciprocal. Liters stay in the denominator.',
        lines:[
          [a.toFixed(2)+' mL','1 L','1000 mL',show(a/1000)+' L','mL'],
          [show(acidMol)+' mol '+acid,'1',show(a/1000)+' L',concentration+' mol/L']
        ]}
    ],
    answer:concentration+' M '+acid+' (3 significant figures)'
  };
}
