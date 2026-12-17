// Prefer specific phrases over their component words. These definitions are
// fixed text, independent of the learner's measurements or proposed answer.
const entries=[
  ['Millimolar','Concentration in millimoles of solute per liter of solution. Each millimole is a thousandth of a mole.','millimolar|mmol *(?:/|per) *(?:l|liters?|litres?)'],
  ['Molarity','Moles of dissolved solute per liter of the entire solution.','molarit(?:y|ies)|molar concentration|mol(?:es?)? *(?:/|per) *(?:l|liters?|litres?)'],
  ['Complete neutralization','For an acid with several acidic protons, enough base reacts to remove all of them.','complete neutralization|completely neutrali[sz](?:e|es|ed)|neutrali[sz]ed completely'],
  ['Balanced molecular equation','Shows substances as whole formulas, with the same count of each element on both sides.'],
  ['Phenolphthalein','An indicator that changes from colorless to pink as the solution enters its basic transition range.','phenolphthalein(?: indicator)?'],
  ['Titration','A measured amount of a solution of known concentration reacts with a sample to determine an unknown amount.','titrat(?:ion|ions|e|ed|es|ing)'],
  ['Equivalence point','The added reagent and the substance measured have reacted in the proportions specified by the equation.','equivalence points?|(?:at|reach(?:es|ed)?) equivalence'],
  ['Endpoint','The observed signal, such as an indicator changing color, that marks when to stop a titration.','end ?points?',/\b(?:titrat\w+|neutraliz\w+|acid|indicator|phenolphthalein|equivalence|pH|NaOH)\b/i],
  ['Neutralization','A reaction in which an acid and a base counteract one another. The final solution need not have a neutral pH.','neutrali[sz](?:ation|e|es|ed|ing)'],
  ['Standardized solution','A solution whose concentration has been determined accurately using a reference standard.','standardi[sz]ed(?: solution)?',/\b(?:solution|titrant|titration|acid|base|NaOH|HCl)\b/i],
  ['Titrant','The solution delivered in measured amounts during a titration.'],
  ['Aliquot','A measured portion taken from a larger, well-mixed sample.','aliquots?'],
  ['Pipette','A laboratory instrument used to measure and transfer liquid.','pipett?(?:e|es|ed|ing)'],
  ['Hydronium','The positively charged ion formed when a water molecule accepts a proton.','hydronium(?: ions?)?|h3o\\+'],
  ['pH','A logarithmic measure of acidity. Greater hydrogen ion activity means a lower pH.'],
  ['Molar enthalpy of dissolution','The enthalpy change per mole of solute dissolved under the stated conditions.','molar (?:enthalpy|heat) of (?:dissolution|solution|dissolving)'],
  ['Enthalpy of dissolution','The enthalpy change when a solute dissolves in a solvent.','(?:enthalpy|heat) of (?:dissolution|solution|dissolving)'],
  ['Enthalpy of vaporization','The enthalpy needed to change liquid into vapor at the same temperature.','(?:molar )?(?:enthalpy|heat) of vapori[sz]ation'],
  ['Specific heat capacity','Heat needed to raise the temperature of a unit mass of a substance by one degree, without a phase change.','specific heat(?: capacity)?|j per gram per ° ?c'],
  ['Heat capacity','Heat needed to raise the temperature of the entire object or sample by one degree.'],
  ['Calorimeter','An instrument that measures heat transfer by tracking a temperature change.','calorimeters?'],
  ['Calorimetry','Measurement of heat exchanged during a physical or chemical change.'],
  ['Temperature change','The final temperature minus the initial temperature. The sign distinguishes warming from cooling.','temperature (?:change|increase|decrease|difference)|change in temperature|Δ *T'],
  ['Enthalpy change','The difference between final and initial enthalpy. At constant pressure it equals heat transferred when only expansion work occurs.','enthalpy change|change in enthalpy|Δ *H'],
  ['Molar enthalpy','An enthalpy value expressed per mole of the specified substance.'],
  ['Dissolution','The process in which solute particles disperse throughout a solvent to form a solution.','dissolution|dissolv(?:e|es|ed|ing)'],
  ['Exothermic','Describes a process that transfers heat from the system to its surroundings.'],
  ['Endothermic','Describes a process that transfers heat from the surroundings to the system.'],
  ['Thermal equilibrium','Objects in contact have the same temperature and no net heat passes between them.'],
  ['Phase change','A transition between physical states without changing chemical identity.','phase changes?'],
  ['Hess’s law','The enthalpy change depends on the initial and final states, regardless of the path between them.',"hess'?(?:s)? law"],
  ['Limiting reactant','The reactant that runs out first and sets the maximum amount of product.','limiting (?:reactant|reagent)s?|reactant limits'],
  ['Excess reactant','A reactant supplied in a larger amount than can react with the limiting reactant.','excess (?:reactant|reagent)s?'],
  ['Fractional yield','The amount of product obtained divided by the theoretical amount, using the same units for both.'],
  ['Percent yield','The amount of product obtained compared with the theoretical amount, expressed as a percentage.','percent(?:age)? yield|% yield'],
  ['Theoretical yield','The largest amount of product the available reactants could produce according to the balanced equation.'],
  ['Actual yield','The amount of product obtained and measured after a reaction.'],
  ['Mole ratio','The relative amounts in moles of two substances, given by their coefficients in a balanced equation.','mole ratios?'],
  ['Stoichiometry','The quantitative relationships among reactants and products in a balanced chemical equation.','stoichiometr(?:y|ic)'],
  ['Balanced equation','A reaction written so each element and the total charge are conserved.','balanced (?:chemical )?equations?'],
  ['Net ionic equation','Shows the species that change during a reaction, leaving out unchanged spectator ions.','net ionic equations?'],
  ['Precipitate','An insoluble solid that forms from substances in a solution.','precipitate(?:s|d)?'],
  ['Molar mass','The mass of a mole of a substance, commonly expressed in grams per mole.','molar masses|molar mass|(?:g|grams?) *(?:/|per) *mol(?:e)?'],
  ['Mass percent','The mass of a component as a percentage of the total mass of the sample.','mass percent(?:age)?|(?:%|percent(?:age)?) by mass'],
  ['Parts per million','Parts of a component in a million parts of the whole, measured on the same basis.','parts per million|ppm'],
  ['Mass concentration','The mass of a component per unit volume of the mixture.'],
  ['Osmolarity','The total concentration of dissolved particles in a solution, measured in osmoles per liter.'],
  ['Dissociation','The separation of a substance into smaller chemical species, such as ions in water.','dissociat(?:ion|es?|ed|ing)'],
  ['Stock solution','A solution of known concentration used to make other solutions.','stock(?: [a-z0-9]+)? solutions?'],
  ['Dilution','Reducing concentration by adding solvent while keeping the amount of solute unchanged.','dilut(?:ion|ions|e|ed|es|ing)'],
  ['Solute','A substance dissolved in a solvent.','solutes?'],
  ['Solvent','The liquid or other medium in which a solute dissolves.','solvents?'],
  ['Density','Mass per unit volume of a substance.','densit(?:y|ies)'],
  ['Water displacement','The increase in water volume reading caused by submerging an object.','water displacement|displaced water|water displaced|displaced volume|volume displaced'],
  ['Graduated cylinder','A marked laboratory vessel used to measure liquid volume.','graduated cylinders?'],
  ['Tare mass','The mass of an empty container, excluded when measuring its contents.'],
  ['Accuracy','How close a measurement is to a reference value.','accuracy|accurate',/\b(?:measure\w*|readings?|balance|scale|weigh\w*|check mass|reference|precis\w*)\b/i],
  ['Precision','How closely repeated measurements agree with one another.','precision|precise',/\b(?:measure\w*|readings?|balance|scale|weigh\w*|check mass|reference|accura\w*)\b/i],
  ['Check mass','An object with a known mass used to check the readings of a balance.','check mass(?:es)?'],
  ['Denominator','The quantity below the fraction bar. In a percentage, it represents the whole used for comparison.','denominators?',/\b(?:percent\w*|fraction\w*|ratio)\b|%/i],
  ['Percent error','The absolute difference from a reference value as a percentage of the magnitude of that value.','percent(?:age)? error|% error'],
  ['Significant figures','Digits that express the precision of a measured value, including its last estimated digit.','significant (?:figures|digits)|sig figs'],
  ['Empirical formula','The simplest whole-number ratio of atoms of each element in a compound.','empirical formula(?:s|e)?'],
  ['Molecular formula','The actual number of atoms of each element in a molecule.','molecular formula(?:s|e)?'],
  ['Formula unit','A counting unit for a compound, such as the simplest neutral ratio of ions in an ionic solid.','formula units?'],
  ['Anhydrous','Describes a substance that contains no water of hydration.'],
  ['Hydrate','A compound with water molecules incorporated into its crystal structure.','hydrates?'],
  ['Isotopic abundance','The fraction of atoms of an element that belong to a particular isotope.','isotop(?:e|ic) abundance'],
  ['Average atomic mass','The mean mass of an element’s atoms, weighted by the abundance of each isotope.','(?:weighted (?:mean|average)|average|mean) atomic mass'],
  ['Isotope','Atoms of the same element with different numbers of neutrons are isotopes.','isotopes?'],
  ['Atomic number','The number of protons in the nucleus, which identifies the element.'],
  ['Mass number','The total number of protons and neutrons in a nucleus.'],
  ['Avogadro constant','The number of specified particles in a mole of a substance.',"avogadro(?:'s)? (?:number|constant)"],
  ['Molecular geometry','The three-dimensional arrangement of atoms in a molecule.','molecular (?:geometry|shape)'],
  ['Lone pair','A pair of valence electrons on an atom that is not shared in a bond.','lone pairs?'],
  ['Bond order','A measure of the net bonding between two atoms, accounting for bonding and antibonding electrons.'],
  ['Work function','The minimum energy needed to remove an electron from the surface of a material.'],
  ['Photoelectric effect','The release of electrons from a material when it absorbs light of sufficient frequency.'],
  ['Photon','A discrete packet of electromagnetic energy, with energy proportional to its frequency.','photons?'],
  ['Quantum number','One of four labels for the shell, subshell, orbital orientation and spin projection of an electron.','quantum numbers?'],
  ['Electron configuration','The distribution of electrons among the orbitals of an atom or ion.'],
  ['Ionization energy','The energy needed to remove one electron from a gaseous atom or ion.','ionization energ(?:y|ies)'],
  ['Isoelectronic','Describes atoms or ions with the same number of electrons.'],
  ['Lewis structure','A drawing of the bonds and lone pairs formed by valence electrons.','lewis structures?'],
  ['Sigma bond','A bond formed by head-on orbital overlap along the line between nuclei.','sigma(?: bonds?)?'],
  ['Pi bond','A bond formed by sideways overlap, with a nodal plane through the two nuclei.','pi(?: bonds?)?'],
  ['Effusion','The escape of gas through a tiny opening into a region of lower pressure.','effus(?:ion|es?|ing)'],
  ['Wavelength','The distance between corresponding points on successive waves, such as neighboring crests.','wavelengths?'],
  ['Mole fraction','The moles of one component divided by the total moles of all components.','mole fractions?'],
  ['Partial pressure','The pressure a gas in an ideal mixture would exert alone at the same temperature and volume.','partial pressures?'],
  ['Vapor pressure','The pressure of a vapor in equilibrium with its liquid or solid at a given temperature.','vapou?r pressure'],
  ['Molar volume','The volume occupied by a mole of a substance at a specified temperature and pressure.','molar (?:gas )?volume'],
  ['Ideal gas law','The relationship among pressure, volume, amount of gas and absolute temperature for an ideal gas.'],
  ['Combined gas law','Relates pressure, volume and absolute temperature for the same amount of ideal gas in two states.'],
  ['Boyle’s law','At fixed temperature and amount of gas, pressure and volume vary inversely.',"boyle'?s law"],
  ['Charles’s law','At fixed pressure and amount of gas, volume is proportional to absolute temperature.',"charles'?(?:s)? law"],
  ['Effusion','The escape of gas particles through a tiny opening into a region of lower pressure.','effus(?:ion|es?|ed|ing)'],
  ['Decomposition','One compound breaks apart to form two or more products.','decompos(?:ition|e|es|ed|ing)'],
  ['mmHg','Millimeters of mercury measure pressure. Use 760 mmHg per atmosphere.','mmHg'],
  ['Ideal gas','A model gas whose particles occupy negligible volume and exert no forces on each other between collisions.','ideal gas(?:es)?'],
  ['Constant pressure','The force per unit area stays the same throughout the change.','constant pressure|pressure (?:stays|remains|is) constant|constant P and n|pressure and gas amount stay constant'],
  ['Constant temperature','The sample stays at the same temperature as its other properties change.'],
  ['Gas pressure','Force per unit area caused by gas particles colliding with a surface.','gas pressure|pressure of (?:the )?gas'],
  ['Water vapor','Water in its gaseous state. In a gas sample collected over water, it contributes to the total pressure.','water vapou?r'],
  ['Atmosphere','A unit of pressure based on standard atmospheric pressure at sea level.','(?<=\\d )atm'],
  ['Kelvin','The unit of absolute temperature, measured from absolute zero.','kelvins?'],
  ['Gas volume','The space a gas occupies. Compare volumes at the stated temperatures and pressures.','(?:gas )?volumes?',/\b(?:same P and T|balloon|gas laws?)\b/i],
  ['Kilocalorie','A unit of energy equal to the large Calorie used on food labels.','kcal|kilocalories?'],
  ['Kilojoule','A unit of energy equal to a thousand joules. It can measure the energy transferred as heat.','kj|kilojoules?'],
  ['Milliliter','A unit of volume equal to a thousandth of a liter.','millilit(?:er|re)s?'],
  ['Square unit','A measure of area. The length unit applies to both dimensions.','(?:mm|cm|m)2|square (?:milli|centi)?met(?:er|re)s?'],
  ['Cubic unit','A measure of volume. The length unit applies to all three dimensions.','(?:mm|cm|m)3|cubic (?:milli|centi)?met(?:er|re)s?'],
  ['Mole','A unit for amount of substance. It counts a fixed number of specified entities, such as atoms, ions or molecules.','mol|moles?'],
  ['Molecule','A neutral group of atoms held together by chemical bonds.','molecules?'],
  ['Atom','The smallest unit of an element that retains its chemical identity.','atoms?']
].map(([term,definition,pattern=term,context])=>({
  term,definition,context,match:new RegExp('(?<![\\p{L}\\p{N}_])(?:'+pattern+')(?![\\p{L}\\p{N}_])','giu')
}));

