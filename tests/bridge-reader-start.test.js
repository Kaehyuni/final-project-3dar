import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as tick,setTimeout as wait} from 'node:timers/promises';
import {readerStartup} from '../learning-overlay/bridge-reader-start.mjs';

function controlled(t,options){
  const calls=[];
  const reader=readerStartup((lang,oem,settings)=>{
    assert.equal(lang,'eng');
    assert.equal(oem,1);
    assert.equal(settings.workerBlobURL,false);
    assert.equal(settings.cacheMethod,'none');
    for(const key of ['workerPath','corePath','langPath'])assert.ok(settings[key].startsWith('/js/bridge-reader-assets/'));
    return new Promise((resolve,reject)=>{
      const worker={closed:0,async terminate(){this.closed++;}};
      calls.push({worker,settings,finish:()=>resolve(worker),reject});
    });
  },options);
  t.after(()=>reader.discard());
  return {reader,calls};
}

test('startup and a photo arriving during it share a single reader and forward only scan progress',async t=>{
  const {reader,calls}=controlled(t);
  const warm=reader.warm();
  assert.equal(reader.warm(),warm);
  const progress=[];
  const pending=reader.acquire(null,p=>progress.push(p));
  await tick();
  assert.equal(calls.length,1);
  const {worker,settings,finish}=calls[0];
  settings.logger({status:'initializing api',progress:1});
  finish();
  assert.equal(await pending,worker);
  assert.equal(await warm,true);
  reader.discard();
  settings.logger({status:'recognizing text',progress:.37});
  assert.deepEqual(progress,[.37]);
  assert.equal(worker.closed,0);
});

test('a prepared reader is available once and never shared between photos',async t=>{
  const {reader,calls}=controlled(t);
  const warm=reader.warm();
  await tick();calls[0].finish();
  assert.equal(await warm,true);
  const first=reader.acquire(),second=reader.acquire();
  await tick();
  assert.equal(calls.length,2);
  calls[1].finish();
  assert.equal(await first,calls[0].worker);
  assert.equal(await second,calls[1].worker);
});

test('a failed background load is quiet and a photo can retry',async t=>{
  const {reader,calls}=controlled(t);
  const warm=reader.warm();
  await tick();calls[0].reject(Error('Offline'));
  assert.equal(await warm,false);
  const photo=reader.acquire();
  await tick();calls[1].finish();
  assert.equal(await photo,calls[1].worker);
});

test('worker-only errors while attaching retry once, with cleanup of late arrivals',async t=>{
  const {reader,calls}=controlled(t);
  const warm=reader.warm(),photo=reader.acquire();
  await tick();calls[0].settings.errorHandler('Language unavailable');
  await tick();assert.equal(await warm,false);
  assert.equal(calls.length,2);
  calls[0].finish();calls[1].finish();
  assert.equal(await photo,calls[1].worker);
  assert.equal(calls[0].worker.closed,1);
});

test('idle timeout and navigation release only unclaimed workers',async t=>{
  const {reader,calls}=controlled(t,{idleMs:10});
  const warm=reader.warm();
  await tick();calls[0].finish();
  assert.equal(await warm,true);
  await wait(25);
  assert.equal(calls[0].worker.closed,1);
  const next=reader.warm();
  await tick();reader.discard();calls[1].finish();
  assert.equal(await next,false);
  assert.equal(calls[1].worker.closed,1);
});

test('stalled initialization expires and releases a late result',async t=>{
  const {reader,calls}=controlled(t,{startMs:10});
  assert.equal(await reader.warm(),false);
  calls[0].finish();await tick();
  assert.equal(calls[0].worker.closed,1);
});

test('cancelling a photo before initialization completes never runs recognition',async t=>{
  const {reader,calls}=controlled(t);
  const aborter=new AbortController();
  const pending=reader.acquire(aborter.signal);
  await tick();aborter.abort();calls[0].finish();
  await assert.rejects(pending,{name:'AbortError'});
  assert.equal(calls[0].worker.closed,1);
  await assert.rejects(reader.acquire(aborter.signal),{name:'AbortError'});
  assert.equal(calls.length,1);
});

test('a replacement photo can take the original download while it is still starting',async t=>{
  const {reader,calls}=controlled(t);
  const aborter=new AbortController();
  const warm=reader.warm();
  const first=reader.acquire(aborter.signal);
  await tick();aborter.abort();
  const second=reader.acquire();
  calls[0].finish();
  assert.equal(await warm,true);
  await assert.rejects(first,{name:'AbortError'});
  assert.equal(await second,calls[0].worker);
  assert.equal(calls.length,1);
  assert.equal(calls[0].worker.closed,0);
});
