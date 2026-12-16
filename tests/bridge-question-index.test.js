import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {buildQuestionIndex} from '../build-bridge-question-index.mjs';
import {findPrinted,questionKey,scanSignature,suggestPrinted} from '../learning-overlay/bridge-matching.mjs';

test('print and OCR layout changes preserve the key, including equations and powers',()=>{
  const pairs=[
    ['Use 25.00 mL of 0.175 mM NaCl.', 'Use ２５.００mL of\n0.175\u202fmM NaCl .'],
    ['A water-testing log gives a sample volume of 103.11 mL.', 'A water‑\ntesting log gives a sample volume of 103.11mL.'],
    ['The specific heat is 4.184 J/(g·°C).','The speciﬁc heat is 4.184J / ( g ⋅ ℃ ) .'],
    ['Use a standardized solution.','Use a standard\u00ad\nized solution.'],
    ['Find “Boyle’s law” in the chart.','Find "Boyle\'s law" in the chart.'],
    ['N₂ + 3H₂ → 2NH₃', 'N ₂ + 3 H ₂ - > 2 NH ₃'],
    ['2 H₂(g) + O₂(g) → 2 H₂O(l)', '2H2 (g)+ O2 (g) ⟶ 2 H2 O (l)'],
    ['H₃PO₄(aq) + NaOH(aq) → Na₃PO₄(aq) + H₂O(l)', 'H3 PO4 (aq)+NaOH (aq) --> Na3 PO4(aq) + H2O (l)'],
    ['A 37.2 °F sample cools to −5.10 °C.', 'A 37.2ºF sample cools to – 5.10 ° C .'],
    ['Use 451 µg of solute per 1.51 kg.', 'Use 451μg of solute per 1.51kg'],
    ['Use 6.62607015 × 10⁻³⁴ J·s.', 'Use 6.62607015 x 10 ^ − 34 J ⋅ s'],
    ['Find the area in cm² and volume in m³.', 'Find the area in cm ^ 2 and volume in m ^ 3.']
  ];
  for(const [printed,ocr] of pairs){
    const key=questionKey(printed);
    assert.equal(questionKey(ocr),key,printed);
    assert.equal(questionKey(key),key,printed);
  }
});

test('normalization never guesses a missing chemical, sign, digit, exponent or decimal place',()=>{
  for(const [from,to] of [
    ['0.175 mM','0.175 M'],['0.175 mM','0.175 mm'],['0.175 mM','0.175 µM'],
    ['5.0 K','5.0 k'],['300. K','300 K'],['1.23','1.230'],['1,250','1250'],['1,250','1, 250'],
    ['0.50','0,50'],['0.50','0. 50'],['0.50','0.5 0'],['15','1\n5'],['4.18','4.19'],
    ['−12.0','12.0'],['+12.0','−12.0'],['2.60E+2','2.60E-2'],['1.1 × 10⁻²','1.1 × 10²'],
    ['cm²','cm2'],['cm³','cm²'],['H₂O','H₂O₂'],['H₃PO₄','H₃PO,'],['NaOH','Na0H'],
    ['NaCl','NACL'],['Co','CO'],['Ag⁺','Ag⁻'],['A → B','A ⇌ B'],['A → B','A ← B']
  ]){
    assert.notEqual(questionKey('Compare '+from+' now.'),questionKey('Compare '+to+' now.'),from+' / '+to);
  }
});

