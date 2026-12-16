// A message's displayed math may be split across fractions or subscripts.
// Use the original text (including any confirmed scan corrections) for edits.
export function messageAction(row,mode){
  const user=row.classList.contains('user');
  if(mode==='edit'&&!user)return null;
  const text=(row.dataset.questionText??row.querySelector('p')?.textContent??'').trim();
  const answer=user?row.nextElementSibling:row;
  const assistant=node=>node?.matches('.chat-message.assistant:not(.chat-working)')?node:null;
  // Re-sending a short follow-up should refer to the question it originally
  // followed. A new reply instead targets the answer to the selected turn.
  const context=mode==='edit'
    ?row.bridgeReplyContext??assistant(row.previousElementSibling)
    :assistant(answer);
  const source=!user&&row.querySelector('.bridge-guide .bridge-template')&&row.bridgeLesson?.source;
  const excerpt=(source||text).replace(/\s+/g,' ');
  if(!excerpt)return null;
  const chars=Array.from(excerpt);
  const quote=chars.length>112?chars.slice(0,109).join('')+'…':excerpt;
  return {mode,row,text,context,quote,who:user?'you':'BridgeAssist',
    privateText:Boolean(row.bridgePrivateText||row.querySelector('.bridge-sent-link'))};
}

// The transcript already knows how to include an unsent attachment and
// unsent composer text. Keep any parked draft in that same local snapshot.
export function savedDraft(attachment,parked){
  if(!parked?.trim())return attachment;
  return {...attachment,text:['Previous unsent draft',parked,attachment?.text].filter(Boolean).join('\n')};
}

function node(tag,cls,text){
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(text)el.textContent=text;
  return el;
}
function control(name,title,click){
  const button=node('button','',name);
  button.type='button';
  button.title=title;
  button.setAttribute('aria-label',title);
  button.addEventListener('click',click);
  return button;
}

function quoteTurn(sent,action){
  const {row,quote,mode,who,context}=action;
  sent.bridgeReplyContext=context;
  // Blockquotes survive saving and printing. Keep buttons out of the saved
  // quotation, and keep the student's <p> separate for image transcription.
  const block=node('blockquote','bridge-turn-quote');
  const title=mode==='edit'?'Edited from your message':who==='you'?'You':'BridgeAssist';
  const text=node('span','bridge-quoted-text',quote);
  const jump=control('','Go to original message',()=>{
    row.tabIndex=-1;
    row.focus({preventScroll:true});
    const log=row.closest('.chat-log');
    const center=(log.clientHeight-row.offsetHeight)/2;
    log.scrollTop+=row.getBoundingClientRect().top-log.getBoundingClientRect().top-Math.max(8,center);
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      row.animate([{backgroundColor:'#d6eaff'},{backgroundColor:getComputedStyle(row).backgroundColor}],{duration:1500});
    }
  });
  block.append(node('strong','',title),' ',text,jump);
  // Keep the quoted snippet outside the colored bubble. The original
  // paragraph remains the editable text, including after a photo is scanned.
  const bubble=node('div','bridge-linked-bubble');
  const heading=sent.querySelector('h3');
  for(const child of [...sent.children]){
    if(child!==heading&&!child.classList.contains('bridge-turn-tools'))bubble.append(child);
  }
  sent.classList.add('bridge-linked-turn');
  heading.after(block,bubble);
}

