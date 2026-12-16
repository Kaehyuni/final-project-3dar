// Keep navigation inside the existing resource tab strip. Only the site's own
// handout documents are eligible for the local PDF viewer.
export function handoutKind(url,origin){
  if(url.origin!==origin)return;
  if(/^\/handouts(?:\.html|\/)?$/.test(url.pathname))return 'directory';
  if(/^\/handouts\/(?:topics\/)?[\w.-]+\.pdf$/i.test(url.pathname))return 'pdf';
  if(/^\/study\/(?:guide|periodic-table)(?:\.html)?$/.test(url.pathname))return 'guide';
}

export function documentKey(url,origin){
  if(handoutKind(url,origin)!=='pdf')return;
  const key=new URL(url);
  // The catalog adds a cache version to the same link shared by the chat.
  key.searchParams.delete('v');
  return key.href;
}

export function handoutLink(link,origin){
  if(!link||link.hasAttribute('download'))return;
  const url=new URL(link.href);
  if(!handoutKind(url,origin))return;
  const label=link.textContent.replace(/\s*↗\s*$/,'').trim();
  const topic=link.closest('.resource-row')?.querySelector('h2')?.textContent.trim();
  const page=/^#page=(\d+)$/.exec(url.hash)?.[1];
  const title=topic&&page?'Packet p. '+page+' · '+topic:topic||label||'Handout';
  return {url,title,type:'handouts'};
}

export function connectHandouts(frame,open){
  // A catalog can be interactive long before its video and images finish
  // loading. Bind at the first parsed document, before allowing a tap.
  const wired=new WeakSet();
  frame.inert=true;
  function connect(){
    // A guide may navigate away. Do not read, modify or embed arbitrary
    // cross-origin content as though it came from the local catalog.
    const doc=frame.contentDocument;
    if(!doc||doc.URL==='about:blank'||doc.readyState==='loading')return false;
    if(wired.has(doc))return true;
    const kind=handoutKind(new URL(doc.URL),location.origin);
    if(kind!=='directory'&&kind!=='guide')return false;
    if(kind==='directory'){
      const style=doc.createElement('style');
      style.textContent=[
        'body>header,.video-banner,.site-nav,.independent-notice,body>footer,.browse-assist,',
        'main>.page-intro:first-child,.site-assistant,.site-assistant-toggle{display:none!important}',
        'body main{max-width:none;padding:0 1rem 1rem}',
        '#browse-handouts{padding-top:0}.browse-toolbar{top:0}',
        '.filter-row{display:flex;flex-wrap:wrap;gap:.5rem}.filter-row label{flex:1 1 10rem;min-width:0}',
        '.resource-row{display:block}.resource-row .actions{margin-top:.6rem}',
        '.resource-row .actions a{font-size:.84rem}',
        '.resource-row h2{font-size:1.04rem}',
        'details>.page-intro:has(#packet-heading){margin:0;padding:.75rem 0}',
        'main>details>summary{cursor:pointer;padding:.6rem 0;font-weight:600;font-size:.88rem}',
        '.resource-row p{font-size:.9rem}'
      ].join('');
      doc.head.append(style);
      // The catalog redraws its rows on every filter change. Keep the
      // standalone site's outbound arrows out of the embedded directory.
      const prepare=container=>{
        for(const link of container.querySelectorAll('a[href][target="_blank"]')){
          if(!handoutKind(new URL(link.href),location.origin))continue;
          link.dataset.sameTab='';
          link.removeAttribute('target');
          link.querySelector('.new-tab-note')?.remove();
          if(link.hasAttribute('aria-label'))link.setAttribute('aria-label',link.getAttribute('aria-label').replace(' (opens in a new tab)',''));
          link.textContent=link.textContent.replace(/\s*↗\s*$/,'');
          if(!link.hasAttribute('download'))link.title='Open in Resources';
        }
      };
      prepare(doc);
      const list=doc.getElementById('handout-list');
      if(list)new MutationObserver(()=>{
        prepare(list);
        const count=doc.getElementById('handout-count');
        if(count?.textContent==='1 handouts and study guides')count.textContent='1 result';
      }).observe(list,{childList:true});
      const packets=doc.getElementById('packet-heading')?.parentElement;
      if(packets){
        const details=doc.createElement('details'),summary=doc.createElement('summary');
        summary.textContent='Full course packets';
        packets.before(details);
        details.append(summary,packets);
      }
    }
    doc.addEventListener('click',event=>{
      if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
      const link=event.target.closest('a[href]');
      if(link?.hasAttribute('download')){
        link.removeAttribute('target');
        return;
      }
      const resource=handoutLink(link,location.origin);
      if(!resource)return;
      event.preventDefault();
      open(resource);
    },true);
    wired.add(doc);
    frame.inert=false;
    return true;
  }
  function observe(){
    if(frame.isConnected&&frame.inert&&!connect())requestAnimationFrame(observe);
  }
  frame.addEventListener('load',()=>{
    if(!connect()&&frame.contentDocument?.URL!=='about:blank')frame.inert=false;
  });
  requestAnimationFrame(observe);
}

