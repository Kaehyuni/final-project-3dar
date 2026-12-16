import {unitEquality} from './bridge-quantities.mjs';

// Build the relation from the same worksheet fields as the blanks. Never
// parse a student's measurements or take a formula from a solved example.
const notation=new Map([
  ['Compound|Decomposition','ΔH = n × molar enthalpy of decomposition'],
  ['Reaction enthalpy|Product formed','Molar enthalpy = ΔH ÷ moles formed'],
  ['Planck’s constant|Speed of light','hc = h × c'],
  ['First reading|Second reading|Third reading','Sum = m₁ + m₂ + m₃'],
  ['Sum|Number of readings','Mean = sum ÷ number of readings'],
  ['Larger mass|Smaller mass','Absolute error = |measured − reference|'],
  ['Dye mass|Solution volume','Mass concentration = m ÷ V'],
  ['Total|Lighter isotope','Heavy isotope % = 100 − light isotope %'],
  ['Temperature|Gas constant','RT = R × T'],
  ['Amount|Gas constant','nR = n × R'],
  ['Amount|Gas constant|Temperature','nRT = n × R × T'],
  ['Mass|Specific heat|Temperature change','q = mcΔT'],
  ['Mass|Specific heat','C = mc'],
  ['Heat|Heat capacity','ΔT = q ÷ C'],
  ['Temperature|Offset','T(K) = T(°C) + 273.15'],
  ['Celsius temperature|Scale offset','T(K) = T(°C) + 273.15'],
  ['Isotope mass|Fraction','Contribution = mass × fraction'],
  ['Heavier isotope|Mean','Gap = heavy mass − mean mass'],
  ['Heavier isotope|Lighter isotope','Range = heavy mass − light mass'],
  ['Gap to mean|Full range|Percent scale','Light isotope % = gap ÷ range × 100'],
  ['Starting amount|Amount used','n left = n initial − n used'],
  ['Initial excess reactant|Consumed','n left = n initial − n used'],
  ['Product recovered|Product predicted','Yield fraction = actual ÷ predicted'],
  ['Reported yield|Full yield','Yield fraction = % yield ÷ 100'],
  ['Isolated mass|Yield fraction','Theoretical mass = actual mass ÷ yield fraction'],
  ['Theoretical mass|Yield fraction','Actual mass = theoretical mass × yield fraction'],
  ['Mass|Density','V = m ÷ ρ'],
  ['Object mass|Displaced volume','ρ = m ÷ ΔV'],
  ['Final reading|Initial reading','ΔV = V₂ − V₁'],
  ['Filled container|Empty container','m = m(filled) − m(empty)'],
  ['Absolute error|Reference mass|Percent scale','% error = absolute error ÷ reference mass × 100'],
  ['Length|Width|Height','V = length × width × height'],
  ['Length|Width','A = length × width'],
  ['Initial concentration|Initial volume|Final volume','M₂ = M₁V₁ ÷ V₂'],
  ['Stock concentration|Transferred|Final volume','M₂ = M₁V₁ ÷ V₂'],
  ['Final volume|Desired concentration|Stock concentration','V₁ = M₂V₂ ÷ M₁'],
  ['Pressure|Volume','PV = P × V'],
  ['Pressure|Gas volume','PV = P × V'],
  ['Gas constant|Temperature','RT = R × T'],
  ['PV|RT','n = PV ÷ (RT)'],
  ['Initial pressure|Initial volume|Final volume','P₂ = P₁V₁ ÷ V₂'],
  ['Initial volume|Initial pressure|Final pressure','V₂ = V₁P₁ ÷ P₂'],
  ['Initial pressure|Final temperature|Initial temperature','P₂ = P₁T₂ ÷ T₁'],
  ['Initial volume|Final temperature|Initial temperature','V₂ = V₁T₂ ÷ T₁'],
  ['Intermediate volume|Final temperature|Initial temperature','V₂ = V(intermediate) × T₂ ÷ T₁'],
  ['Total pressure|Mole fraction','Pᵢ = P(total) × xᵢ'],
  ['Total pressure|Water vapor','P(dry) = P(total) − P(water)'],
  ['Gauge reading|Atmospheric pressure','P(abs) = P(gauge) + P(atm)'],
  ['External pressure|Volume change','|w| = P(external) × |ΔV|'],
  ['Reference molar mass|Time ratio|Time ratio','M₂ = M₁ × (t₂ ÷ t₁)²'],
  ['Speed of light|Wavelength','ν = c ÷ λ'],
  ['Frequency|Planck constant','E = hν'],
  ['Product hc|Wavelength','E = hc ÷ λ'],
  ['Photon energy|Work function','KE(max) = E(photon) − work function'],
  ['Atomic number|Signed charge','Electrons = atomic number − signed charge'],
  ['Bonding|Antibonding','Net electrons = bonding − antibonding'],
  ['Net occupancy|One pair','Bond order = net bonding electrons ÷ 2'],
  ['Mass|Temperature','Contribution = m × T'],
  ['Weighted sum|Total water','T(final) = Σ(mT) ÷ Σm'],
  ['Amount|Signed molar enthalpy','ΔH = n × molar enthalpy'],
  ['Requested amount|Molar enthalpy','ΔH = n × molar enthalpy'],
  ['Breaking|Forming','ΔH ≈ energy to break − energy released'],
  ['A → B|B → C|C → D','ΔH(total) = ΔH₁ + ΔH₂ + ΔH₃']
]);

