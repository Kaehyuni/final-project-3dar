// Keep a plain textarea so the exact symbols also survive copying, editing,
// draft saves, transcript downloads, and the question-matching pipeline.
const plain='0123456789+-';
const scripts={sub:'₀₁₂₃₄₅₆₇₈₉₊₋',sup:'⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻'};

export function scriptText(value,mode){
  if(!value||!scripts[mode])return null;
  let result='';
  for(const c of value){
    const i=Math.max(plain.indexOf(c==='−'?'-':c),scripts.sub.indexOf(c),scripts.sup.indexOf(c));
    if(i<0)return null;
    result+=scripts[mode][i];
  }
  return result;
}

export function wrapQuestion(field){
  field.wrap='soft';
  // Safari can retain a horizontal offset after a long line is replaced,
  // leaving the start of the next message or its placeholder out of view.
  const reset=()=>{if(field.scrollLeft)field.scrollLeft=0;};
  field.addEventListener('input',reset);
  field.addEventListener('focus',reset);
  field.addEventListener('scroll',reset);
  field.form?.addEventListener('submit',reset);
}

// A sign after Fe^3 belongs to the ion. In 2^3+4 or H_2+O_2 it
// starts the next term. The keypad always inserts the requested symbol.
export function typedScript(before,key,mode){
  const marker=before.slice(-1);
  const shortcut=marker==='_'?'sub':marker==='^'?'sup':null;
  const next=shortcut||mode;
  const value=scriptText(key,next);
  if(!value)return null;
  const sign=/^[+−-]$/.test(key);
  const trailing=sign&&!shortcut&&/[₀-₉⁰¹²³⁴⁵⁶⁷⁸⁹]$/.test(before);
  if(trailing&&(next==='sub'||!/(?:[A-Z][a-z]?|[₀-₉)\]])[⁰¹²³⁴⁵⁶⁷⁸⁹]+$/.test(before)))return null;
  return {value,replace:shortcut?1:0,mode:trailing?null:next};
}

export function mountComposerScripts(field){
  const label=field.closest('label');
  const bar=scriptEditor(field);
  bar.classList.add('bridge-composer-scripts');
  // Leave the implicit textarea label intact, with the buttons outside it.
  const title=document.createElement('span');
  title.setAttribute('aria-hidden','true');
  title.textContent=label.textContent.trim();
  bar.prepend(title);
  label.before(bar);
  // The previous subscript dialog and exponent placeholder are redundant.
  for(const key of field.form.querySelectorAll('.composer-math-tools [aria-label="Insert subscript"],.composer-math-tools [aria-label="Insert exponent"]'))key.remove();
}

export function scriptEditor(field){
  wrapQuestion(field);
  const bar=document.createElement('div');
  bar.className='bridge-script-editor';
  bar.setAttribute('role','group');
  bar.setAttribute('aria-label','Edit chemical notation');
  const pad=document.createElement('div');
  pad.className='bridge-script-pad';
  const hint=document.createElement('span');
  hint.textContent='Type _3 for ₃ or ^2- for ²⁻';
  let mode;
  function button(label,action){
    const key=document.createElement('button');
    key.type='button';
    key.textContent=label;
    key.addEventListener('mousedown',e=>e.preventDefault());
    key.addEventListener('click',action);
    return key;
  }
  function activate(next){
    mode=next;
    for(const [name,key] of Object.entries(controls))key.setAttribute('aria-pressed',String(mode===name));
    pad.hidden=!mode;
    hint.hidden=Boolean(mode);
    if(mode)for(const [i,key] of [...pad.children].entries()){
      key.textContent=scripts[mode][i];
      const symbol=plain[i]==='+'?'plus':plain[i]==='-'?'minus':plain[i];
      key.setAttribute('aria-label',(mode==='sub'?'Subscript ':'Exponent ')+symbol);
    }
  }
  function insert(value,start=field.selectionStart){
    if(!value||field.readOnly||field.disabled)return;
    const end=field.selectionEnd;
    if(field.maxLength>=0&&field.value.length-(end-start)+value.length>field.maxLength)return;
    field.setRangeText(value,start,end,'end');
    field.focus({preventScroll:true});
    field.dispatchEvent(new Event('input',{bubbles:true}));
  }
  function choose(next){
    const selection=field.value.slice(field.selectionStart,field.selectionEnd);
    const converted=scriptText(selection,next);
    if(converted){
      // Selecting the same script again restores ordinary digits.
      const normal=[...converted].map(c=>plain[scripts[next].indexOf(c)]).join('');
      insert(converted===selection?normal:converted);
      activate(null);
    }else{
      activate(mode===next?null:next);
      field.focus({preventScroll:true});
    }
  }
  const controls={
    sub:button('x₂  Subscript',()=>choose('sub')),
    sup:button('xⁿ  Exponent',()=>choose('sup'))
  };
  controls.sub.title='Subscript · Type _3 for ₃';
  controls.sup.title='Superscript / exponent · Type ^2- for ²⁻';
  controls.sup.setAttribute('aria-label','Exponent (superscript)');
  for(const c of plain)pad.append(button(c,()=>insert(scriptText(c,mode))));
  bar.append(controls.sub,controls.sup,hint,pad);
  activate(null);
  field.form?.addEventListener('submit',()=>activate(null));
  // Only transform intentional keystrokes. Pasted questions, IME composition
  // and variable labels like q_soln must remain as entered.
  field.addEventListener('beforeinput',e=>{
    if(e.isComposing||!e.cancelable||e.inputType!=='insertText'||!e.data){activate(null);return;}
    const at=field.selectionStart;
    const edit=typedScript(field.value.slice(0,at),e.data,mode);
    if(!edit){activate(null);return;}
    e.preventDefault();
    if(mode!==edit.mode)activate(edit.mode);
    insert(edit.value,at-edit.replace);
  });
  field.addEventListener('keydown',e=>{
    if(mode&&e.key==='Escape'){e.preventDefault();e.stopPropagation();activate(null);}
    if(['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Home','End','Enter'].includes(e.key))activate(null);
  });
  field.addEventListener('pointerdown',()=>activate(null));
  const leave=e=>{if(e.relatedTarget!==field&&!bar.contains(e.relatedTarget))activate(null);};
  field.addEventListener('focusout',leave);
  bar.addEventListener('focusout',leave);
  return bar;
}
