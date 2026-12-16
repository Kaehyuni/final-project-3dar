import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {handoutKind,documentKey,packetAlternative,handoutLink,connectHandouts} from '../learning-overlay/bridge-handouts.mjs';
import {withPeriodicDock} from '../learning-overlay/bridge-dock-build.mjs';

const origin='https://example.test';
const url=path=>new URL(path,origin);
const pdf='/handouts/topics/ionic.pdf';
const packet='/handouts/biobridge-course-reference.pdf?v=1';
function link(path,label='Open handout PDF ↗',download=false){
  return {href:url(path).href,textContent:label,
    closest:()=>({querySelector:()=>({textContent:'Names and charges'})}),
    hasAttribute:name=>name==='download'&&download,removeAttribute(){}};
}

test('a sheet gets a named internal tab across chat and catalog links, with separate packet pages',()=>{
  assert.equal(handoutKind(url('/handouts.html#browse-handouts'),origin),'directory');
  assert.equal(handoutKind(url('/study/guide.html?topic=mass'),origin),'guide');
  assert.equal(handoutKind(url('/handouts/bb-cell-01-guide.pdf'),origin),'pdf');
  assert.equal(documentKey(url(pdf+'?v=1'),origin),documentKey(url(pdf),origin));
  assert.notEqual(documentKey(url(packet+'#page=15'),origin),documentKey(url(packet+'#page=16'),origin));
  assert.equal(handoutLink(link(pdf),origin).title,'Names and charges');
  assert.equal(handoutLink(link(packet+'#page=16','Worked back in packet ↗'),origin).title,'Packet p. 16 · Names and charges');
  assert.equal(handoutLink(link(pdf,'Download PDF',true),origin),undefined);
  for(const path of ['https://other.test'+pdf,'/handouts/topics/file.html','/handouts/not-a-pdf.pdf.exe','/course.pdf','/handouts/topics/../other/a.pdf']){
    assert.equal(handoutLink(link(path),origin),undefined);
  }
});

test('click delegation survives a new row and preserves downloads, external links and modified clicks',t=>{
  const old=globalThis.location;
  globalThis.location=url('/assistant');
  t.after(()=>{if(old)globalThis.location=old;else delete globalThis.location;});
  let loaded,click,check,installs=0;
  const opened=[];
  const originalFrame=globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame=fn=>{check=fn;};
  t.after(()=>{if(originalFrame)globalThis.requestAnimationFrame=originalFrame;else delete globalThis.requestAnimationFrame;});
  const frame={isConnected:true,addEventListener:(_,fn)=>loaded=fn,contentDocument:{
    URL:url('/study/guide.html').href,readyState:'loading',addEventListener:(_,fn)=>{click=fn;installs++;}
  }};
  connectHandouts(frame,resource=>opened.push(resource.title));
  check();
  assert.equal(frame.inert,true);
  frame.contentDocument.readyState='interactive';
  check();
  assert.equal(frame.inert,false);
  assert.equal(installs,1,'link handling starts before the frame load event');
  loaded();
  assert.equal(installs,1,'late load does not duplicate the handler');
  function send(target,extra={}){
    let prevented=false;
    click({target:{closest:()=>target},button:0,preventDefault(){prevented=true;},...extra});
    return prevented;
  }
  assert.equal(send(link(pdf)),true);
  assert.equal(send(link(packet+'#page=18')),true);
  assert.equal(send(link(pdf),{metaKey:true}),false);
  assert.equal(send(link(pdf),{button:1}),false);
  assert.equal(send(link(pdf,'Download PDF',true)),false);
  assert.equal(send(link('https://other.test'+pdf)),false);
  assert.deepEqual(opened,['Names and charges','Packet p. 18 · Names and charges']);
});

test('use only the named local course packet page when a separate sheet is missing',()=>{
  const lookup=packetUrl=>packetAlternative([{guideUrl:pdf,packetUrl}],url(pdf+'?v=2'),origin);
  assert.equal(lookup(packet+'#page=23').hash,'#page=23');
  for(const path of [packet,packet+'#page=0',packet+'#page=3xy','https://other.test'+packet+'#page=2','/handouts/wrong.pdf#page=2']){
    assert.equal(lookup(path),undefined);
  }
  assert.equal(packetAlternative([],url(pdf),origin),undefined);
});

test('the workspace attaches the directory listener before loading and retains the tab on chat updates',async()=>{
  const source=JSON.parse(await readFile(new URL('../bridgeassist-site-overrides.json',import.meta.url)));
  const result=withPeriodicDock(source.files.find(file=>file.path==='js/assistant-workspace.js').content);
  assert.equal(withPeriodicDock(result),result);
  assert.match(result,/connectHandouts\(frame,openResource\);\s*frame.src = resource.url.href/);
  assert.match(result,/mountHandout\(tab\);/);
  assert.match(result,/if \(tab.resource.type==='handouts'\) continue;/);
  assert.match(result,/tab.resource.onRemove\?\.\(\)/);
});