function arithmetic(row,label){
  const keys=row.operands.map(x=>x.label);
  const names=keys.join('|');
  const operations=row.operators.join('');
  if(label.includes('='))return label.replace('÷ RT','÷ (RT)').replace('÷ nR','÷ (nR)');
  if(label==='Intermediate volume')return 'V(intermediate) = V₁P₁ ÷ P₂';
  if(notation.has(names))return notation.get(names);
  if(names==='Initial value|Final temperature|Initial temperature'){
    return label==='Final pressure'?'P₂ = P₁T₂ ÷ T₁':'V₂ = V₁T₂ ÷ T₁';
  }
  if(names==='Final|Initial')return row.end==='mL'?'ΔV = V₂ − V₁':'ΔT = T₂ − T₁';
  if(names==='Temperature|Scale offset')return row.end==='K'?'T(K) = T(°C) + 273.15':'T(°C) = T(K) − 273.15';
  if(label==='Density'||names==='Liquid mass|Liquid volume')return 'ρ = m ÷ V';
  if(row.end==='ppm')return 'ppm = mass (mg) ÷ sample mass (kg)';
  if((row.end==='mol/L'&&operations==='÷')||names==='Solute amount|Solution volume')return 'M = n ÷ V';
  if(row.end==='%'&&operations.includes('÷')){
    if(/yield/i.test(label))return '% yield = actual ÷ theoretical × 100';
    if(/mass percent/i.test(label))return 'Mass % = solute mass ÷ solution mass × 100';
  }
  if(names.startsWith('Mass fraction|Compound|'))return 'Subscript = mass fraction × compound molar mass ÷ atomic mass';
  if(keys[1]==='Smallest amount')return 'Ratio = moles ÷ smallest mole amount';
  if(names==='Solvent|Solute'||names==='Solute|Water')return 'm(solution) = m(solute) + m(solvent)';
  if(label==='PV'||label==='nRT')return 'PV = nRT';
  // Preserve left-to-right order, including mixed multiply/divide rows.
  // Terms here are authored input labels, never example values.
  const lhs=label||(/^(?:unitless|%)$/.test(row.end)?'Ratio':'Result');
  const terms=keys.map((key,i)=>(i?row.operators[i-1]+' ':'')+(key==='Percent scale'?'100':key));
  return lhs+' = '+terms.join(' ');
}