const assets='/js/bridge-reader-assets/';
export function packetAlternative(items,url,origin){
  if(handoutKind(url,origin)!=='pdf'||!url.pathname.startsWith('/handouts/topics/'))return;
  const item=items.find(entry=>entry.guideUrl===url.pathname);
  if(!item?.packetUrl)return;
  const packet=new URL(item.packetUrl,url);
  if(packet.origin!==url.origin||packet.pathname!=='/handouts/biobridge-course-reference.pdf'||
      !/^#page=[1-9]\d*$/.test(packet.hash))return;
  return packet;
}

function node(tag,text){
  const el=document.createElement(tag);
  if(text)el.textContent=text;
  return el;
}

export function mountHandout(tab){
  const {resource,content,original}=tab;
  const heading=content.querySelector('h3');
  const head=heading.parentElement;
  head.classList.add('bridge-pdf-head');
  heading.textContent=resource.title.replace(/\s*↗\s*$/,'');
  original.removeAttribute('target');
  original.download='';
  original.textContent='Download PDF';
  const controls=node('div'),status=node('p'),view=node('div'),canvas=node('canvas');
  controls.className='bridge-pdf-controls';
  view.className='bridge-pdf-view';
  view.tabIndex=0;
  view.setAttribute('role','region');
  view.setAttribute('aria-label',heading.textContent);
  status.className='bridge-pdf-status';
  status.setAttribute('role','status');
  const pageText=node('p');
  pageText.className='bridge-pdf-accessible';
  canvas.setAttribute('aria-hidden','true');
  view.append(canvas,pageText);
  content.append(controls,status,view);
  let task,doc,painting,disposed=false,serial=0,position=1,zoom=1,lastWidth=0;
  const control=(text,title,fn)=>{
    const btn=node('button',text);
    btn.type='button';
    btn.title=title;
    btn.setAttribute('aria-label',title);
    btn.addEventListener('click',fn);
    controls.append(btn);
    return btn;
  };
  const previous=control('‹','Previous page',()=>turn(-1));
  const counter=node('span');
  counter.setAttribute('aria-live','polite');
  controls.append(counter);
  const next=control('›','Next page',()=>turn(1));
  const smaller=control('−','Zoom out',()=>scale(zoom-.25));
  const fit=control('Fit','Fit to width',()=>scale(1));
  const larger=control('+','Zoom in',()=>scale(zoom+.25));
  function update(){
    previous.disabled=position<=1;
    next.disabled=position>=doc.numPages;
    counter.textContent=position+' / '+doc.numPages;
    smaller.disabled=zoom<=1;
    larger.disabled=zoom>=3;
    fit.textContent=zoom===1?'Fit':Math.round(100*zoom)+'%';
  }
  function scale(value){
    zoom=Math.max(1,Math.min(3,value));
    update();
    draw();
  }
  function turn(offset){
    if(!doc||position+offset<1||position+offset>doc.numPages)return;
    position+=offset;
    view.scrollTo(0,0);
    update();
    draw();
  }
  function message(text){
    status.hidden=!text;
    status.textContent=text;
  }
  async function draw(){
    if(!doc||disposed||!view.clientWidth)return;
    const id=++serial;
    const current=()=>!disposed&&id===serial;
    painting?.cancel();
    const width=(lastWidth=view.clientWidth)-16;
    try{
      const page=await doc.getPage(position);
      if(!current())return;
      const unit=page.getViewport({scale:1});
      const target=Math.max(100,width)*zoom;
      const ratio=Math.min(2.5,Math.max(devicePixelRatio,1.5),Math.sqrt(6000000*unit.width/unit.height)/target);
      const viewport=page.getViewport({scale:target*ratio/unit.width});
      canvas.width=Math.ceil(viewport.width);
      canvas.height=Math.ceil(viewport.height);
      canvas.style.width=target+'px';
      pageText.textContent='';
      painting=page.render({canvasContext:canvas.getContext('2d'),viewport});
      await painting.promise;
      if(!current())return;
      message('');
      const data=await page.getTextContent();
      if(current())pageText.textContent=data.items.map(i=>i.str).join(' ');
    }catch(error){
      if(current()&&error.name!=='RenderingCancelledException')message('This page could not be shown. Try another page or download the PDF.');
    }
  }
  const observer=new ResizeObserver(()=>{
    if(view.clientWidth&&lastWidth!==view.clientWidth)draw();
  });
  observer.observe(view);
  const abort=new AbortController();
  resource.onRemove=()=>{
    disposed=true;
    abort.abort();
    observer.disconnect();
    painting?.cancel();
    task?.destroy().catch(()=>{});
    canvas.width=canvas.height=0;
  };
  async function load(){
    controls.hidden=true;
    message('Loading handout…');
    const pdf=await import('/js/bridge-reader-assets/pdf.mjs');
    if(disposed)return;
    pdf.GlobalWorkerOptions.workerSrc=assets+'pdf.worker.mjs';
    async function read(url){
      task=pdf.getDocument({url:url.href.split('#')[0],isEvalSupported:false,enableXfa:false,useWasm:false,
        standardFontDataUrl:assets+'standard_fonts/',cMapUrl:assets+'cmaps/',cMapPacked:true,iccUrl:assets+'iccs/'});
      const result=await task.promise;
      if(disposed)return;
      doc=result;
      const requested=Number(new URLSearchParams(url.hash.slice(1)).get('page'));
      if(requested>result.numPages||!Number.isInteger(requested)||requested<0)throw Error('Invalid packet page');
      position=requested||1;
      update();
      controls.hidden=false;
      draw();
    }
    try{
      await read(resource.url);
    }catch(error){
      if(disposed||!resource.url.pathname.startsWith('/handouts/topics/'))throw error;
      // A standalone sheet may be unavailable. Use only its catalogued
      // reference page, never an inferred page number or adjacent sheet.
      await task?.destroy().catch(()=>{});
      const response=await fetch('/data/handout-library.json',{signal:abort.signal});
      const packet=packetAlternative((await response.json()).items,resource.url,location.origin);
      if(!packet||disposed)throw error;
      original.href=packet.href;
      original.textContent='Download packet';
      heading.textContent+=' · Course packet';
      await read(packet);
    }
  }
  load().catch(()=>{
    if(!disposed)message('This handout could not load. Check your connection or try downloading the PDF.');
  });
}
