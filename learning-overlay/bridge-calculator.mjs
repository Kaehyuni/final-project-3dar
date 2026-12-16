// Keep the panel inside the visible viewport, including while the keyboard
// is open or the page is zoomed. A null position docks it at the upper right.
export function calculatorPosition(view,box,position,top){
  const gap=view.width<600?6:12;
  const x=view.offsetLeft+gap,y=view.offsetTop+gap;
  const right=view.offsetLeft+view.width-gap-box.width;
  const bottom=view.offsetTop+view.height-gap-box.height;
  return {x:Math.max(x,Math.min(position?.x??right,right)),
          y:Math.max(y,Math.min(position?.y??top+gap,bottom))};
}

export function movable(panel,grip,form,startLeft=false){
  panel.classList.add('bridge-floating');
  const foreground=()=>{
    for(const tool of document.querySelectorAll('.bridge-floating'))tool.classList.toggle('bridge-front',tool===panel);
  };
  panel.addEventListener('pointerdown',foreground);
  panel.addEventListener('focusin',foreground);
  const viewport=window.visualViewport;
  const bar=document.querySelector('.workspace-bar');
  let position=null,drag=null;
  function place(){
    if(panel.hidden)return;
    const view=viewport||{width:innerWidth,height:innerHeight,offsetLeft:0,offsetTop:0};
    const gap=view.width<600?6:12;
    const top=Math.max(bar?.getBoundingClientRect().bottom||0,view.offsetTop);
    const available=form.getBoundingClientRect().top-top-2*gap;
    const limit=view.width<=600?Math.max(210,view.height*.46):view.height;
    panel.style.maxWidth=Math.max(0,view.width-2*gap)+'px';
    panel.style.maxHeight=Math.min(limit,view.height-2*gap,Math.max(220,available))+'px';
    const {x,y}=calculatorPosition(view,panel.getBoundingClientRect(),position??(startLeft?{x:view.offsetLeft+gap}:null),top);
    panel.style.left=x+'px';
    panel.style.top=y+'px';
  }
  grip.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary)return;
    const rect=panel.getBoundingClientRect();
    drag={id:e.pointerId,x:e.clientX-rect.left,y:e.clientY-rect.top};
    grip.setPointerCapture(e.pointerId);
  });
  grip.addEventListener('pointermove',e=>{
    if(e.pointerId!==drag?.id)return;
    position={x:e.clientX-drag.x,y:e.clientY-drag.y};
    place();
  });
  grip.addEventListener('lostpointercapture',()=>{drag=null;});
  grip.addEventListener('keydown',e=>{
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(e.key!=='Home'&&!delta)return;
    e.preventDefault();
    const step=e.shiftKey?48:12,rect=panel.getBoundingClientRect();
    position=delta?{x:rect.left+delta[0]*step,y:rect.top+delta[1]*step}:null;
    place();
  });
  // Layout writes inside a ResizeObserver callback can trigger another
  // notification during the same frame, especially as WebKit resizes forms.
  let frame;
  function schedule(){
    if(panel.hidden||frame)return;
    frame=requestAnimationFrame(()=>{frame=null;place();});
  }
  window.addEventListener('resize',schedule);
  viewport?.addEventListener('resize',schedule);
  viewport?.addEventListener('scroll',schedule);
  const resize=new ResizeObserver(schedule);
  resize.observe(panel);
  resize.observe(form);
  return place;
}

const keyValues=['7','8','9','÷','(','4','5','6','×',')','1','2','3','−','x','0','.','^','+','=','√','log','π','%','Clear'];
const inserts={'÷':'/','×':'*','−':'-','√':'sqrt(','log':'log(','π':'pi'};
const modes=[['calculate','Calculate'],['solve','Solve for x or y'],['simplify','Simplify'],['graph','Graph']];

export function calculatorSnapshot(value,display){
  const expression=value.trim();
  if(!expression)return null;
  return {expression,result:display?.expression===expression?display.result:''};
}

