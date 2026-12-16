import {ionicSkeleton} from './bridge-atoms.mjs';

// Keep the worksheet structural. Only the parallel example has values.
const factor=(formula,start,end,label)=>({formula,start,top:end,bottom:start,end,label,reverse:false});
const operand=(label,unit)=>({label,unit});
const arithmetic=(formula,operands,operator,end,label)=>({
  formula,operands,operators:operands.slice(1).map(()=>operator),end,label
});
const volume=label=>factor('V(L) = V(mL) × (1 L ÷ 1000 mL)','mL','L',label);
const concentration=species=>factor('n = V(L) × M','L','mol '+species,species+' in solution');
const step=(title,hint,...rows)=>({title,hint,rows});
const entry=(formula,label)=>({formula,label,text:true});

function combustionAnalysis(){
  return {
    prompt:'Follow carbon into CO₂ and hydrogen into H₂O. Use the sample mass to account for oxygen.',
    steps:[
      step('Count carbon and hydrogen in moles',
        'Use the periodic table to add the atomic masses in each product. Divide the product mass by its molar mass. Read the C and H subscripts to set the mole ratios.',
        factor('n(CO₂) = m(CO₂) ÷ M(CO₂)','g CO₂','mol CO₂'),
        factor('n(C) = n(CO₂) × C atoms per CO₂','mol CO₂','mol C'),
        factor('n(H₂O) = m(H₂O) ÷ M(H₂O)','g H₂O','mol H₂O'),
        factor('n(H) = n(H₂O) × H atoms per H₂O','mol H₂O','mol H')),
      step('Recover the oxygen in the sample',
        'Some oxygen in the products came from the gas used for combustion. Subtract the carbon and hydrogen masses from the original sample mass.',
        factor('m(C) = n(C) × M(C)','mol C','g C'),
        factor('m(H) = n(H) × M(H)','mol H','g H'),
        arithmetic('m(O) = m(sample) − m(C) − m(H)',[operand('Sample','g sample'),operand('Carbon','g C'),operand('Hydrogen','g H')],'−','g O'),
        factor('n(O) = m(O) ÷ M(O)','g O','mol O')),
      step('Build the empirical formula',
        'Divide all three amounts by the smallest. If you get a fraction such as 1.5, multiply every ratio by the same small integer to clear it. Keep extra digits until you compare.',
        ...['C','H','O'].map(symbol=>arithmetic('Ratio = n(element) ÷ smallest amount',
          [operand('Element','mol '+symbol),operand('Smallest amount','mol')],'÷','ratio',symbol)),
        entry('Empirical formula = smallest whole-number ratio','Write your empirical formula')),
      step('Scale up to the molecular formula',
        'For each element, multiply the empirical subscript by its atomic mass. Add those contributions. The molecular mass divided by that sum should be close to a whole number.',
        arithmetic('M(empirical) = C contribution + H contribution + O contribution',
          ['C','H','O'].map(s=>operand(s+' contribution','g/mol')),'+','g/mol'),
        arithmetic('k = M(molecular) ÷ M(empirical)',[operand('Molecular','g/mol'),operand('Empirical','g/mol')],'÷','factor'),
        entry('Molecular subscript = empirical subscript × k','Write your molecular formula'))
    ],
    example:{
      problem:'A 0.88104 g sample containing only C, H and O produces 1.7604 g CO₂ and 0.72064 g H₂O. Its molar mass is 88.104 g/mol. Find both formulas. Use C = 12.01, H = 1.008 and O = 16.00 g/mol.',
      steps:[
        {title:'Convert product masses to atom amounts',hint:'Each CO₂ contains one C. Each water molecule contains two H atoms.',lines:[
          ['1.7604 g CO₂','1 mol CO₂','44.01 g CO₂','0.04000 mol CO₂','g CO₂'],
          ['0.04000 mol CO₂','1 mol C','1 mol CO₂','0.04000 mol C','mol CO₂'],
          ['0.72064 g H₂O','1 mol H₂O','18.016 g H₂O','0.04000 mol H₂O','g H₂O'],
          ['0.04000 mol H₂O','2 mol H','1 mol H₂O','0.08000 mol H','mol H₂O']
        ]},
        {title:'Find the mass of each known element',lines:[
          ['0.04000 mol C','12.01 g C','1 mol C','0.4804 g C','mol C'],
          ['0.08000 mol H','1.008 g H','1 mol H','0.08064 g H','mol H']
        ]},
        {title:'Find oxygen by difference',math:'0.88104 g − 0.4804 g − 0.08064 g = 0.3200 g O',
          lines:[['0.3200 g O','1 mol O','16.00 g O','0.02000 mol O','g O']]},
        {title:'Divide each amount by 0.02000 mol',math:'C ∶ H ∶ O = 0.04000 ∶ 0.08000 ∶ 0.02000 = 2 ∶ 4 ∶ 1',note:'The empirical formula is C₂H₄O.'},
        {title:'Add the atomic mass contributions',math:'(2 × 12.01) + (4 × 1.008) + 16.00 = 44.052 g/mol',note:'Carry the extra digit into the ratio.'},
        {title:'Multiply all three subscripts by the same factor',math:'88.104 g/mol ÷ 44.052 g/mol = 2',note:'Doubling C₂H₄O gives C₄H₈O₂.'}
      ],
      answer:'Empirical formula C₂H₄O. Molecular formula C₄H₈O₂.'
    }
  };
}