export function mountMessageActions(host,form){
  const log=host.querySelector('.chat-log');
  const input=form.querySelector('textarea');
  const send=form.querySelector('button[type=submit]');
  if(!log||!input||!send||form.bridgeReplyTarget)return;
  const picker=form.querySelector('.bridge-attachment-plus');
  const placeholder=input.placeholder;
  const attachment=form.bridgeDraft;
  const banner=node('div','bridge-turn-banner');
  const summary=node('div');
  const title=node('strong'),preview=node('span');
  summary.setAttribute('role','status');
  summary.append(title,preview);
  const cancel=control('×','Cancel',()=>finish(true));
  banner.append(summary,cancel);
  banner.hidden=true;
  input.closest('label').before(banner);
  let active,pending;
  form.bridgeDraft=()=>savedDraft(attachment?.(),active?.parked?.value);
  form.bridgeMessageEditing=()=>active?.mode==='edit';
  form.bridgeReplyTarget=()=>pending?.action?.context;

  function fill(value,start=value.length,end=start){
    input.value=value;
    input.setSelectionRange(start,end);
    input.dispatchEvent(new Event('input',{bubbles:true}));
  }
  function finish(cancelled=false,reset=false){
    const old=active;
    if(!old)return;
    active=null;
    input.placeholder=placeholder;
    old.trigger.removeAttribute('aria-pressed');
    banner.hidden=true;
    title.textContent=preview.textContent='';
    if(old.parked){
      form.classList.remove('bridge-editing-copy');
      if(picker)picker.disabled=old.parked.pickerDisabled;
      if(!reset){
        const {value,start,end,scroll}=old.parked;
        fill(value,start,end);
        input.scrollTop=scroll;
      }
    }
    if(cancelled)old.trigger.focus();
  }
  function begin(row,mode,trigger){
    if(send.disabled)return;
    if(active?.mode==='edit'){
      if(active.trigger!==trigger)title.textContent='Send or cancel this edit first';
      input.focus();return;
    }
    const action=messageAction(row,mode);
    if(!action)return;
    if(active)finish();
    active={...action,trigger};
    trigger.setAttribute('aria-pressed','true');
    const edit=mode==='edit';
    input.placeholder=edit?'Edit your message':'Write a reply…';
    if(edit){
      active.parked={value:input.value,start:input.selectionStart,end:input.selectionEnd,
        scroll:input.scrollTop,pickerDisabled:picker?.disabled};
      form.classList.add('bridge-editing-copy');
      if(picker)picker.disabled=true;
      fill(action.text);
    }
    banner.dataset.mode=mode;
    title.textContent=edit?(action.privateText?'Editing attachment text':'Editing a copy'):
      (action.who==='you'?'Replying to yourself':'Replying to BridgeAssist');
    preview.textContent=edit&&(active.parked.value||attachment?.())
      ?'Your draft will be restored.':action.quote;
    const label=edit?'Cancel edit':'Cancel reply';
    cancel.title=label;cancel.setAttribute('aria-label',label);
    banner.hidden=false;
    input.focus();
    form.scrollTop=0;
  }

  function decorate(row){
    if(!row.matches?.('article.chat-message')||!row.previousElementSibling||row.querySelector('.bridge-turn-tools'))return;
    const user=row.classList.contains('user');
    const tools=node('div','bridge-turn-tools');
    function add(mode,label,description){
      const button=control(label,description,()=>begin(row,mode,button));
      button.dataset.messageAction=mode;
      tools.append(button);
    }
    if(user)add('edit','Edit','Edit and resend your message');
    add('reply','Reply',user?'Reply to your message':'Reply to BridgeAssist');
    row.append(tools);
  }
  for(const row of log.children)decorate(row);
  new MutationObserver(changes=>{
    for(const change of changes)for(const row of change.addedNodes)decorate(row);
    if(active&&!log.contains(active.row))finish(false,true);
    if(pending&&!log.contains(pending.action.row))pending=null;
  }).observe(log,{childList:true});

  form.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||event.isComposing||!active||pending)return;
    event.preventDefault();finish(true);
  });
  // Editing resends text only. Neither attach a parked file to that text
  // nor let a paste or drop replace a file the student is still drafting.
  function guardFile(event){
    const data=event.clipboardData||event.dataTransfer;
    if(!form.bridgeMessageEditing()||!data?.files?.length)return;
    event.preventDefault();event.stopImmediatePropagation();
    form.classList.remove('bridge-file-drop');
    preview.textContent='Send or cancel the edit before attaching a file.';
  }
  host.addEventListener('drop',guardFile,true);
  form.addEventListener('paste',guardFile,true);

  // The native handler appends a user turn synchronously only when accepted.
  // No extra submit, synthetic prompt or changes to existing chat content.
  const lastUser=()=>{
    const rows=log.querySelectorAll('.chat-message.user');
    return rows[rows.length-1];
  };
  form.addEventListener('submit',event=>{
    if(send.disabled)return;
    const edit=form.bridgeMessageEditing();
    const file=!edit&&Boolean(attachment?.());
    if(file)event.bridgePrivateText=true;
    if(active||file)event.bridgePreviousUser=lastUser();
    if(!active)return;
    if(edit&&(!input.value.trim()||input.maxLength>0&&input.value.length>input.maxLength)){
      event.preventDefault();event.stopImmediatePropagation();
      preview.textContent='Enter a message up to '+input.maxLength+' characters long.';
      input.focus();return;
    }
    const request={action:active};
    event.bridgeMessageRequest=request;
    pending=request;
    if(edit&&active.privateText){
      // Keep an edited scan out of legacy search URLs, just like its original.
      const message=input.value.trim();
      event.bridgePrivateText=true;
      form.bridgeWorksheet=request.worksheet={...form.bridgeStudy(message),message,attachment:true};
    }
    // Browser event dispatch can run microtasks between capture and bubble.
    // Leave context available to the native submit handler in between.
    setTimeout(()=>{
      if(request.worksheet&&form.bridgeWorksheet===request.worksheet)delete form.bridgeWorksheet;
      if(pending===request&&!request.sent)pending=null;
    },0);
  },true);
  form.addEventListener('submit',event=>{
    const request=event.bridgeMessageRequest;
    if(!request&&!event.bridgePrivateText)return;
    const sent=lastUser();
    if(!sent||sent===event.bridgePreviousUser)return;
    if(event.bridgePrivateText)sent.bridgePrivateText=true;
    if(!request||pending!==request)return;
    request.sent=sent;
    quoteTurn(sent,request.action);
    if(event.bridgeImage&&send.disabled){
      // The image handler can still reject a scan and put its draft back.
      // A reviewed image can already be done by this listener when reduced
      // motion is on. In that case no further disabled mutation will arrive.
      cancel.disabled=true;
      return;
    }
    pending=null;
    finish();
  });
  new MutationObserver(()=>{
    if(send.disabled||!cancel.disabled)return;
    cancel.disabled=false;
    if(pending&&log.contains(pending.sent))finish();
    pending=null;
  }).observe(send,{attributes:true,attributeFilter:['disabled']});
}
