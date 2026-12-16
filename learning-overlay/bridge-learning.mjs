import {withBalance,renderWorksheet} from './bridge-worked.mjs';
import {cardPlan} from './bridge-cards.mjs';
import {TOPICS, findTopics, localLearning} from './bridge-learning-core.mjs';

const node = (tag, text) => {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  return el;
};
const button = (text, callback) => {
  const el = node('button',text);
  el.type='button';
  el.addEventListener('click',callback);
  return el;
};

async function init() {
  const response = await fetch('/data/bridge-practice.json',{credentials:'omit'});
  if(!response.ok) throw Error('Practice unavailable');
  const bank=await response.json();
  const storage={
    getItem:(...args)=>localStorage.getItem(...args),
    setItem:(...args)=>localStorage.setItem(...args),
    removeItem:(...args)=>localStorage.removeItem(...args)
  };
  const learning=localLearning(storage,bank);
  const pref=document.querySelector('#bridge-privacy');
  const dialog=node('dialog');
  dialog.className='bridge-learning';
  dialog.setAttribute('aria-labelledby','bridge-privacy-title');
  const title=node('h2','Practice privacy');
  title.id='bridge-privacy-title';
  const explanation=node('p','Practice works without personalization. If you turn it on, this browser remembers which of our practice cards you marked for review or understood, so it can suggest what to practice first.');
  const boundaries=node('p','This feature does not save your search words, chats, files, name, or answers. It does not send your practice ratings or train a shared AI model. The separate chat save feature has its own controls.');
  const actions=node('div');
  actions.className='bridge-learning-actions';
  const status=node('p');
  status.setAttribute('role','status');
  let render=()=>{};
  const switchTo=(enabled)=>{
    const saved=learning.choose(enabled);
    if(!saved) {
      status.textContent='Browser storage is unavailable. Practice still works without personalization.';
      render();
      return;
    }
    dialog.close();
    render();
  };
  const off=button('Continue without personalization',()=>switchTo(false));
  off.autofocus=true;
  const on=button('Personalize on this device',()=>switchTo(true));
  const erase=button('Clear practice ratings',()=>{
    status.textContent=learning.reset()?'Practice ratings cleared.':'No practice ratings could be cleared.';
    render();
  });
  const close=button('Close',()=>dialog.close());
  actions.append(off,on,erase,close);
  dialog.append(title,explanation,boundaries,actions,status);
  document.body.append(dialog);
  const open=()=>{
    if(dialog.open) return;
    const active=learning.read().choice==='on';
    off.textContent=active?'Turn off and clear ratings':'Continue without personalization';
    on.hidden=active;
    erase.hidden=!active;
    status.textContent=active?'Personalization is on for this browser.':'Personalization is off.';
    dialog.showModal();
  };
  pref?.addEventListener('click',open);
  // Escape or Close leaves the prior choice intact. No rating can persist without opt-in.
  const root=document.querySelector('#bridge-practice-root');
  if(root) {
    const result=node('p');
    result.setAttribute('role','status');
    const banner=node('p');
    const form=node('form');
    const label=node('label','Find a skill by describing what is confusing');
    label.htmlFor='bridge-practice-search';
    const search=node('input');
    search.id='bridge-practice-search';
    search.type='search';
    search.maxLength=220;
    search.autocomplete='off';
    search.placeholder='Try “cube” or “how much is left”';
    const submit=node('button','Find practice');
    submit.type='submit';
    const clear=button('Show all',()=>{search.value=''; filter=[]; uncertain=false; render();});
    form.append(label,search,submit,clear);
    const tools=node('div');
    tools.className='bridge-learning-actions';
    const list=node('div');
    list.className='bridge-learning-grid';
    let filter=[], uncertain=false;
    const exportButton=button('Download topic counts',()=>{
      const report=learning.summary();
      if(!report) return;
      const href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
      const a=node('a');
      a.href=href;
      a.download='biobridge-practice-topic-counts.json';
      a.click();
      setTimeout(()=>URL.revokeObjectURL(href),1000);
    });
    tools.append(exportButton);
    tools.append(node('p','Optional: download counts by topic only and decide whether to share them. BioBridge does not upload the report.'));
    form.addEventListener('submit',e=>{
      e.preventDefault();
      filter=findTopics(search.value); uncertain=!filter.length&&!!search.value.trim();
      render();
    });
    const setRating=(q,rating,el)=>{
      if(!learning.mark(q.id,rating)) {
        result.textContent='Rating was not saved. Check your practice privacy settings or browser storage.';
        return;
      }
      const card=el.closest('article');
      const pressed=card.querySelectorAll('[aria-pressed]');
      pressed.forEach(control=>control.setAttribute('aria-pressed',String(control===el)));
      card.querySelector('.bridge-rating-status').textContent='Saved on this device. Recommendations update when you reload or choose a skill.';
    };
    const guides=new Map();
    render=()=>{
      const {choice,marks}=learning.read();
      const active=choice==='on';
      tools.hidden=!active;
      banner.textContent=active?'Personalization is on. Cards marked for review appear first.':'Personalization is off. All practice remains available.';
      const questions=learning.recommend(filter);
      result.textContent=uncertain?'No exact skill match. Showing all practice cards.':
        questions.length+' practice cards'+(filter.length?' for '+filter.map(key=>TOPICS[key][0]).join(', '):'')+'.';
      list.replaceChildren(...questions.map((q)=>{
        const card=node('article');
        card.className='bridge-learning-card';
        const tag=node('p',TOPICS[q.skill][0]);
        tag.className='bridge-learning-topic';
        const heading=node('h2',q.problem);
        const solution=node('details');
        const summary=node('summary','Open worksheet and worked example');
        solution.append(summary);
        solution.addEventListener('toggle',()=>{
          if(!solution.open)return;
          if(!guides.has(q.id))guides.set(q.id,renderWorksheet(withBalance(cardPlan(q)),q.problem));
          summary.after(guides.get(q.id));
        });
        if(active){
          const ratingButtons=node('div');
          ratingButtons.className='bridge-learning-actions';
          const review=button('Review this again',()=>setRating(q,'review',review));
          const got=button('I got it',()=>setRating(q,'got-it',got));
          review.setAttribute('aria-pressed',String(marks[q.id]==='review'));
          got.setAttribute('aria-pressed',String(marks[q.id]==='got-it'));
          const ratingStatus=node('p');
          ratingStatus.className='bridge-rating-status';
          ratingStatus.setAttribute('role','status');
          ratingButtons.append(review,got);
          solution.append(ratingButtons,ratingStatus);
        }
        card.append(tag,heading,solution);
        return card;
      }));
    };
    root.append(banner, form, result, list, tools);
    render();
  }
  window.addEventListener('storage',()=>{render();});
  if(learning.read().choice==='unset' && typeof dialog.showModal==='function') open();
}

init().catch(()=>{
  const root=document.querySelector('#bridge-practice-root');
  if(root) root.textContent='Practice could not load. Reload to try again.';
  const pref=document.querySelector('#bridge-privacy');
  if(pref) pref.hidden=true;
});