// These modules ship with the existing chat app. Load them from the same
// location as BridgeAssist, without requiring its release bundle in Node.
async function controls(container){
  const [{answerFormats,mathInput,mathRequest},{addMathResult},composer,{node}]=await Promise.all([
    import('./math-engine.js'),import('./calculator-ui.js'),import('./math-composer.mjs?v=math-chat-1'),import('./interactive-ui.js')
  ]);
  const input=node('input',undefined,{id:'bridge-calc-expression',type:'text',maxlength:'240',required:'',
    autocomplete:'off',autocapitalize:'off',spellcheck:'false',placeholder:'Try 2x + 3 = 11'});
  const preview=node('div',undefined,{class:'calculator-preview',role:'math','aria-label':'Expression preview',hidden:''});
  const settings=node('div',undefined,{class:'bridge-calc-options'});
  function dropdown(id,label,options){
    const select=node('select',undefined,{id});
    for(const [value,text] of options)select.add(new Option(text,value));
    const wrap=node('label',label);
    wrap.append(select);settings.append(wrap);
    return select;
  }
  const mode=dropdown('bridge-calc-mode','Operation',modes);
  const format=dropdown('bridge-calc-format','Answer format',answerFormats);
  const result=node('div',undefined,{id:'bridge-calc-result','aria-live':'polite'});
  const keys=node('div',undefined,{class:'calculator-keys'});
  const run=node('button','Calculate',{type:'submit'});
  const expression=node('label','Math expression');
  expression.append(input);
  container.replaceChildren(expression,preview,settings,run,result,keys);
  let current,display;
  function edit(){
    current=null;
    display=null;
    result.replaceChildren();
    input.removeAttribute('aria-invalid');
    preview.replaceChildren();
    preview.hidden=!composer.hasComposerMath(input.value);
    if(!preview.hidden)composer.renderComposerMath(preview,input.value.replaceAll('*','×'));
  }
  input.addEventListener('input',edit);
  mode.addEventListener('change',edit);
  for(const text of keyValues){
    const key=node('button',text,{type:'button'});
    if(text==='^')key.setAttribute('aria-label','Exponent (^)');
    key.addEventListener('mousedown',e=>e.preventDefault());
    key.addEventListener('click',()=>{
      const value=inserts[text]??text;
      if(text==='Clear')input.value='';
      else if(input.value.length-input.selectionEnd+input.selectionStart+value.length<=input.maxLength){
        input.setRangeText(value,input.selectionStart,input.selectionEnd,'end');
      }else return;
      input.dispatchEvent(new Event('input',{bubbles:true}));
      if(!matchMedia('(pointer:coarse)').matches)input.focus({preventScroll:true});
    });
    keys.append(key);
  }
  function render(){
    if(!current)return;
    result.replaceChildren();
    // Use one format selector for the input and its live result.
    const {formatAnswer,...answer}=current;
    if(formatAnswer)answer.answer=formatAnswer(format.value);
    addMathResult(result,answer);
    // Keep the text before typesetting. Reading the DOM back would turn
    // superscripts into ordinary digits and lose the ^ in scientific notation.
    display={expression:input.value.trim(),result:answer.answer};
  }
  format.addEventListener('change',render);
  container.addEventListener('submit',e=>{
    e.preventDefault();
    const raw=input.value.trim();
    try{
      if(!raw)throw Error('Enter an expression first.');
      const candidate=composer.chatMathRequest(raw,mathRequest)?.candidate??raw;
      current=composer.calculateChatMath(candidate,mode.value,mathInput);
      const root=current.valueAt||mode.value==='solve'?null:composer.simplifiedSquareRoot(candidate);
      if(root)current.steps=root.exact===current.answer?root.steps:[...root.steps,root.exact+' ≈ '+current.answer+'.'];
      input.removeAttribute('aria-invalid');
      render();
    }catch(error){
      current=null;
      display=null;
      input.setAttribute('aria-invalid','true');
      result.replaceChildren(node('p',error.message,{role:'alert'}));
    }
    // Scroll only the panel, never the chat or the page behind it.
    const overflow=result.getBoundingClientRect().top-container.getBoundingClientRect().bottom;
    if(overflow>-60)container.scrollTop+=overflow+60;
  });
  return {input,snapshot:()=>calculatorSnapshot(input.value,display)};
}

