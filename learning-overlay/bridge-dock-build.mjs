// Extend the verified workspace's own tab lifecycle. A pinned study tool
// survives clearing the list of links in a conversation.
export function withPeriodicDock(source){
  if(source.includes('host.bridgeDock = '))return source;
  function change(anchor,next){
    if(source.split(anchor).length!==2)throw Error('Review the BridgeAssist resource tabs before publishing.');
    source=source.replace(anchor,()=>next);
  }
  source="import {handoutKind,documentKey,connectHandouts,mountHandout} from './bridge-handouts.mjs';\n"+source;
  const resourceKey="isCampbell ? campbellPath : resource.id ? 'video:' + resource.id : resource.image ? 'image:'+resource.image.id : resource.url.href";
  change('  const key = '+resourceKey+';', '  const key = documentKey(resource.url,location.origin) ?? ('+resourceKey+');');
  change('  if (resource.search) {\n    showVideoSearch(tab);',`  const kind=handoutKind(resource.url,location.origin);\n  if (resource.tool) {
    content.replaceChildren(resource.tool);
  } else if (kind==='pdf') {
    mountHandout(tab);
  } else if (kind) {
    if (kind==='directory') toolbar.remove();
    frame.className = 'workspace-document';
    connectHandouts(frame,openResource);
    frame.src = resource.url.href;
    content.append(frame);
  } else if (resource.search) {
    showVideoSearch(tab);`);
  change('  tab.content.remove();\n  active.button.focus();',`  tab.content.remove();
  tab.resource.onRemove?.();
  updateCount();
  active.button.focus();`);
  change("  toggle.querySelector('span').textContent = resources.size ? String(resources.size) : '';",'  updateCount();');
  change(`    activate(indexTab);
    for (const tab of tabs.values()) {
      tab.group.remove();
      tab.content.remove();
    }
    tabs.clear();
    panel.classList.remove('has-open-resource');`,`    if (!active.resource?.tool && active.resource?.type !== 'handouts') activate(indexTab);
    for (const tab of tabs.values()) {
      if (tab.resource.tool) continue;
      if (tab.resource.type==='handouts') continue;
      tab.group.remove();
      tab.content.remove();
      tabs.delete(tab.key);
    }
    panel.classList.toggle('has-open-resource', tabs.size > 0);`);
  change('    if (!first) showPanel(false);','    if (!first && !tabs.size) showPanel(false);');
  change('  if (focus || narrow.matches) tab.button.focus();','  updateCount();\n  if (focus || narrow.matches) tab.button.focus();');
  change('const assistant = mountAssistant(host, {',`function updateCount() {
  const links = new Set([...resources.values()].map(r=>documentKey(r.url,location.origin) ?? r.url.href));
  for (const tab of tabs.values()) if (tab.resource.type==='handouts') links.add(tab.key);
  const count = links.size + Number(tabs.has('periodic-table'));
  toggle.querySelector('span').textContent = count ? String(count) : '';
}

host.bridgeDock = (tool, onRemove) => {
  const key = 'periodic-table';
  const tab = createTab(key, {title:'Periodic table', tool, onRemove, url:new URL('/study/periodic-table.html',location.href)});
  function reveal() {
    activate(tab);
    showPanel(true);
    tab.button.focus();
  }
  updateCount();
  reveal();
  return {
    reveal,
    visible: () => !panel.hidden && active === tab,
    remove() {
      closeResource(tab);
      if (narrow.matches || (!tabs.size && !resources.size)) closePanel();
    }
  };
};

const assistant = mountAssistant(host, {`);
  return source;
}
