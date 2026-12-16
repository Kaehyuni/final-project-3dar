import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,cp,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {applyBridgeLearning} from '../apply-bridge-learning.mjs';
import {bundleWorkspace} from '../bundle-bridge-workspace.mjs';

const source=JSON.parse(await readFile(new URL('../bridgeassist-site-overrides.json',import.meta.url)));
const assistant=source.files.find(file=>file.path==='assistant.html').content;
const read=(root,path)=>readFile(join(root,path),'utf8');
const write=(root,path,text)=>writeFile(join(root,path),text);
const script='js/bridge-workspace.mjs';

async function fixture(t){
  const tmp=await mkdtemp(join(tmpdir(),'bridge-workspace-'));
  t.after(()=>rm(tmp,{recursive:true,force:true}));
  await write(tmp,'assistant.html',assistant);
  await mkdir(join(tmp,'js'));
  const workspace='js/assistant-workspace.js';
  await write(tmp,workspace,source.files.find(file=>file.path===workspace).content);
  await applyBridgeLearning(tmp);
  const dock=await read(tmp,workspace);
  assert.match(dock,/host\.bridgeDock = /);
  assert.match(dock,/if \(tab\.resource\.tool\) continue/);
  await applyBridgeLearning(tmp);
  assert.equal(await read(tmp,workspace),dock);
  // Exercise the actual chat markup with tiny modules that can run without a DOM.
  const files={
    'js/assistant-workspace.js':`import {events} from './shared.mjs?v=1'; events.push('workspace');`,
    'js/shared.mjs':`export const events=['shared'];`,
    'js/bridge-reader.mjs':`import {events} from './shared.mjs?v=1'; events.push('reader');
      globalThis.bridgeBundleTest={events,load:()=>import('./lazy.mjs?v=3')};`,
    'js/lazy.mjs':`export const message='loaded on demand';`,
    'styles.css':`@font-face{font-family:test;src:url('fonts/Test.ttf')} .root{--order:1}`,
    'app.css':`@import url("/js/bridgeassist.css"); .app{--order:5}`,
    'js/bridgeassist.css':`@import url("/js/punnett.css"); @import './factor-chain.css'; .bridge{--order:4}`,
    'js/punnett.css':`.grid{--order:2;background:url(icons/grid.svg)}`,
    'js/factor-chain.css':`.factor{--order:3;background:url(/img/factor.svg)}`,
    'js/assistant-workspace.css':'.workspace{--order:6}',
    'js/learning-preview.css':'.preview{--order:7}',
    'js/assistant-chat.css':'.chat{--order:8}',
    'js/bridge-learning.css':'.learning{--order:9}',
    'js/bridge-calculator.css':'.calculator{--order:10}',
    'js/bridge-scan.css':'.scan{--order:11}'
  };
  await Promise.all(Object.entries(files).map(([path,text])=>write(tmp,path,text)));
  return tmp;
}

test('only the chat head changes, keeping the inline fallback and stylesheet cascade',async t=>{
  const root=await fixture(t);
  const before=await read(root,'assistant.html');
  assert.deepEqual(await bundleWorkspace(root),[script]);
  const [head,body]=(await read(root,'assistant.html')).split('</head>');
  assert.equal(body,before.split('</head>')[1]);
  assert.equal(head.match(/<style[^>]*>[\s\S]*?<\/style>/)[0],before.match(/<style[^>]*>[\s\S]*?<\/style>/)[0]);
  assert.equal(head.match(/<script\b/g).length,1);
  assert.doesNotMatch(head,/<link rel="stylesheet"/);
  assert.equal(head.match(/<style\b/g).length,2);
  assert.ok(head.indexOf('bridge-startup-style')<head.indexOf('bridge-workspace-style'));
  assert.match(head,/<script type="module" src="\/js\/bridge-workspace\.mjs\?v=[a-f0-9]{12}"><\/script>/);
  await assert.rejects(read(root,'js/bridge-workspace.css'),{code:'ENOENT'});
  const css=head.match(/<style id="bridge-workspace-style">([\s\S]+?)<\/style>/)[1];
  assert.doesNotMatch(css,/@import/);
  assert.deepEqual([...css.matchAll(/--order:\s*(\d+)/g)].map(m=>Number(m[1])),[1,2,3,4,5,6,7,8,9,10,11]);
  for(const path of ['/fonts/Test.ttf','/js/icons/grid.svg','/img/factor.svg'])assert.ok(css.includes(path));
  assert.ok((await read(root,'app.css')).includes('@import'));
});

test('static dependencies execute once in order, dynamic imports keep their relative URLs',async t=>{
  const root=await fixture(t);
  await bundleWorkspace(root);
  const js=await read(root,script);
  assert.ok(js.includes('./lazy.mjs?v=3'));
  assert.doesNotMatch(js,/loaded on demand|shared\.mjs/);
  t.after(()=>{delete globalThis.bridgeBundleTest;});
  await import(pathToFileURL(join(root,script)));
  const {events,load}=globalThis.bridgeBundleTest;
  assert.deepEqual(events,['shared','workspace','reader']);
  assert.equal((await load()).message,'loaded on demand');
});

test('builds are path independent and repeatable, only script changes update the cache key',async t=>{
  const root=await fixture(t);
  const other=await mkdtemp(join(tmpdir(),'bridge-preview-'));
  t.after(()=>rm(other,{recursive:true,force:true}));
  const preview=join(other,'nested','site');
  await cp(root,preview,{recursive:true});
  const build=async dir=>{
    await bundleWorkspace(dir);
    return Promise.all([read(dir,script),read(dir,'assistant.html')]);
  };
  const first=await build(root);
  assert.deepEqual(await build(preview),first);
  assert.deepEqual(await build(root),first);
  assert.ok(!first.join('').includes(root));
  await write(root,'js/punnett.css','.grid{--order:99}');
  const changed=await build(root);
  assert.equal(changed[0],first[0]);
  assert.notEqual(changed[1],first[1]);
  const key=html=>html.match(/\.mjs\?v=\w+/)[0];
  assert.equal(key(changed[1]),key(first[1]));
  await write(root,'js/shared.mjs',`export const events=['new'];`);
  const next=await build(root);
  assert.notEqual(next[0],first[0]);
  assert.notEqual(key(next[1]),key(first[1]));
});

test('CSS strings cannot close the inline stylesheet or change the markup on repeat builds',async t=>{
  const root=await fixture(t);
  await write(root,'js/bridge-scan.css',`.scan::after{content:'</StYle><b>hello</b></head>$&'}`);
  await bundleWorkspace(root);
  const html=await read(root,'assistant.html');
  assert.equal(html.match(/<\/style>/gi).length,2);
  assert.equal(html.match(/<\/head>/gi).length,1);
  assert.match(html,/hello[\s\S]*?\$&/);
  await bundleWorkspace(root);
  assert.equal(await read(root,'assistant.html'),html);
});

test('an incomplete workspace is rejected before the links are rewritten',async t=>{
  const root=await fixture(t);
  await write(root,'assistant.html',assistant);
  await assert.rejects(bundleWorkspace(root),/workspace assets changed/);
  assert.equal(await read(root,'assistant.html'),assistant);
});
