// Only the calculator's own text goes into the local image. Keep both the PNG
// and the exact strings so a student can see what was attached without OCR.
export function calculatorFile({expression,result}){
  const canvas=document.createElement('canvas');
  const context=canvas.getContext('2d');
  const font='500 54px ui-monospace, monospace';
  context.font=font;
  const rows=[['Expression',expression]];
  if(result)rows.push(['Display',result]);
  let width=600,height=0;
  for(const row of rows){
    const lines=[];
    let line='';
    for(const char of row[1]){
      if(context.measureText(line+char).width>1100){
        lines.push(line);
        line='';
      }
      line+=char;
    }
    lines.push(line);
    row[1]=lines;
    for(const text of lines)width=Math.max(width,Math.ceil(context.measureText(text).width));
    height+=104+lines.length*68;
  }
  // Avoid creating an oversized canvas for extremely long exact fractions.
  if(height>3000)throw Error('Display too long for one attachment.');
  canvas.width=width+96;
  canvas.height=height;
  try{
    let y=0;
    for(const [label,lines] of rows){
      context.fillStyle=y?'#eef5ff':'white';
      context.fillRect(0,y,canvas.width,104+lines.length*68);
      context.fillStyle='#446284';
      context.font='600 30px system-ui, sans-serif';
      context.fillText(label,48,y+56);
      context.fillStyle='#102f59';
      context.font=font;
      y+=62;
      for(const line of lines){
        y+=68;
        context.fillText(line,48,y);
      }
      y+=42;
    }
    // Finish capturing before the next event. A late toBlob callback could
    // replace a newer photo or land in a different chat after a reset.
    const data=canvas.toDataURL('image/png').split(',')[1];
    if(!data)throw Error('Snapshot unavailable.');
    const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
    return new File([bytes],'calculator.png',{type:'image/png'});
  }finally{canvas.width=canvas.height=0;}
}

const icons={
  file:'M20 11 10.6 20.4a5.3 5.3 0 0 1-7.5-7.5L13 3a3.5 3.5 0 0 1 5 5l-9.9 9.9a1.8 1.8 0 0 1-2.5-2.5l8.8-8.8',
  camera:'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  calculator:'M5 2h14v20H5z M8 6h8v3H8z M9 13h.1m3 0h.1m3 0h.1M9 17h.1m3 0h.1m3 0h.1'
};

export function mountAttachments({form,picker,file,readFile}){
  const camera=document.createElement('input');
  camera.id='bridge-reader-camera';
  camera.type='file';
  camera.hidden=true;
  camera.accept='image/*';
  camera.setAttribute('capture','environment');
  camera.addEventListener('change',()=>{
    const photo=camera.files?.[0];
    camera.value='';
    if(photo&&!picker.disabled)void readFile(photo);
  });
  file.after(camera);
  form.bridgeAttachCalculation=snapshot=>{
    if(picker.disabled)return false;
    const image=calculatorFile(snapshot);
    void readFile(image,snapshot);
    form.querySelector('.bridge-attachment-tile')?.focus({preventScroll:true});
    return true;
  };

  // The scrolling composer clips its children. Anchor the menu in the
  // visual viewport instead, including when a phone keyboard slides away.
  const menu=document.createElement('div');
  menu.id='bridge-attach-menu';
  menu.hidden=true;
  menu.setAttribute('role','menu');
  menu.setAttribute('aria-label','Attachments');
  picker.setAttribute('aria-controls',menu.id);
  picker.setAttribute('aria-haspopup','menu');
  picker.setAttribute('aria-expanded','false');
  document.body.append(menu);
  const viewport=window.visualViewport;
  function place(){
    if(menu.hidden)return;
    const view=viewport||{width:innerWidth,height:innerHeight,offsetLeft:0,offsetTop:0};
    const anchor=picker.getBoundingClientRect();
    const gap=8;
    const above=anchor.top-view.offsetTop-2*gap;
    const below=view.height+view.offsetTop-anchor.bottom-2*gap;
    menu.style.maxWidth=Math.max(0,view.width-2*gap)+'px';
    menu.style.maxHeight=Math.max(0,above,below)+'px';
    const box=menu.getBoundingClientRect();
    const left=Math.min(anchor.left,view.offsetLeft+view.width-gap-box.width);
    menu.style.left=Math.max(view.offsetLeft+gap,left)+'px';
    const top=above>=box.height||above>=below?anchor.top-gap-box.height:anchor.bottom+gap;
    menu.style.top=Math.max(view.offsetTop+gap,Math.min(top,view.offsetTop+view.height-box.height-gap))+'px';
  }
  function close(returnFocus=false){
    menu.hidden=true;
    picker.setAttribute('aria-expanded','false');
    if(returnFocus)picker.focus({preventScroll:true});
  }
  function open(last=false){
    if(picker.disabled)return;
    menu.hidden=false;
    picker.setAttribute('aria-expanded','true');
    place();
    (last?menu.lastElementChild:menu.firstElementChild).focus({preventScroll:true});
  }
  function option(icon,label,hint,action){
    const item=document.createElement('button');
    item.type='button';
    item.tabIndex=-1;
    item.setAttribute('role','menuitem');
    item.setAttribute('aria-label',label);
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',icons[icon]);
    svg.append(path);
    const description=document.createElement('small');
    description.textContent=hint;
    item.append(svg,label,description);
    item.addEventListener('click',()=>{
      close(true);
      if(!picker.disabled)action();
    });
    menu.append(item);
  }
  option('file','Attach files','Photos, PDFs or Word documents',()=>file.click());
  option('camera','Use camera','Take a photo of your work',()=>camera.click());
  option('calculator','Attach calculator','Include your current calculation',()=>document.getElementById('bridge-calc-attach')?.click());
  new MutationObserver(()=>{
    if(picker.disabled)close();
    const attach=document.getElementById('bridge-calc-attach');
    if(attach)attach.disabled=picker.disabled;
  }).observe(picker,{attributeFilter:['disabled']});
  picker.addEventListener('click',()=>menu.hidden?open():close(true));
  picker.addEventListener('keydown',e=>{
    if(!['ArrowDown','ArrowUp'].includes(e.key))return;
    e.preventDefault();
    open(e.key==='ArrowUp');
  });
  menu.addEventListener('keydown',e=>{
    if(e.key==='Tab'){close(true);return;}
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);return;}
    const items=[...menu.children],i=items.indexOf(e.target);
    const next={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:items.length-1}[e.key];
    if(next===undefined)return;
    e.preventDefault();
    items[(next+items.length)%items.length].focus();
  });
  function outside(e){
    if(!menu.hidden&&!menu.contains(e.target)&&!picker.contains(e.target))close();
  }
  document.addEventListener('pointerdown',outside,true);
  document.addEventListener('focusin',outside,true);
  window.addEventListener('resize',place);
  viewport?.addEventListener('resize',place);
  viewport?.addEventListener('scroll',place);
  form.addEventListener('scroll',place);
}
