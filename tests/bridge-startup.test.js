import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {prepareStartup} from '../learning-overlay/bridge-startup-build.mjs';

const bundle=JSON.parse(await readFile(new URL('../bridgeassist-site-overrides.json',import.meta.url)));
const source=path=>bundle.files.find(file=>file.path===path).content;
const html=source('assistant.html');
const result=prepareStartup(html);
const style=result.match(/<style id="bridge-startup-style">([\s\S]+?)<\/style>/)[1];

test('startup styling precedes linked styles and never replaces workspace assets or panel controls',()=>{
  assert.equal(prepareStartup(result),result);
  assert.ok(result.indexOf('id="bridge-startup-style"')<result.indexOf('<link rel="stylesheet"'));
  const assets=/<(?:link|script)\b[^>]*>/g;
  assert.deepEqual(result.match(assets),html.match(assets));
  const header=/<header\b[\s\S]+?<\/header>/;
  assert.equal(result.match(header)[0],html.match(header)[0]);
  const panel='<div id="workspace-resizer"';
  assert.equal(result.slice(result.indexOf(panel)),html.slice(html.indexOf(panel)));
  assert.match(result,/id="workspace-toggle" aria-controls="workspace-materials" aria-expanded="false"/);
  assert.match(result,/<aside id="workspace-materials"[^>]* hidden>/);
  assert.match(style,/#workspace-materials\[hidden\], #workspace-resizer\[hidden\],[^{]*\{ display: none !important;/);
  assert.doesNotMatch(style,/#workspace-materials\s*\{[^}]*display:\s*none/);
});

test('the existing chat mount removes all fallback content and keeps keyboard navigation intact',()=>{
  assert.match(source('js/bridgeassist.js'),/host\.innerHTML=\x60<div class="assistant-body">/);
  const host=result.match(/<div id="workspace-assistant">([\s\S]*?)<\/div>\s*<\/section>/)[1];
  assert.match(host,/id="bridge-startup"/);
  assert.match(host,/role="status"/);
  assert.match(host,/<noscript>.*Turn on JavaScript.*<\/noscript>/);
  assert.match(host,/href="\/resources\.html"/);
  const retry=host.match(/<a href="([^"]*)">Reload chat<\/a>/)[1];
  const page='https://example.org/assistant.html?library=112345';
  assert.equal(new URL(retry,page).href,page);
  assert.doesNotMatch(host,/<script|autofocus|inert|tabindex|onclick|onload|<form/);
  assert.match(result,/class="skip-link" href="#workspace-chat"/);
  assert.match(result,/id="workspace-chat"[^>]+tabindex="-1"/);
  assert.match(style,/\.assistant-workspace:has\(#bridge-startup\) :is\(#workspace-chat-options, #workspace-toggle\)/);
  assert.match(style,/#bridge-startup a:focus-visible/);
  assert.doesNotMatch(style,/position:\s*(?:fixed|absolute)|visibility:\s*hidden/);
});

test('phone fallback covers the header and composer only while the corresponding icons are missing',()=>{
  assert.match(style,/\.workspace-bar:has\(\.workspace-header-tools > #bridge-chemistry-practice\)/);
  for(const target of ['.workspace-home','#workspace-chat-options','button[type=submit]']){
    assert.ok(style.includes(target+':not(:has(.bridge-mobile-icon))'),target);
  }
  assert.match(style,/font-size: \.8rem; width: auto;/);
});

test('other host pages stay unchanged and unexpected workspace markup fails the build',()=>{
  const fragment='<html><head></head><body><div class="workspace-header-tools"></div></body></html>';
  assert.equal(prepareStartup(fragment),fragment);
  assert.throws(()=>prepareStartup(html.replace('id="workspace-assistant"','id="updated-host"')),/startup markup/);
  assert.throws(()=>prepareStartup(html.replaceAll('rel="stylesheet"','rel="preload"')),/startup markup/);
});
