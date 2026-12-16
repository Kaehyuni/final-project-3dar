import {movable} from './bridge-calculator.mjs';
import {mountElements} from './bridge-elements.mjs';

function control(text,label=text){
  const button=document.createElement('button');
  button.type='button';
  button.textContent=text;
  button.title=label;
  button.setAttribute('aria-label',label);
  return button;
}

export function mountPeriodic(host,form){
  const calculator=form.querySelector('.open-calculator');
  if(!calculator||form.querySelector('.open-periodic'))return;
  const opener=control('','Periodic table');
  opener.className='open-periodic';
  const full=document.createElement('span'),short=document.createElement('span');
  full.textContent='Periodic table';
  short.textContent='Table';
  opener.append(full,short);
  calculator.after(opener);
  const panel=document.createElement('section');
  panel.id='bridge-periodic';
  panel.hidden=true;
  panel.setAttribute('aria-label','Periodic table');
  const head=document.createElement('div');
  head.className='bridge-periodic-head';
  const grip=control('Periodic table','Move periodic table');
  grip.title='Drag or use arrow keys to move. Home resets the position.';
  grip.className='bridge-periodic-grip';
  const pin=control('Dock','Dock periodic table in Resources');
  pin.hidden=!host.bridgeDock;
  const close=control('×','Close periodic table');
  head.append(grip,pin,close);
  const table=document.createElement('div');
  table.className='bridge-elements';
  panel.append(head,table);
  document.body.append(panel);
  const place=movable(panel,grip,form,true);
  const dock=document.createElement('div');
  dock.className='bridge-periodic-dock';
  const detach=control('Float table','Float table outside Resources');
  dock.append(detach);
  let tab,ready;

  function update(){
    opener.setAttribute('aria-expanded',String(tab?tab.visible():!panel.hidden));
    opener.setAttribute('aria-controls',tab?'workspace-materials':panel.id);
  }
  function show(){
    if(tab)tab.reveal();
    else{
      panel.hidden=false;
      ready??=mountElements(table);
      place();
      grip.focus({preventScroll:true});
    }
    update();
  }
  form.showElement=async z=>{
    show();
    const focus=await ready;
    focus?.(z);
  };
  function hide(){
    if(tab)tab.remove();
    panel.hidden=true;
    update();
    opener.focus({preventScroll:true});
  }
  function restore(){
    tab=null;
    panel.append(table);
    update();
  }
  opener.addEventListener('click',()=> (tab?tab.visible():!panel.hidden)?hide():show());
  close.addEventListener('click',hide);
  panel.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!e.defaultPrevented){e.preventDefault();e.stopPropagation();hide();}
  });
  pin.addEventListener('click',()=>{
    panel.hidden=true;
    dock.append(table);
    tab=host.bridgeDock(dock,restore);
    update();
  });
  detach.addEventListener('click',()=>{
    tab.remove();
    show();
  });
  const resources=document.getElementById('workspace-materials');
  if(resources)new MutationObserver(update).observe(resources,{subtree:true,attributes:true,attributeFilter:['hidden']});
  update();
}