test('only a unique printed stem can be proposed for explicit image review',async()=>{
  const empty=async url=>{
    assert.match(url,/^\/data\/bridge-questions\/ocr-[0-9a-f]{2}\.bin$/);
    return new Response(new Uint8Array(0));
  };
  const review=(scan,...problems)=>suggestPrinted(scan,()=>assert.fail('unexpected candidate'),problems.map(problem=>({problem})),empty);
  for(const [printed,scan] of [
    ['A gas expands. Can I use Boyle’s law?','A gas expands. Can | use Boyle’s law?'],
    ['A sample covers 3.20 cm². Express this area in mm².','A sample covers 3.20 cm? Express this area in mm>.'],
    ['At equivalence, 25.0 mL of HCl reacts with NaOH. Which base is present?','At equivalence, 25.0 mL of HCI reacts with NaOH. Which base is present?'],
    ['Given 2 H₂ + O₂ → 2 H₂O, find the yield of H₂O.','Given 2H₂ + O₂ — 2 H₂0, find the yield of HO.'],
    ['Balance Al(s) + O₂(g) → Al₂O₃(s). What precipitates?','Balance Al(s)+O₂(g) — ALO, (s). What precipitates?'],
    ['A sample contains 5 mmol Ag⁺ and 4 mmol Cl⁻. What precipitates?','A sample contains 5 mmol Ag* and 4 mmol CI. What precipitates?'],
    ['What heat is required? Use ΔHᵥₐₚ = 40.7 kJ/mol.','What heat is required? Use AHva, = 40.7 kJ/mol.'],
    ['How much energy is involved? Use hc ≈ 1240 eV·nm.','How much energy is involved? Use hc = 1240 eV-nm.']
  ]){
    assert.deepEqual(await review(scan,printed),{question:printed,needsConfirmation:true});
    assert.equal(await review(printed,printed),null);
  }
  const printed='Can I use 35.00 mL of 0.100 mM NaOH to neutralize this acid?';
  const scan=printed.replace('I','|');
  for(const altered of ['+35.00','−35.00','35.0','35.01','3500','3 5.00']){
    assert.equal(await review(scan.replace('35.00',altered),printed),null,altered);
  }
  for(const altered of ['M','mm','μM','mL']){
    assert.equal(await review(scan.replace('mM',altered),printed),null,altered);
  }
  assert.equal(await review(scan.replace('NaOH','KOH'),printed),null);
  assert.equal(await review('Check area measurements in mm3 with the table.','Check area measurements in mm² with the table.'),null);
  assert.equal(await review('Can | find the value of 2.2 x 10^−3 mol/L?','Can I find the value of 2.2 × 10³ mol/L?'),null);
  assert.equal(await review('Can | use this measurement of 1.0 x 10° mol/L?',
    'Can I use this measurement of 1.0 × 10⁻² mol/L?',
    'Can I use this measurement of 1.0 × 10⁻³ mol/L?'),null);
});