function precipitation(){
  return {
    prompt:'Balance the ions first. Compare how much solid each reagent could make before converting to grams.',
    steps:[
      {title:'Balance the net ionic equation',model:ionicSkeleton(['Pb²⁺','I⁻'],['PbI₂']),
        hint:'Potassium and nitrate stay dissolved. Place aqueous Pb²⁺ and I⁻ on the reactant side and the solid on the product side. Adjust only the coefficients.'},
      step('Find moles of each reacting ion',
        'Match each volume with its own solution. Each formula unit of lead nitrate supplies one Pb²⁺ and each KI supplies one I⁻.',
        volume('Lead nitrate solution'),concentration('Pb²⁺'),volume('Potassium iodide solution'),concentration('I⁻')),
      step('Compare possible product amounts',
        'Use your balanced coefficients to build both mole ratios. The smaller amount of solid determines the theoretical yield.',
        ...['Pb²⁺','I⁻'].map(s=>factor('n(PbI₂) = n('+s+') × coefficient ratio','mol '+s,'mol PbI₂','From '+s))),
      step('Convert the limiting amount to mass',
        'Add the atomic masses in one formula unit of PbI₂. Multiply the smaller product amount by this molar mass. Round only at the end.',
        factor('m(PbI₂) = n(limiting product amount) × M(PbI₂)','mol PbI₂','g PbI₂'))
    ],
    example:{
      problem:'Mix 25.0 mL of 0.180 M CaCl₂ with 35.0 mL of 0.200 M NaF. Write the net ionic equation and find the theoretical mass of CaF₂. Use 78.08 g/mol for CaF₂.',
      steps:[
        {title:'Remove spectator ions and balance',hint:'Na⁺ and Cl⁻ remain dissolved. Each solid formula unit needs one Ca and two F atoms. The charges sum to zero on both sides.',
          math:'Ca²⁺(aq) + 2 F⁻(aq) → CaF₂(s)'},
        {title:'Convert volume to moles for each ion',lines:[
          ['25.0 mL','1 L','1000 mL','0.0250 L','mL'],
          ['0.0250 L','0.180 mol Ca²⁺','1 L','0.00450 mol Ca²⁺','L'],
          ['35.0 mL','1 L','1000 mL','0.0350 L','mL'],
          ['0.0350 L','0.200 mol F⁻','1 L','0.00700 mol F⁻','L']
        ]},
        {title:'Compare both routes to the same solid',lines:[
          ['0.00450 mol Ca²⁺','1 mol CaF₂','1 mol Ca²⁺','0.00450 mol CaF₂','mol Ca²⁺'],
          ['0.00700 mol F⁻','1 mol CaF₂','2 mol F⁻','0.00350 mol CaF₂','mol F⁻']
        ],note:'Fluoride runs out first because its route makes less solid.'},
        {title:'Use the smaller amount',lines:[['0.00350 mol CaF₂','78.08 g CaF₂','1 mol CaF₂','0.27328 g CaF₂','mol CaF₂']],
          note:'The measured volumes and concentrations each have three significant figures.'}
      ],answer:'The theoretical yield is 0.273 g CaF₂. Fluoride is limiting.'
    }
  };
}

