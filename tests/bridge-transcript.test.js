import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {installWorksheetTranscript} from '../learning-overlay/bridge-transcript-build.mjs';

const path='js/chat-transcript.mjs';
const bundle=JSON.parse(await readFile(new URL('../bridgeassist-site-overrides.json',import.meta.url)));
const upstream=bundle.files.find(file=>file.path===path).content;
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const jpeg='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==';

async function fixture(t,source=upstream){
  const dir=await mkdtemp(join(tmpdir(),'bridge-transcript-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  await mkdir(join(dir,'js'));
  const file=join(dir,path);
  await writeFile(file,source);
  return {dir,file};
}

function conversation(src){
  const text={nodeType:3,textContent:'Reviewed question'};
  const link={nodeType:1,localName:'a',getAttribute:()=>null,matches:s=>s==='.bridge-sent-link'};
  const row={
    dataset:{questionText:text.textContent},childNodes:[link,text],
    classList:{contains:key=>key==='user'},
    querySelector:selector=>selector==='.bridge-sent-link > img.bridge-sent-image'
      ?{getAttribute:key=>key==='src'?src:'private-name.png'}:null
  };
  return {ownerDocument:{defaultView:{crypto:{randomUUID}}},querySelectorAll:()=>[row]};
}

function unsent(value,draft){
  return [
    {ownerDocument:{defaultView:{crypto:{randomUUID}}},querySelectorAll:()=>[]},
    {querySelector:key=>key==='textarea'?{value}:null,bridgeDraft:()=>draft}
  ];
}

// Collect the nodes created by the actual saved-chat and offline HTML renderers.
function documentStub(){
  const nodes=[];
  const createElement=tag=>{
    const node={tag,children:[],style:{setProperty(k,v){this[k]=v;}},
      get textContent(){return this.children.map(c=>typeof c==='string'?c:c.textContent).join('');},
      set textContent(value){this.children=[value];},
      setAttribute(key,value){this[key]=value;},append(...items){this.children.push(...items);},prepend(...items){this.children.unshift(...items);}};
    nodes.push(node);
    return node;
  };
  return {nodes,createElement,getElementById:id=>nodes.find(n=>n.id===id),head:createElement('head'),body:createElement('body'),documentElement:{}};
}

test('the release hook is idempotent and refuses a changed transcript anchor',async t=>{
  const {dir,file}=await fixture(t);
  assert.equal(await installWorksheetTranscript(dir),path);
  const source=await readFile(file,'utf8');
  assert.equal(await installWorksheetTranscript(dir),path);
  assert.equal(await readFile(file,'utf8'),source);
  const drift=upstream.replace("default-src 'none'","default-src 'self'");
  await writeFile(file,drift);
  await assert.rejects(installWorksheetTranscript(dir),/transcript changed/);
  assert.equal(await readFile(file,'utf8'),drift);
});

test('sent previews survive explicit save, saved view and offline export without filenames',async t=>{
  const {dir,file}=await fixture(t);
  await installWorksheetTranscript(dir);
  const api=await import(file);
  const items=new Map();
  const storage={getItem:key=>items.get(key),setItem:(key,value)=>items.set(key,value)};
  for(const src of [jpeg,png]){
    const record=api.snapshotConversation(conversation(src));
    assert.deepEqual(record.messages,[{role:'user',worksheetImage:src,content:['Reviewed question']}]);
    api.storeTranscript(storage,record);
    const [saved]=api.savedTranscripts(storage);
    const doc=documentStub();
    const page=api.renderTranscript(saved,doc);
    const [,image,text]=page.children.at(-1).children;
    assert.equal(image.tag,'img');
    assert.equal(image.src,src);
    assert.equal(image.alt,'Worksheet image');
    assert.equal(text,'Reviewed question');
    const offline=documentStub();
    api.transcriptHtml(saved,{implementation:{createHTMLDocument:()=>offline}});
    assert.equal(offline.nodes.find(n=>n.tag==='img')?.src,src);
    assert.ok(offline.nodes.some(n=>n.tag==='meta'&&n.charset==='utf-8'));
    assert.match(offline.nodes.find(n=>n.httpEquiv==='Content-Security-Policy').content,/default-src 'none'; img-src data:;/);
  }
  assert.equal(api.savedTranscripts(storage).length,2);
});

test('reject non-raster, external and oversize sources at both capture and saved render',async t=>{
  const {dir,file}=await fixture(t);
  await installWorksheetTranscript(dir);
  const api=await import(file);
  for(const src of [undefined,'https://example.org/a.jpg','blob:test','data:image/svg+xml;base64,PHN2Zz4=',
    'data:image/png;base64,PHN2Zz4=',jpeg+' bad',jpeg+'A'.repeat(1.5*1024*1024)]){
    const record=api.snapshotConversation(conversation(src));
    assert.deepEqual(record.messages,[{role:'user',content:['Reviewed question']}]);
    record.messages[0].worksheetImage=src;
    record.messages.push({role:'assistant',content:['Answer'],worksheetImage:png});
    const doc=documentStub();
    api.renderTranscript(record,doc);
    assert.equal(doc.nodes.some(node=>node.tag==='img'),false);
  }
});

test('a typed draft can be saved before the first turn with its original spacing and label',async t=>{
  const {dir,file}=await fixture(t);
  await installWorksheetTranscript(dir);
  const api=await import(file);
  assert.equal(api.snapshotConversation(...unsent(' \n\t ')),null);
  const text='  Check my first step.\n\n  H₂ + O₂ → H₂O  ';
  const record=api.snapshotConversation(...unsent(text));
  assert.deepEqual(record.messages,[{role:'user',draft:true,content:[{tag:'p',children:[text]}]}]);
  const items=new Map();
  const storage={getItem:key=>items.get(key),setItem:(key,value)=>items.set(key,value)};
  api.storeTranscript(storage,record);
  const [saved]=api.savedTranscripts(storage);
  const turn=api.renderTranscript(saved,documentStub()).children.at(-1);
  assert.equal(turn.children[0].textContent,'Unsent draft');
  assert.deepEqual(turn.children[1].children,[text]);
});

test('draft capture keeps reviewed text and only a bounded raster preview, without the filename',async t=>{
  const {dir,file}=await fixture(t);
  await installWorksheetTranscript(dir);
  const api=await import(file);
  const typed='  Please check the setup.\n';
  const text='  NaCl\n  0.175 mM  ';
  const filename='private-name.png';
  const snapshot=image=>api.snapshotConversation(...unsent(typed,{text,image,name:filename,filename}));
  const content=[typed,text].map(value=>({tag:'p',children:[value]}));
  const draft=api.snapshotConversation(...unsent('',{image:jpeg,text:'',filename}));
  assert.equal(draft.title,'Unsent draft');
  assert.deepEqual(draft.messages,[{role:'user',draft:true,content:[],worksheetImage:jpeg}]);
  const prefix='data:image/jpeg;base64,/9j/';
  const limit=prefix+'A'.repeat(4*Math.floor((1.5*1024*1024-prefix.length)/4));
  for(const image of [jpeg,png,limit]){
    const record=snapshot(image);
    assert.deepEqual(record.messages,[{role:'user',draft:true,content,worksheetImage:image}]);
    assert(!JSON.stringify(record).includes(filename));
  }
  for(const image of [limit+'AAAA','blob:test','https://example.org/private-name.png','data:image/svg+xml;base64,PHN2Zz4=']){
    const record=snapshot(image);
    assert.deepEqual(record.messages,[{role:'user',draft:true,content}]);
    assert(!JSON.stringify(record).includes(filename));
  }
});

test('offline HTML keeps the unsent image and uses a two-pixel division bar for worked fractions',async t=>{
  const {dir,file}=await fixture(t);
  await installWorksheetTranscript(dir);
  const api=await import(file);
  const record=api.snapshotConversation(...unsent('',{text:'Check units',image:png,name:'private-name.png'}));
  const offline=documentStub();
  api.transcriptHtml(record,{implementation:{createHTMLDocument:()=>offline}});
  const style=offline.nodes.find(n=>n.tag==='style').textContent;
  assert.match(style,/\.learning-fraction\s*>\s*\.bottom\s*\{[^}]*border-top:\s*2px\s+solid\b/);
  assert.equal(offline.nodes.find(n=>n.tag==='h2').textContent,'Unsent draft');
  const image=offline.nodes.find(n=>n.tag==='img');
  assert.equal(image.src,png);
  assert.equal(image.alt,'Worksheet image');
});

test('worksheet calculation, unit labels, full result and explanation survive save and HTML export',async t=>{
  const {dir,file}=await fixture(t);
  await installWorksheetTranscript(dir);
  const api=await import(file);
  function el(tag,cls,...contents){
    const classList=cls.split(' ').filter(Boolean);
    return {nodeType:1,localName:tag,classList,getAttribute:()=>null,closest:key=>key==='.bridge-template',
      matches:selectors=>selectors.split(',').some(s=>classList.includes(s.slice(1))),
      childNodes:contents.map(text=>typeof text==='string'?{nodeType:3,textContent:text}:text)};
  }
  function amount(value,unit){
    const field=el('input','bridge-number');
    field.value=value;
    return el('span','bridge-quantity',field,el('span','bridge-unit',unit));
  }
  const original=conversation();
  const row=original.querySelectorAll()[0];
  const fraction=el('span','learning-fraction',el('span','top',amount('3.500','mol')),el('span','bottom',amount('1.000','L')));
  const expression=el('div','bridge-chain',amount('0.0200','L'),el('span','','×'),fraction,el('span','','='),amount('0.070000000000000','mol'));
  const note='Compare the units in the numerator and denominator before converting.';
  row.childNodes.push(el('section','bridge-template',el('div','bridge-math-row ignored-class',expression),el('div','bridge-work-note',note)));
  const record=api.snapshotConversation(original);
  const storage=new Map();
  const store={getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)};
  api.storeTranscript(store,record);
  const [saved]=api.savedTranscripts(store);
  const viewer=documentStub(),offline=documentStub();
  api.renderTranscript(saved,viewer);
  api.transcriptHtml(saved,{implementation:{createHTMLDocument:()=>offline}});
  for(const doc of [viewer,offline]){
    const rows=doc.nodes.filter(n=>n.className==='bridge-math-row');
    assert.equal(rows.length,1);
    assert.equal(rows[0].tabIndex,0);
    const [calculation]=rows[0].children;
    assert.equal(calculation.className,'bridge-chain');
    assert.equal(calculation.textContent,'0.0200 L×3.500 mol1.000 L=0.070000000000000 mol');
    assert.deepEqual(calculation.children[2].children.map(n=>n.className),['top','bottom']);
    assert.equal(doc.nodes.find(n=>n.className==='bridge-work-note').textContent,note);
    const style=doc.getElementById('bridge-transcript-style').textContent;
    assert.match(style,/\.bridge-math-row\s*\{[^}]*overflow-x:auto/);
    assert.match(style,/\.bridge-math-row > \*\s*\{[^}]*flex-wrap:nowrap[^}]*width:max-content[^}]*white-space:nowrap/);
    assert.match(style,/\.bridge-work-note\s*\{[^}]*white-space:normal/);
  }
});

test('older unwrapped rows gain a single scroll region, without changing the saved data',async t=>{
  const {dir,file}=await fixture(t);
  await installWorksheetTranscript(dir);
  const api=await import(file);
  const record=api.snapshotConversation(conversation());
  const classes=['bridge-expression','bridge-chain','learning-unit-chain','bridge-skeleton'];
  const text='100.00 g × 4.184 J/(g·°C) × 15.05 °C = 6296.92 J';
  record.messages[0].content=classes.map(cls=>({tag:'div',cls,children:[text]}));
  const before=JSON.stringify(record);
  const doc=documentStub();
  const page=api.renderTranscript(record,doc);
  const rows=page.children.at(-1).children.slice(1);
  assert.deepEqual(rows.map(row=>row.children[0].className),classes);
  for(const row of rows){
    assert.equal(row.className,'bridge-math-row');
    assert.equal(row.textContent,text);
    assert.ok(row.style['--bridge-print-width']>0);
  }
  api.renderTranscript(record,doc);
  assert.equal(doc.nodes.filter(n=>n.tag==='style').length,1);
  assert.equal(JSON.stringify(record),before);
});