export function termsFor(text){
  if(typeof text!=='string'||!text.trim())return [];
  // Resolve measured symbols before case-insensitive word matching. The
  // length units m and mm must never become concentrations M and mM.
  let source=text.normalize('NFKC').replace(/[’‘]/g,"'").replace(/[‐‑–—-]/g,' ').replace(/\s+/g,' ')
    .replace(/(\d) ?mM\b/g,'$1 millimolar').replace(/(\d) ?M\b/g,'$1 molar concentration')
    .replace(/(\d) ?m[lL]\b/g,'$1 milliliter').replace(/\bmL\b/g,'milliliter');
  // K can also stand for potassium. Require a thermal or gas context.
  if(/\b(?:gas|balloon|temperature|heated|cooled|warm\w*|constant P|atm|kPa)\b/i.test(text)){
    source=source.replace(/(\d\.?) *K\b/g,'$1 kelvin');
  }
  const terms=[];
  for(const {match,term,definition,context} of entries){
    if(context&&!context.test(text))continue;
    // Mask phrases already chosen so "specific heat capacity" cannot also
    // produce "heat capacity" unless that term appears separately.
    const rest=source.replace(match,'\0');
    if(rest===source)continue;
    terms.push({term,definition});
    if(terms.length===4)break;
    source=rest;
  }
  return terms;
}
