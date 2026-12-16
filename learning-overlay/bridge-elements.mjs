import {loadElements} from './bridge-element-data.mjs';

// Both detached rows start under group 4. Their columns are for layout only,
// never a group assignment for elements whose group is absent in the source.
export function elementPosition({z,period,group}){
  if(z>=57&&z<=71)return {row:8,col:4+z-57};
  if(z>=89&&z<=103)return {row:9,col:4+z-89};
  return {row:period,col:group};
}

export function findElement(elements,value){
  const query=value.trim().toLowerCase();
  if(!query)return null;
  if(/^#?\d+$/.test(query))return elements.find(e=>e.z===Number(query.replace('#','')))||null;
  return elements.find(e=>e.symbol.toLowerCase()===query)
    ||elements.find(e=>e.name.toLowerCase()===query)
    ||elements.find(e=>e.name.toLowerCase().startsWith(query))||null;
}

export function moveElement(elements,current,key,list=false,ctrl=false){
  if(ctrl&&key==='Home')return elements[0];
  if(ctrl&&key==='End')return elements.at(-1);
  const {row,col}=elementPosition(current);
  const horizontal=key==='ArrowLeft'||key==='ArrowRight';
  const track=elements.filter(item=>{
    const p=elementPosition(item);
    return list||((horizontal||key==='Home'||key==='End')?p.row===row:p.col===col);
  });
  // Atomic-number order and vertical order differ in the detached rows.
  if(!list&&!horizontal)track.sort((a,b)=>elementPosition(a).row-elementPosition(b).row);
  if(key==='Home')return track[0];
  if(key==='End')return track.at(-1);
  const step=key==='ArrowUp'||key==='ArrowLeft'?-1:1;
  return track[track.indexOf(current)+step]||current;
}

function node(tag,cls,text){
  const el=document.createElement(tag);
  el.className=cls;
  if(text!==undefined)el.textContent=text;
  if(tag==='button')el.type='button';
  return el;
}

function familyName(family){
  const wording=family==='post-transition-metal'?'post-transition metal':family.replaceAll('-',' ');
  return wording[0].toUpperCase()+wording.slice(1);
}

function detailFor(element){
  const tile=node('span','be-symbol');
  tile.dataset.family=element.family;
  const number=node('small','','#'+element.z);
  number.title='Atomic number '+element.z;
  number.setAttribute('aria-label',number.title);
  tile.append(number,node('strong','',element.symbol));
  const identity=node('span','be-identity');
  identity.append(node('strong','',element.name),node('span','',familyName(element.family)));
  const mass=node('span','bridge-element-mass');
  if(element.mass==='—')mass.append(node('span','','No standard atomic weight'));
  else mass.append(node('span','','Average mass'),node('strong','',element.mass+' u'));
  mass.append(node('small','','CIAAW 2024'));
  return [tile,identity,mass];
}

// Scroll only the periodic table, even when mounted inside a scrollable
// resource pane. Keep the sticky period and group labels clear of the tile.
function reveal(scroller,tile,selected,list,center=false){
  const frame=scroller.getBoundingClientRect();
  const box=tile.getBoundingClientRect();
  if(!box.width||!frame.width)return;
  const x=box.left-frame.left,y=box.top-frame.top;
  // Snap to a whole number of cells so the leading edge of an adjacent
  // group cannot peek out from beneath the sticky row numbers.
  const offset=(size,cell,start)=>start+Math.max(0,Math.round((size-start-cell)/2/(cell+3)))*(cell+3);
  if(!list&&(center||x<24||x+box.width>scroller.clientWidth-4))
    scroller.scrollLeft+=x-offset(scroller.clientWidth,box.width,29);
  if(center||y<(list?2:20)||y+box.height>scroller.clientHeight-4){
    const {row,col}=elementPosition(selected);
    // In the transition-metal block, three empty rows precede period 4.
    // Prefer showing the filled rows under the sticky heading after search.
    const desired=offset(scroller.clientHeight,box.height,list?5:21);
    const top=!list&&col>=3&&col<=12&&row>=4?Math.min(desired,21+(row-4)*(box.height+3)):desired;
    scroller.scrollTop+=y-top;
  }
}

function table(root,elements){
  const top=node('div','be-toolbar');
  const tools=node('div','be-tools');
  const input=node('input','be-search');
  input.type='search';
  input.placeholder='Name, symbol or #';
  input.autocomplete='off';
  input.spellcheck=false;
  input.enterKeyHint='search';
  input.setAttribute('aria-label','Find an element by name, symbol or atomic number');
  const toggle=node('button','bridge-element-view','List');
  tools.append(input,toggle);
  const detail=node('div','bridge-element-detail');
  detail.setAttribute('role','status');
  detail.setAttribute('aria-atomic','true');
  top.append(tools,detail);

  const scroll=node('div','be-scroll');
  const grid=node('div','be-grid');
  grid.setAttribute('role','group');
  grid.setAttribute('aria-label','Elements. Use arrow keys to explore, Home and End to move across a row.');
  scroll.append(grid);
  let active,selected,list=false;
  const tiles=new Map();
  function select(element,focus=false,center=false){
    if(active){
      active.tabIndex=-1;
      active.setAttribute('aria-pressed','false');
    }
    selected=element;
    active=tiles.get(element.z);
    active.tabIndex=0;
    active.setAttribute('aria-pressed','true');
    detail.replaceChildren(...detailFor(element));
    if(focus)active.focus({preventScroll:true});
    reveal(scroll,active,selected,list,center);
  }
  function place(el,row,col){
    el.style.gridRow=row+1+(row>=8?1:0);
    el.style.gridColumn=col+1;
    grid.append(el);
  }
  place(node('span','be-corner'),0,0);
  for(let g=1;g<=18;g++)place(node('span','be-group',g),0,g);
  for(let p=1;p<=7;p++)place(node('span','be-period',p),p,0);
  const legend=node('div','be-legend');
  for(const family of new Set(elements.map(e=>e.family))){
    const key=node('span','',familyName(family));
    key.dataset.family=family;
    legend.append(key);
  }
  grid.append(legend);
  for(const [row,first,last] of [[6,57,71],[7,89,103]]){
    const destination=elements.find(e=>e.z===first);
    const jump=node('button','be-series',first+'–'+last);
    jump.dataset.family=destination.family;
    jump.setAttribute('aria-label','Go to '+familyName(destination.family).toLowerCase()+' series');
    jump.addEventListener('click',()=>{input.value='';select(destination,true);});
    place(jump,row,3);
    const label=node('span','be-series-name',familyName(destination.family)+'s');
    label.style.gridRow=row+4;
    grid.append(label);
    const period=node('span','be-period be-detached',row);
    period.title=label.textContent;
    place(period,row+2,0);
  }
  for(const item of elements){
    const {z,symbol,name,family,period,group,mass}=item;
    const tile=node('button','bridge-element');
    tile.dataset.z=z;
    tile.dataset.family=family;
    tile.setAttribute('aria-pressed','false');
    tile.setAttribute('aria-label',name+', '+symbol+', atomic number '+z+', period '+period+(group?', group '+group:''));
    tile.title=name+' · '+familyName(family);
    tile.tabIndex=-1;
    const caption=node('span','be-name',name);
    caption.append(node('small','',familyName(family)));
    tile.append(node('span','be-number',z),node('strong','',symbol),caption,node('span','be-mass',mass==='—'?'—':mass+' u'));
    tile.addEventListener('click',()=>{input.value='';select(item);});
    const {row,col}=elementPosition(item);
    place(tile,row,col);
    tiles.set(z,tile);
  }
  grid.addEventListener('keydown',event=>{
    if(event.target!==active||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
    event.preventDefault();
    event.stopPropagation();
    input.value='';
    select(moveElement(elements,selected,event.key,list,event.ctrlKey||event.metaKey),true);
  });
  function search(focus){
    const result=findElement(elements,input.value);
    if(!input.value.trim())detail.replaceChildren(...detailFor(selected));
    else if(result)select(result,focus,true);
    else detail.replaceChildren(node('span','be-empty','No match. Try Fe, iron or 26.'));
  }
  input.addEventListener('input',()=>search(false));
  input.addEventListener('keydown',event=>{
    if(event.isComposing)return;
    if(event.key==='Enter'){
      event.preventDefault();
      search(true);
    }else if(event.key==='Escape'&&input.value){
      event.preventDefault();
      event.stopPropagation();
      input.value='';
      search(false);
    }
  });
  toggle.addEventListener('click',()=>{
    list=!list;
    scroll.classList.toggle('be-list',list);
    toggle.textContent=list?'Table':'List';
    scroll.scrollLeft=0;
    scroll.scrollTop=0;
    input.value='';
    select(selected);
  });
  root.replaceChildren(top,scroll);
  select(elements[0]);
  // When docking or rotating the device the selected tile may move out of view.
  if(typeof ResizeObserver!=='undefined'){
    const observer=new ResizeObserver(()=>reveal(scroll,active,selected,list));
    observer.observe(scroll);
  }
  return z=>{
    const item=elements.find(e=>e.z===Number(z));
    if(!item)return false;
    input.value='';
    select(item,true,true);
    return true;
  };
}

export async function mountElements(root){
  root.classList.add('bridge-elements');
  let focus;
  async function draw(){
    root.replaceChildren(node('div','be-message','Loading elements…'));
    try{focus=table(root,await loadElements());}
    catch{
      const message=node('div','be-message','The table couldn’t load. ');
      const retry=node('button','bridge-element-view','Retry');
      retry.addEventListener('click',draw);
      message.append(retry);
      root.replaceChildren(message);
    }
  }
  await draw();
  return z=>focus?.(z)??false;
}
