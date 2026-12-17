const stages=[
  ['inspect','Checking image type','Check'],
  ['decode','Decoding image','Decode'],
  ['transcribe','Transcribing text','Read'],
  ['reply','Preparing a reply','Reply']
];

function span(name,text){
  const el=document.createElement('span');
  el.className='bridge-scan'+(name?'-'+name:'');
  if(text)el.textContent=text;
  return el;
}

function illustration(type,src){
  const art=span('art');
  art.setAttribute('aria-hidden','true');
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 80 80');
  svg.setAttribute('focusable','false');
  function path(d,fill,stroke,cls){
    const p=document.createElementNS(svg.namespaceURI,'path');
    p.setAttribute('d',d);
    p.setAttribute('fill',fill);
    if(stroke)p.setAttribute('stroke',stroke);
    if(cls)p.setAttribute('class',cls);
    svg.append(p);
  }
  // Folded sheet, image placeholder and three short lines of ink.
  path('M15 15Q15 10 20 10H48L60 22V63Q60 68 55 68H20Q15 68 15 63Z','#d0e0f7');
  path('M18 11Q18 6 23 6H49L62 19V60Q62 65 57 65H23Q18 65 18 60Z','white','#819fca');
  path('M49 6V15Q49 19 53 19H62Z','#d9e7ff','#819fca');
  path('M24 21H56V35H24Z','#d6e8ff');
  path('M24 35L33 26L39 32L46 25L56 35Z','#6ea4dd');
  path('M24 35L33 26L42 35Z','#34639f');
  path('M40 25a2 2 0 1 0 0 .01Z','#ffb95c');
  for(const [i,width] of [28,32,18].entries()){
    path('M24 '+(40+i*6)+'h'+width,'none','#5081bf','bridge-scan-ink');
  }
  path('M12 14H7V20M68 14H73V20M7 50V56H12M73 50V56H68','none','#316cba','bridge-scan-corners');
  art.append(svg);
  if(typeof src==='string'&&/^(?:blob:|data:image\/(?:png|jpe?g|webp|avif|gif|bmp|heic|heif|tiff?|apng);base64,)/i.test(src)){
    const image=document.createElement('img');
    image.alt='';
    image.decoding='async';
    image.addEventListener('error',()=>image.remove(),{once:true});
    image.src=src;
    art.append(image);
  }
  const badge=typeof type==='string'&&/^[A-Z0-9]{2,5}$/.test(type)?type:'Image';
  art.append(span('beam'),span('badge',badge));
  return art;
}

// The enclosing chat status announces stage changes. Keep its decorative
// artwork and frequent OCR percentage updates out of the live region.
export function createScan({type,src,reducedMotion}={}){
  const element=span('');
  if(reducedMotion)element.classList.add('bridge-scan-still');
  const copy=span('copy'),row=span('row'),title=span('title'),dots=span('dots');
  const percent=span('percent'),track=span('track');
  for(const el of [dots,percent,track])el.setAttribute('aria-hidden','true');
  dots.append(span('dot'),span('dot'),span('dot'));
  const labels=stages.map(([, ,label])=>span('step',label));
  track.append(...labels);
  row.append(title,dots,percent);
  copy.append(row,track);
  element.append(illustration(type,src),copy);
  let destroyed=false;
  function update(stage,progress){
    if(destroyed)return;
    const i=stages.findIndex(([key])=>key===stage);
    if(i<0)return;
    if(element.dataset.stage!==stage){
      element.dataset.stage=stage;
      labels.forEach((label,k)=>{label.dataset.state=k===i?'active':k<i?'done':'pending';});
    }
    const message=stage==='transcribe'&&progress===undefined?'Loading image reader':stages[i][1];
    if(title.textContent!==message)title.textContent=message;
    const value=stage==='transcribe'&&Number.isFinite(progress)&&progress>=0&&progress<=1
      ?Math.floor(progress*100)+'%':'';
    if(percent.textContent!==value)percent.textContent=value;
  }
  function destroy(){
    destroyed=true;
    element.remove();
    // The reader owns the blob URL and may still need it for the sent image.
    element.querySelector('img')?.removeAttribute('src');
  }
  update('inspect');
  return {element,update,destroy};
}