test('chemistry indices include every generated ID and retain duplicate normalized questions',async t=>{
  const root=await mkdtemp(join(tmpdir(),'bridge-index-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  await mkdir(join(root,'js'));
  const source=JSON.parse(await readFile(new URL('../bridgeassist-site-overrides.json',import.meta.url)));
  for(const file of source.files){
    if(/^js\/(?:exam-bank|exam-topics-chemistry|exam-topics-biology|science-course-practice|additional-tutor-bank|additional-tutor-families)\.mjs$/.test(file.path)){
      await writeFile(join(root,file.path),file.content);
    }
  }
  const paths=await buildQuestionIndex(root,async add=>{
    await new Promise(resolve=>setImmediate(resolve));
    add('Compare O₂ to H₂?',5599999);
    add('Compare O2  to H2',3000000);
  });
  assert.equal(paths.length,512);
  const buckets=[];
  const seen=[new Uint8Array(2500001),new Uint8Array(2500001)];
  let total=0;
  for(const [index,path] of paths.entries()){
    const family=index>>>8,prefix=index%256;
    assert.equal(path,'data/bridge-questions/'+(family?'ocr-':'')+prefix.toString(16).padStart(2,'0')+'.bin');
    const data=await readFile(join(root,path));
    buckets.push(data);
    assert.ok(data.length>0&&data.length%12===0);
    total+=data.length;
    for(let i=0;i<data.length;i+=12){
      assert.equal(data[i],prefix);
      if(i)assert.ok(data.compare(data,i,i+12,i-12,i)<=0);
      const code=data.readUInt32BE(i+8);
      if(code<seen[family].length)seen[family][code]++;
    }
  }
  assert.equal(total,(160000+200000+300000+2)*12*2);
  for(const [first,last] of [[340000,499999],[1300001,1500000],[2200001,2500000]]){
    for(const family of seen)assert.ok(family.subarray(first,last+1).every(count=>count===1));
  }
  // Compare the compact index to the normal, fully rendered generators,
  // independently of the faster raw variants used at build time.
  function codes(question,ocr=false){
    const key=questionKey(question);
    const digest=createHash('sha256').update(ocr?scanSignature(key):key,'utf8').digest();
    const data=buckets[(ocr?256:0)+digest[0]],matches=[];
    for(let i=0;i<data.length;i+=12){
      if(data.compare(digest,0,8,i,i+8)===0)matches.push(data.readUInt32BE(i+8));
    }
    return matches;
  }
  const load=name=>import(pathToFileURL(join(root,'js',name+'.mjs')));
  const {examQuestion}=await load('exam-bank');
  const {sciencePractice}=await load('science-course-practice');
  const {additionalTutorScenario}=await load('additional-tutor-bank');
  for(const [generate,start,base] of [[examQuestion,340000,0],[sciencePractice,300000,1000001],[additionalTutorScenario,200000,2000001]]){
    for(const i of [start,start+1,start+28371,499998,499999]){
      const item=generate(i);
      assert.match(item.course,/^CHEM /);
      assert.ok(codes(item.question).includes(base+i),item.id);
      assert.ok(codes(item.question,true).includes(base+i),item.id);
    }
  }
  assert.deepEqual(codes('Compare O₂ to H₂'),[3000000,5599999]);
  // The browser needs only one static bucket. A hash match alone never
  // selects a worksheet if the reconstructed question does not agree.
  const requested=[],tried=[];
  const result=await findPrinted('Compare O₂ to H₂?',async code=>{
    tried.push(code);
    return {code,question:code===5599999?'Compare O2 to H2':'Compare N2 to H2',steps:[{}]};
  },async url=>{
    requested.push(url);
    assert.match(url,/^\/data\/bridge-questions\/[0-9a-f]{2}\.bin$/);
    return new Response(await readFile(join(root,url)));
  });
  assert.equal(requested.length,1);
  assert.deepEqual(tried,[3000000,5599999]);
  assert.equal(result.code,5599999);
  // Use actual generated text, with OCR spacing and a nonbreaking hyphen.
  const item=examQuestion(340000,{includeFollowups:false});
  const scan=item.question.replace('water-testing','water‑\ntesting').replace(' mL.','mL .');
  const lookup=async url=>new Response(await readFile(join(root,url)));
  const plan=await findPrinted(scan,async code=>{
    assert.equal(code,340000);
    return {question:item.question,steps:[{}]};
  },lookup);
  assert.equal(plan.question,item.question);
  // Even if the bucket points at a different answer-bearing record, verify
  // its full question before returning a worksheet.
  assert.equal(await findPrinted(scan,async()=>({
    question:item.question.replace('103.11','103.12'),steps:[{}]
  }),lookup),null);

  const suspect=examQuestion(420000,{includeFollowups:false}).question;
  const damaged=suspect.replace('× 10⁻³⁴ J·s','x 10** J-s').replace('× 10⁸','x 10°').replace('10⁻¹⁹','10°');
  assert.equal(await findPrinted(damaged,()=>assert.fail('not an exact match'),lookup),null);
  const pathsRead=[];
  const suggested=await suggestPrinted(damaged,async code=>{
    assert.equal(code,420000);
    return {question:suspect,steps:[{}],answer:'must never be returned'};
  },[],async(url,options)=>{
    pathsRead.push(url);
    assert.match(url,/^\/data\/bridge-questions\/ocr-[0-9a-f]{2}\.bin$/);
    assert.equal(options.credentials,'omit');
    return lookup(url);
  });
  assert.equal(pathsRead.length,1);
  assert.deepEqual(suggested,{question:suspect,needsConfirmation:true});
  assert.equal(await suggestPrinted(damaged,async()=>({question:suspect.replace('391.001','391.002'),steps:[{}]}),[],lookup),null);
  const acid=additionalTutorScenario(320000).question;
  const tutor=async code=>({question:additionalTutorScenario(code-2000001).question,steps:[{}]});
  assert.ok(codes(acid,true).length>1);
  for(const corrupted of ['x 107-2','x 102-2']){
    assert.deepEqual(await suggestPrinted(acid.replace('× 10^−2',corrupted),tutor,[],lookup),{question:acid,needsConfirmation:true});
  }
  assert.equal(await suggestPrinted(acid.replace('× 10^−2','x 10°'),tutor,[],lookup),null);
});