export function mountCalculator(host,form){
  const opener=form.querySelector('.open-calculator');
  if(!opener||!host.contains(opener)||document.getElementById('bridge-calculator'))return;
  const panel=document.createElement('section');
  panel.id='bridge-calculator';
  panel.setAttribute('aria-label','BridgeAssist calculator');
  panel.hidden=true;
  const head=document.createElement('div');
  head.className='calculator-head';
  function button(text,label){
    const el=document.createElement('button');
    el.type='button';el.textContent=text;
    el.setAttribute('aria-label',label);el.title=label;
    head.append(el);return el;
  }
  const grip=button('Calculator','Move calculator');
  grip.className='bridge-calc-grip';
  grip.title='Drag to move. Use arrow keys to move or Home to dock.';
  grip.setAttribute('aria-description',grip.title);
  const attach=button('Attach to chat','Attach to chat');
  attach.id='bridge-calc-attach';
  const minimize=button('−','Minimize calculator');
  const close=button('×','Close calculator');
  const body=document.createElement('form');
  body.id='bridge-calc-body';
  minimize.setAttribute('aria-controls',body.id);
  opener.setAttribute('aria-controls',panel.id);
  opener.setAttribute('aria-expanded','false');
  const note=document.createElement('p');
  note.id='bridge-calc-note';
  note.setAttribute('role','status');
  panel.append(head,note,body);
  document.body.append(panel);
  const place=movable(panel,grip,form);
  function collapse(value){
    body.hidden=value;
    panel.classList.toggle('minimized',value);
    minimize.textContent=value?'+':'−';
    minimize.title=value?'Restore calculator':'Minimize calculator';
    minimize.setAttribute('aria-label',minimize.title);
    minimize.setAttribute('aria-expanded',String(!value));
    place();
  }
  function hide(){
    panel.hidden=true;
    opener.setAttribute('aria-expanded','false');
    opener.focus({preventScroll:true});
  }
  close.addEventListener('click',hide);
  minimize.addEventListener('click',()=>collapse(!body.hidden));
  panel.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();hide();}
  });
  let ready,fields;
  async function open(hint=''){
    note.textContent=hint;
    panel.hidden=false;
    opener.setAttribute('aria-expanded','true');
    collapse(false);
    try{
      ready??=controls(body);
      fields=await ready;
      if(panel.hidden||body.hidden)return;
      if(hint)body.scrollTop=0;
      place();
      (matchMedia('(pointer:coarse)').matches?grip:fields.input).focus({preventScroll:true});
    }catch{
      ready=null;
      body.textContent='The calculator could not load. Close it and try again.';
    }
  }
  // The old listener on this button opens a modal and submits to chat.
  // Intercept only this launch action, before its bubbling listener.
  opener.addEventListener('click',e=>{
    e.preventDefault();e.stopImmediatePropagation();
    open();
  },true);
  body.addEventListener('input',()=>{note.textContent='';});
  attach.addEventListener('click',()=>{
    const snapshot=fields?.snapshot();
    if(!snapshot){
      open('Enter a calculation, then choose Attach to chat. You can include a result by pressing Calculate first.');
      return;
    }
    try{
      if(!form.bridgeAttachCalculation(snapshot))return;
      note.textContent='';
      if(!panel.hidden&&matchMedia('(max-width:600px)').matches)collapse(true);
    }catch{
      open('Could not attach this calculation. Try a shorter expression or paste it in the chat.');
    }
  });
  form.querySelector('.clear-chat')?.addEventListener('click',()=>{
    if(fields){
      fields.input.value='';
      fields.input.dispatchEvent(new Event('input',{bubbles:true}));
    }
  });
}