const unitRules=new Map([
  ['mL>L','V(L) = V(mL) ÷ 1000'],['L>mL','V(mL) = V(L) × 1000'],
  ['mM>M','C(M) = C(mM) ÷ 1000'],['M>mM','C(mM) = C(M) × 1000'],
  ['mL>cm³','1 mL = 1 cm³'],['cm³>mL','1 cm³ = 1 mL'],
  ['J>kJ','q(kJ) = q(J) ÷ 1000'],['kJ>J','q(J) = q(kJ) × 1000'],
  ['μg>mg','m(mg) = m(μg) ÷ 1000'],['nm>m','λ(m) = λ(nm) × 10⁻⁹'],
  ['torr>atm','P(atm) = P(torr) ÷ 760'],['L·atm>J','1 L·atm = 101.325 J'],
  ['°F>°C','ΔT(°C) = ΔT(°F) × 5 ÷ 9'],
  ['kJ>mol','n = q ÷ ΔH(vap)'],['mol>kJ','q = n × ΔH(vap)'],
  ['%>u','Contribution = abundance (%) × isotope mass ÷ 100'],
  ['g>%','% yield = actual ÷ theoretical × 100'],
  ['g theoretical>g actual','Actual mass = theoretical mass × % yield ÷ 100'],
  ['g>kcal','Energy = mass × energy per gram'],
  ['mmol/L>mOsm/L','Osmolarity = concentration × particle factor'],
  ['g KCl>g K','m(K) = m(KCl) × molar mass(K) ÷ molar mass(KCl)'],
  ['kg sample>mg chloride','m(mg) = ppm × sample mass (kg)'],
  ['L N₂>L H₂','V(wanted) = V(given) × coefficient ratio']
]);

function factor(row,step){
  const {start,end}=row;
  const rule=unitRules.get((start+'>'+end).replaceAll('µ','μ'));
  if(rule)return rule;
  if(end==='mol/L'&&row.bottom==='L')return 'M = n ÷ V';
  if(/^g(?: |$)/.test(start)&&/^mol(?: |$)/.test(end))return 'n = mass ÷ molar mass';
  if(/^mol(?: |$)/.test(start)&&/^g(?: |$)/.test(end))return 'Mass = n × molar mass';
  if(start==='L'&&/^mol(?: |$)/.test(end)){
    return step.title==='Find the amount of gas'?'n = V ÷ molar volume':'n = M × V(L)';
  }
  if(start==='mol'&&end==='L')return /scale volume by amount/i.test(step.title)?'V₂ = n₂ × V₁ ÷ n₁':'V(L) = n ÷ M';
  if(/^m?mol /.test(start)&&/^m?mol /.test(end))return 'n(wanted) = n(given) × coefficient ratio';
  if(start==='mol'&&/molecules|atoms|particles|formula units/.test(end))return 'N = n × Nₐ';
  if(end==='mol'&&/molecules|atoms|particles|formula units/.test(start))return 'n = N ÷ Nₐ';
  if(/atoms$/.test(end))return 'Atoms = '+start+' × atoms per '+(start==='molecules'?'molecule':'formula unit');
  const equality=unitEquality(start,end);
  if(equality)return equality;
  return 'Value ('+end+') = value ('+start+') × conversion factor';
}

const relationships=new Map([
  ['B → C','ΔH(B → C) = −ΔH(C → B)'],
  ['Corrected pH','pH = −log₁₀[H₃O⁺]'],
  ['Oxygen atoms per formula unit','O count = O per group × group count'],
  ['Oxygen atoms per molecule','O count = oxygen subscript'],
  ['Signed work','w = −P(external) × ΔV'],
  ['Signed enthalpy change','ΔH = q at constant pressure'],
  ['Molar enthalpy of decomposition','ΔH(decomposition) = −ΔH(formation)'],
  ['Rate ratio','Rate A ÷ rate B = √(M(B) ÷ M(A))'],
  ['Molecular geometry','Electron groups = bonding regions + lone pairs'],
  ['Limiting reactant','Possible product = moles × coefficient ratio'],
  ['Net ionic equation','Net ionic equation = ionic equation − spectator ions']
]);

export function formulaFor(step,row=step){
  if(step.model)return ''; // The editable reaction itself is the formula.
  if(row.formula)return row.formula;
  if(step.formula)return step.formula;
  const label=(row.label||'').replace(/^Example [AB](?: · |$)/,'');
  if(row.operands?.length)return arithmetic(row,label);
  if(row.start)return factor(row,step);
  if(relationships.has(label))return relationships.get(label);
  if(/^(?:Theoretical yield|Maximum yield|Precipitate)$/.test(label)||/compare possible yields/i.test(step.title))return 'Yield = smaller possible product amount';
  if(/subscript$/.test(label))return 'Subscript = mole ratio × common multiplier';
  if(step.title.startsWith('Find the contribution from '))return 'Contribution = atom count × atomic mass';
  if(step.title==='Find the molar mass')return 'Molar mass = sum of element contributions';
  if(step.title.endsWith(' remaining'))return 'n left = n initial − n used';
  return ''; // Explanation-only prompts have no numerical relationship.
}