function redoxTitration(){
  return {
    prompt:'Balance atoms and total charge in acid. Your coefficients set the mole ratio for the titration.',
    steps:[
      step('Set up two half-reactions',
        'Start with MnO₄⁻ becoming Mn²⁺ and H₂O₂ becoming O₂. Balance O with water and H with H⁺. Put electrons on the more positive side until charge matches.',
        entry('Reduction · electrons enter','Permanganate half-reaction'),
        entry('Oxidation · electrons leave','Peroxide half-reaction')),
      {title:'Combine and check the net ionic equation',model:ionicSkeleton(['MnO₄⁻','H₂O₂','H⁺'],['Mn²⁺','O₂','H₂O']),
        hint:'Scale both half-reactions so electrons cancel. Cancel any H⁺ or water common to both sides. Leave out spectator K⁺.'},
      step('Convert the titrant volume to moles',
        'Use the volume of KMnO₄ added at the endpoint. Each mole of KMnO₄ supplies one mole of MnO₄⁻.',
        volume('Permanganate delivered'),concentration('MnO₄⁻')),
      step('Use your balanced mole ratio',
        'Place the coefficient for permanganate in the denominator and the coefficient for peroxide in the numerator.',
        factor('n(H₂O₂) = n(MnO₄⁻) × coefficient ratio','mol MnO₄⁻','mol H₂O₂')),
      step('Find the original peroxide concentration',
        'Use the original sample volume in liters. Multiply by 1 over that volume to divide. Leave out the titrant volume.',
        volume('Peroxide sample'),{formula:'M(H₂O₂) = n(H₂O₂) ÷ V(sample)',start:'mol H₂O₂',top:'',bottom:'L',end:'mol/L',reverse:false})
    ],
    example:{
      problem:'In acid, 30.00 mL of Fe²⁺ solution requires 15.00 mL of 0.0180 M KMnO₄. Iron becomes Fe³⁺ and permanganate becomes Mn²⁺. Balance the reaction and find the original Fe²⁺ concentration.',
      steps:[
        {title:'Balance the reduction',hint:'Add four waters on the right and eight H⁺ on the left. Five electrons reduce the charge on the left from +7 to +2.',math:'MnO₄⁻ + 8 H⁺ + 5 e⁻ → Mn²⁺ + 4 H₂O'},
        {title:'Balance the oxidation',math:'Fe²⁺ → Fe³⁺ + e⁻',note:'Each iron ion loses one electron. Multiply the entire oxidation half by five.'},
        {title:'Add and cancel electrons',math:'MnO₄⁻ + 8 H⁺ + 5 Fe²⁺ → Mn²⁺ + 4 H₂O + 5 Fe³⁺',note:'Both sides have one Mn, four O, eight H, five Fe and net charge +17. This iron ratio applies only to this example.'},
        {title:'Find moles of permanganate',lines:[
          ['15.00 mL','1 L','1000 mL','0.01500 L','mL'],
          ['0.01500 L','0.0180 mol MnO₄⁻','1 L','0.000270 mol MnO₄⁻','L']
        ]},
        {title:'Apply the iron ratio',lines:[['0.000270 mol MnO₄⁻','5 mol Fe²⁺','1 mol MnO₄⁻','0.00135 mol Fe²⁺','mol MnO₄⁻']]},
        {title:'Divide by the original sample volume',hint:'30.00 mL is 0.03000 L.',math:'0.00135 mol Fe²⁺ ÷ 0.03000 L = 0.0450 mol/L',note:'The titrant concentration limits this result to three significant figures.'}
      ],answer:'The original iron(II) concentration is 0.0450 M.'
    }
  };
}

