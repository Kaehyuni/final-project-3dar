import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, mkdir, mkdtemp, writeFile, rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {KEY, TOPICS, localLearning, findTopics} from '../learning-overlay/bridge-learning-core.mjs';
import {applyBridgeLearning,installWorksheetFallback} from '../apply-bridge-learning.mjs';

const bank=JSON.parse(await readFile(new URL('../learning-overlay/bridge-practice.json',import.meta.url)));
const mock=()=>{ const map=new Map();return {getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}; };
test('no ratings or exports before opt-in or after refusal',()=>{
  const dev=mock(), profile=localLearning(dev,bank);
  assert.equal(profile.mark(bank[0].id,'review'),false);
  assert.equal(dev.getItem(KEY),undefined);
  profile.choose(false);
  assert.equal(profile.mark(bank[0].id,'review'),false);
  assert.equal(profile.summary(),null);
  assert.equal(dev.getItem(KEY),'{"choice":"off"}');
});
test('learns only known ratings on this browser and resets/clears',()=>{
  const dev=mock(), profile=localLearning(dev,bank);
  assert.equal(profile.choose(true),true);
  assert.equal(profile.mark('sample@student.test','review'),false);
  assert.equal(profile.mark(bank[3].id,'sample@student.test'),false);
  assert.equal(profile.mark(bank[3].id,'review'),true);
  assert.equal(profile.mark(bank[4].id,'got-it'),true);
  assert.equal(localLearning(dev,bank).recommend()[0].id,bank[3].id);
  assert.equal(localLearning(mock(),bank).recommend()[0].id,bank[0].id);
  assert.deepEqual(profile.summary(),{version:1,topics:{'square-units':{review:1,understood:1}}});
  assert.equal(profile.reset(),true);
  assert.deepEqual(profile.summary(),{version:1,topics:{}});
  profile.mark(bank[3].id,'review'); profile.choose(false);
  assert.equal(dev.getItem(KEY),'{"choice":"off"}');
  assert.equal(profile.summary(),null);
});
test('corrupt storage is safe; sandboxed storage cannot claim successful opt-in',()=>{
  const dev=mock();dev.setItem(KEY,'{oops');
  assert.equal(localLearning(dev,bank).read().choice,'unset');
  assert.equal(localLearning({getItem(){throw Error()},setItem(){throw Error()}},bank).choose(true),false);
});
test('wording matches checked-in topics without guessing an unknown topic',()=>{
  for(const [phrase,topic] of [['How much is left after it reacts?','limiting-reactants'],['Convert cm³','cubic-units'],['mL to L','molarity'],['which numbers matter','distractors'],['convert mm²','square-units'],['I need significant figures','significant-figures']]) {
    assert.equal(findTopics(phrase)[0],topic);
  }
  assert.deepEqual(findTopics('not any of the topic words'),[]);
});
test('question inventory and contrast-pair answers',()=>{
  assert.equal(bank.length,28);
  assert.equal(new Set(bank.map(q=>q.id)).size,28);
  for(const q of bank) {assert.ok(Object.hasOwn(TOPICS,q.skill)); for(const value of Object.values(q)) assert.ok(typeof value==='string' && value.trim());}
  assert.deepEqual(bank.slice(12,15).map(x=>x.answer),['0.300 mol H₂O','0.150 mol O₂','0.050 mol O₂']);
});
test('release overlay preserves prior HTML and only adds named assets',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'bridge-release-'));
  try{
    const html='<html><head><link href="old.css"></head><body><div class="workspace-header-tools"><button id="bridge-read-question">Read a worksheet</button><button>Resources</button></div></body></html>';
    await writeFile(join(dir,'assistant.html'),html);
    await mkdir(join(dir,'handouts')); await writeFile(join(dir,'handouts','previous.pdf'),'preserve this');
    const paths=await applyBridgeLearning(dir);
    await applyBridgeLearning(dir);
    const published=await readFile(join(dir,'assistant.html'),'utf8');
    assert.match(published,/old\.css/); assert.match(published,/Resources/);
    assert.equal(published.match(/id="bridge-chemistry-practice"/g).length,1);
    assert.equal(await readFile(join(dir,'handouts','previous.pdf'),'utf8'),'preserve this');
    for(const file of ['reader','scan','image-turn','archive','bank','formulas','cards','course','extra','heat','quantities','review']){
      assert.ok(paths.includes('js/bridge-'+file+'.mjs'),file);
    }
    assert.ok(paths.includes('js/bridge-scan.css'));
    assert.equal(published.match(/bridge-scan\.css/g).length,1);
    assert.doesNotMatch(published,/bridge-read-question/);
    assert.equal(paths.some(path=>path.includes('prompt-bank')),false);
  } finally{await rm(dir,{recursive:true,force:true});}
});

test('worksheet fallback applies once to the real chat source and detects routing changes',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'bridge-chat-'));
  try{
    const overlay=JSON.parse(await readFile(new URL('../bridgeassist-site-overrides.json',import.meta.url)));
    const chat=overlay.files.find(item=>item.path==='js/bridgeassist.js');
    const file=join(dir,chat.path);
    await mkdir(join(dir,'js'));
    await writeFile(file,chat.content);
    await installWorksheetFallback(dir);
    await installWorksheetFallback(dir);
    const built=await readFile(file,'utf8');
    assert.equal(built.match(/worksheet\.showSteps/g).length,1);
    assert.ok(built.indexOf('worksheet.showSteps')<built.indexOf('const math=calculatorMode?'));
    assert.match(built,/form\.bridgeStudy/);
    // Capture attachment status while a photo or document still owns
    // the turn. A failed resolution can replace the worksheet with null.
    assert.match(built,/const attachmentTurn=Boolean\(imageTurn\|\|worksheet\?\.attachment\)/);
    assert.ok(built.indexOf('const attachmentTurn=')<built.indexOf('worksheet=await worksheet.resolveProblem()'));
    assert.ok(built.includes('new URLSearchParams(attachmentTurn?{course}:{q,course})'));
    assert.ok(built.includes('searchParams(clean.slice(0,320),courseSelect.value)'));
    assert.ok(built.includes('searchParams(videoRequest.query,videoRequest.course||courseSelect.value)'));
    assert.doesNotMatch(built,/new URLSearchParams\(\{q:(?:clean|videoRequest)/);
    for(const channel of ['library','learning','exam']){
      assert.ok(built.includes("await form.bridgeRecord?.('"+channel+"'"),channel);
    }
    assert.equal(built.match(/await showLibrary\(/g).length,3);
    assert.ok(built.indexOf('await image(imageTurn,working,scroll)')<built.indexOf('const detectedRoute=routeQuery(clean)'));
    assert.match(built,/imageTurn\|\|message\('user',presentation\)/);
    await writeFile(file,'new chat source');
    await assert.rejects(installWorksheetFallback(dir),/routing changed/);
  } finally{await rm(dir,{recursive:true,force:true});}
});
