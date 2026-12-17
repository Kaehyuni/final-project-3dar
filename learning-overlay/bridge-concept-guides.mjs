import {parseEquation} from './bridge-atoms.mjs';

// Concept checks need space for a reason as well as a number. Like the
// calculation worksheets, only the separate example contains a solution.
const entry=(title,hint,formula)=>({title,hint,text:true,formula});
const electrons='Electrons = atomic number − signed charge';
const orbitalRule='ℓ can be any integer from 0 through n − 1. The labels s, p, d and f correspond to ℓ of 0, 1, 2 and 3.';
const magneticRule='mℓ can be any integer from −ℓ through +ℓ, including zero.';
const spinRule='mₛ can only be +½ or −½.';

export function quantumHelp(text){
  if(typeof text!=='string')return null;
  const request=text.trim().replace(/\s+/g,' ');
  if(!/^(?:please )?(?:(?:can|could) you )?(?:(?:w+hat(?:[’']s| is| are)|define|explain|tell me about) )?(?:(?:a|the) )?(?:(?:four|4) )?quantumn? numbers?(?: please)?[.!?]*$/i.test(request))return null;
  return {
    prompt:'A quantum number describes one property of an electron’s state. In an atom, three numbers identify its orbital and a fourth describes its spin projection.',
    sections:[
      {title:'Read the four numbers in order',lines:[
        'Shell (n). Start at 1 and count up in whole numbers.',
        'Subshell (ℓ). '+orbitalRule,
        'Orbital orientation (mℓ). '+magneticRule,
        'Spin projection (mₛ). '+spinRule
      ]},
      {title:'An example',lines:[
        'In (2, 1, 0, +½), n = 2 and ℓ = 1 describe a 2p electron. Its mℓ can be −1, 0 or +1, so 0 works. The spin +½ is allowed too.'
      ]}
    ]
  };
}

function quantumSets(){
  return {
    statedGoal:'Decide which sets of quantum numbers are allowed.',
    prompt:'Copy each set in the order (n, ℓ, mℓ, mₛ). Check the commas, minus signs and halves against the original first. Stop at the first broken rule in each set.',
    steps:[
      entry('Check the shell and subshell','The shell n is a positive integer. '+orbitalRule,'0 ≤ ℓ ≤ n − 1'),
      entry('Check the magnetic quantum number',magneticRule,'−ℓ ≤ mℓ ≤ +ℓ'),
      entry('Check the spin and explain your choice',spinRule+' Record the rule that decides each set. Check whether the question asks for allowed or forbidden sets.','mₛ = ±½')
    ],
    example:{
      problem:'Can an electron have the set (3, 1, +2, −½)?',
      steps:[
        {title:'Check n and ℓ',hint:'For n = 3, the possible values of ℓ are 0, 1 and 2. The proposed 1 works.'},
        {title:'List the orbital choices',hint:'For ℓ = 1, the possible mℓ values are −1, 0 and +1. The proposed +2 falls outside that range.'},
        {title:'Check spin',hint:'−½ is allowed. Every rule must hold at the same time.'}
      ],
      answer:'This set fails the mℓ rule. Changing +2 to +1 gives an allowed set.'
    }
  };
}

function transitionIon(){
  return {
    statedGoal:'Test the electron configuration, magnetism and quantum numbers of the ion.',
    prompt:'Check the ion charge, orbital exponents and spin fractions against the original. Test each claim separately for a free ion.',
    steps:[
      entry('Count electrons','Use the periodic table to find the atomic number. A positive charge means electrons have been removed.',electrons),
      entry('Write the ground-state configuration','Start with the neutral atom. For a first-row transition metal cation, remove 4s electrons before 3d. Check the total and the orbital occupations separately.'),
      entry('Count unpaired electrons','Draw five 3d boxes. Place one electron in each available box with parallel spins before pairing. Unpaired electrons make the free ion paramagnetic.','Orbitals in a subshell = 2ℓ + 1'),
      entry('Check a proposed quantum set','In 3d, the 3 gives n and d gives ℓ = 2. '+magneticRule+' '+spinRule)
    ],
    example:{
      problem:'What is the ground-state configuration of a free Ti³⁺ ion? Is it paramagnetic?',
      steps:[
        {title:'Count electrons',math:'22 − 3 = 19 electrons'},
        {title:'Remove the outer electrons',hint:'Neutral Ti is [Ar] 3d² 4s². Remove both 4s electrons and then one 3d electron.'},
        {title:'Check the orbital and spin',hint:'One 3d box has a single electron. An allowed set for it is (3, 2, +1, +½).'}
      ],
      answer:'Ti³⁺ has configuration [Ar] 3d¹. Its one unpaired electron makes it paramagnetic.'
    }
  };
}

function neutralization(){
  return {
    statedGoal:'Sum the smallest whole-number coefficients and evaluate each statement.',
    prompt:'For complete neutralization, use the phosphate salt. A choice may combine two claims. Check both and flag any ambiguity if more than one choice fails.',
    steps:[
      {title:'Balance the molecular equation',hint:'Keep phosphate together. Balance barium and phosphate first, then water. Check each atom count before reducing the coefficients to the smallest whole numbers.',
        model:parseEquation('Ba(OH)₂ + H₃PO₄ → Ba₃(PO₄)₂ + H₂O')},
      entry('Sum the coefficients','For a A + b B → c C + d D, count each unwritten coefficient as one. Leave subscripts out of the sum.','Sum = a + b + c + d'),
      entry('Test each statement','Triprotic means an acid can donate three protons. Strong electrolytes dissociate completely in solution. Spectators remain unchanged as aqueous ions on both sides. Track which ions enter the precipitate.')
    ],
    example:{
      problem:'Balance the complete reaction of barium hydroxide and sulfuric acid. Find the coefficient sum and check whether barium is a spectator.',
      equation:'Ba(OH)₂ + H₂SO₄ → BaSO₄ + 2 H₂O',
      steps:[
        {title:'Balance atoms',hint:'Barium and sulfate already match. Two waters account for the four hydrogen atoms.'},
        {title:'Count both sides',math:'1 + 1 + 1 + 2 = 5'},
        {title:'Track barium',hint:'The aqueous barium ion becomes part of solid BaSO₄, so it changes form.'}
      ],
      answer:'The coefficients sum to 5. Barium participates in the precipitation.'
    }
  };
}

function molecularShape(){
  return {
    statedGoal:'Use the Lewis structure to determine geometry, hybridization and polarity.',
    prompt:'Start with the Lewis structure. Keep the electron groups and the positions of the atoms in separate columns.',
    steps:[
      entry('Count electron groups','Add the valence electrons. Draw single bonds to fluorine, complete each fluorine octet and put the remaining pairs on the central atom.','Groups = bonded atoms + central lone pairs'),
      entry('Compare the two geometries','Use all groups for the electron geometry. For five groups, a lone pair prefers an equatorial site to minimize 90° interactions. Name the molecular shape from the positions of the atoms alone.'),
      entry('Check the course label and polarity','In traditional classroom notation, four, five and six groups correspond to sp³, sp³d and sp³d². Draw the bond dipoles toward fluorine. Does their vector sum vanish?','Molecular dipole = vector sum of bond dipoles')
    ],
    example:{
      problem:'Use the Lewis structure of BF₃ to predict its shape, hybridization and polarity.',
      steps:[
        {title:'Count valence electrons',math:'3 + 3 × 7 = 24 electrons'},
        {title:'Place the electrons',hint:'Three B–F bonds use six electrons. Fluorine lone pairs use the remaining 18. Boron has three groups and no lone pair.'},
        {title:'Check the symmetry',hint:'The three equal bond dipoles lie 120° apart in a plane and cancel.'}
      ],
      answer:'BF₃ has trigonal planar electron and molecular geometries, sp² hybridization at boron and no net dipole.'
    }
  };
}

function ionizationSeries(){
  return {
    statedGoal:'Identify the main-group element and rank the isoelectronic ions by radius.',
    prompt:'First compare the ionization energies in order. Then double-check the charge on each ion before comparing sizes.',
    steps:[
      entry('Locate the jump','Removing a core electron takes much more energy. Count how many electrons were removed just before that jump.','Jump ratio = next energy ÷ previous energy'),
      entry('Identify the element','Use the period to pick a row of the periodic table. Match the valence count to a main-group element in that row.'),
      entry('Check that the ions are isoelectronic','For each ion, subtract its signed charge from its atomic number. Check that the electron totals match.',electrons),
      entry('Order the radii','With equal electron counts, more protons pull the cloud inward more strongly. For increasing radius, place the smallest ion first.')
    ],
    example:{
      problem:'A Period 4 main-group element has a large jump between its first and second ionization energies. Identify it and order its +1 ion, Ca²⁺ and Cl⁻ by increasing radius.',
      steps:[
        {title:'Find the group',hint:'The jump after one removal indicates one valence electron. Period 4, group 1 gives potassium.'},
        {title:'Verify the electron counts',math:'19 − 1 = 20 − 2 = 17 + 1 = 18'},
        {title:'Compare the nuclei',hint:'Calcium has 20 protons, potassium 19 and chlorine 17. The strongest pull gives the smallest ion.'}
      ],
      answer:'Potassium (K). The order is Ca²⁺ < K⁺ < Cl⁻.'
    }
  };
}

function bondOverlap(){
  return {
    statedGoal:'Count sigma and pi bonds and identify the orbital overlap in the indicated single bond.',
    prompt:'Draw every hydrogen. Verify each bond against the original, especially double (=) and triple (≡) bonds. In a nitrile group the carbon and nitrogen share a triple bond.',
    steps:[
      entry('Count sigma bonds','Mark each connected pair of atoms once, including every C–H bond. A double or triple bond still contains only one sigma bond.','σ count = singles + doubles + triples'),
      entry('Count pi bonds','Each double bond adds one pi bond and each triple bond adds two.','π count = doubles + 2 × triples'),
      entry('Identify the overlap','Count electron groups on each carbon of the specified single bond. Multiple bonds count as one group each. Two, three and four groups correspond to sp, sp² and sp³. Write the two orbital labels.')
    ],
    example:{
      problem:'Count σ and π bonds in propene, CH₂=CH–CH₃. Which orbitals form its C–C single bond?',
      steps:[
        {title:'Count connected pairs',hint:'Six C–H pairs and two C–C pairs each supply one sigma bond.',math:'6 + 2 = 8 σ bonds'},
        {title:'Count extra bonds',hint:'The one double bond contributes one pi bond.'},
        {title:'Count groups',hint:'The middle carbon has three groups. The methyl carbon has four.'}
      ],
      answer:'Propene has 8 σ bonds and 1 π bond. Its C–C single bond uses sp²–sp³ overlap.'
    }
  };
}

export function conceptGuide(text){
  if(typeof text!=='string')return null;
  // Only the stem selects a skill. Distractors and damaged option symbols
  // must never be treated as verified premises or an answer key.
  const stem=text.split(/\s+\(?A(?:\)|\.\s)/,1)[0].normalize('NFKC').replace(/\s+/g,' ');
  if(/\b(?:barium hydroxide|Ba\(OH\)2)\b/i.test(stem)&&/\b(?:phosphoric acid|H3PO4)\b/i.test(stem)
    &&/\bsum\b/i.test(stem)&&/\bcoefficients?\b/i.test(stem)&&/\b(?:neutralization|precipitate)\b/i.test(stem)
    &&!/\b(?:partial|hydrogen phosphate|dihydrogen phosphate)\b/i.test(stem))return neutralization();
  if(/\b(?:iron|Fe)\b|\bFe[23]/i.test(stem)&&/\belectron configuration\b/i.test(stem)
    &&/\b(?:magnetic properties|unpaired|paramagnetic)\b/i.test(stem)&&/\b(?:ion|cation)\b|\bFe[23]\+/i.test(stem)
    &&!/\b(?:complex|ligand|spin state|low.spin)\b/i.test(stem))return transitionIon();
  if(/\b(?:sul(?:f|ph)ur tetrafluoride|SF4)\b/i.test(stem)&&/\bgeometry\b/i.test(stem)&&/\b(?:hybridi[sz]ation|polarity)\b/i.test(stem))return molecularShape();
  if(/\bioni[sz]ation energies\b/i.test(stem)&&/\bisoelectronic\b/i.test(stem)&&/\b(?:radius|radii)\b/i.test(stem)&&/\b(?:main[- ]group|period [23])\b/i.test(stem))return ionizationSeries();
  if(/\b(?:acrylonitrile|nitrile)\b/i.test(stem)&&/(?:\bsigma\b|σ)/i.test(stem)&&/(?:\bpi\b|π)/i.test(stem))return bondOverlap();
  if(/\bquantumn? numbers?\b/i.test(stem)&&/\b(?:sets?|combinations?)\b/i.test(stem)&&/\b(?:allowed|valid|invalid|possible|impossible|forbidden|permitted)\b/i.test(stem))return quantumSets();
  return null;
}