// Two pictures of one problem can separate the tasks from the measurements.
// Keep the new transcript verbatim. Use prior data only for matching tasks
// that name the same analyte and introduce no new measurements.
export function continuedAnalysis(text,lesson){
  if(!lesson?.plan?.statedGoal||!lesson.source||!/\bnet ionic\b/i.test(text)||
    !/\b(?:molarity|concentration) of (?:the )?(?:H[₂2]O[₂2]|hydrogen peroxide)/i.test(text)||
    /\d\s*(?:[mµμ]?L|[mµμ]?M|mol|g)\b|\b(?:dichromate|iodide|basic|alkaline)\b/i.test(text))return null;
  const contextSource=lesson.source+'\n\n'+text;
  const plan=analysisGuide(contextSource);
  return plan?{...plan,contextSource}:null;
}

// Select the chemistry and its units, never a particular set of measurements.
export function analysisGuide(text){
  if(typeof text!=='string'||text.length>2000)return null;
  const q=text.replace(/[₀-₉]/g,d=>'₀₁₂₃₄₅₆₇₈₉'.indexOf(d)).replace(/\s+/g,' ');
  if(/\bempirical\b/i.test(q)&&/\bmolecular formula/i.test(q)&&/combust/i.test(q)&&
    /\bCO2\b|carbon dioxide/i.test(q)&&/\bH2O\b|water/i.test(q)&&
    /only carbon,? hydrogen (?:and )?oxygen|only carbon, hydrogen, and oxygen|C_?xH_?yO_?z|only C,? H,? and O/i.test(q)&&
    (q.match(/\d\s*g\b(?!\s*\/)/g)||[]).length>=3&&/\d\s*g\s*\/\s*mol\b/i.test(q))return combustionAnalysis();
  if((q.match(/\d\s*mL\b/g)||[]).length!==2)return null;
  const strengths=(q.match(/\d\s*M\b/g)||[]).length;
  if(strengths===2&&/net ionic/i.test(q)&&/\bPb\(NO3\)2\b|lead\s*\(II\) nitrate/i.test(q)&&
    /\bKI\b|potassium iodide/i.test(q)&&/theoretical yield|mass of (?:the )?precipitate/i.test(q))return precipitation();
  if(strengths===1&&/\bH2O2\b|hydrogen peroxide/i.test(q)&&/\bKMnO4\b|potassium permanganate/i.test(q)&&
    /\bacid(ic)?\b/i.test(q)&&!/\b(?:alkaline|basic|neutral medium|MnO2)\b/i.test(q)&&
    /(?:molarity|concentration) of (?:the )?(?:H2O2|hydrogen peroxide)/i.test(q)&&
    !/\d\s*M\s+(?:H2O2|hydrogen peroxide)|(?:molarity|concentration) of (?:the )?(?:KMnO4|potassium permanganate)/i.test(q)){
    if(/net ionic/i.test(q))return redoxTitration();
    // A crop can end at the endpoint. Only use a goal stated in the
    // stem itself, with a known titrant and no competing question.
    if(/\bconcentration of (?:the )?(?:hydrogen peroxide|H2O2).{0,85}is determined by titrat/i.test(q)&&
      /\d\s*M\s+(?:KMnO4|potassium permanganate)/i.test(q)&&!/\?|\b(?:calculate|find|write|predict|explain)\b/i.test(q)){
      return {...redoxTitration(),statedGoal:'Determine the concentration of hydrogen peroxide in the original solution.'};
    }
  }
  return null;
}
