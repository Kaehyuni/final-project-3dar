// Reuse the existing controls, so switching orientation preserves the course,
// attachment, keyboard handlers, resource links and unsent message.
function icon(path){
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  for(const [attr,value] of Object.entries({viewBox:'0 0 24 24',width:'20',height:'20',fill:'none',
    stroke:'currentColor','stroke-linecap':'round','stroke-linejoin':'round','stroke-width':'1.9','aria-hidden':'true'})){
    svg.setAttribute(attr,value);
  }
  const line=document.createElementNS(ns,'path');
  line.setAttribute('d',path);
  svg.append(line);
  svg.classList.add('bridge-mobile-icon');
  return svg;
}

export function mountPhoneControls(host,form,tools,practice){
  const course=host.querySelector('.assistant-course');
  const math=form.querySelector('.composer-math-tools');
  const actions=form.querySelector('.chat-actions');
  if(!course||!tools||!practice||!math)return;
  const compact=matchMedia('(max-width:600px)');
  const bar=document.createElement('div');
  bar.className='bridge-phone-bar';
  const study=document.createElement('button');
  study.type='button';
  study.setAttribute('aria-haspopup','dialog');
  const title=document.createElement('span');
  const select=course.querySelector('select');
  const field=document.createElement('span');
  field.className='bridge-course-field';
  select.before(field);
  field.append(select,icon('m6 9 6 6 6-6'));
  function updateCourse(){title.textContent=select.value||'Study tools';}
  select.addEventListener('change',updateCourse);
  updateCourse();
  study.append(icon('M3 4h5q4 0 4 3q0-3 4-3h5v15h-5q-4 0-4 2q0-2-4-2H3ZM12 7v14'),title,icon('m6 9 6 6 6-6'));
  const sheet=document.createElement('dialog');
  sheet.className='bridge-study-sheet';
  sheet.setAttribute('aria-label','Study tools');
  const head=document.createElement('div');
  const close=document.createElement('button');
  close.type='button';
  close.textContent='Done';
  head.append('Study tools',close);
  sheet.append(head);
  bar.append(study);
  study.addEventListener('click',()=>sheet.showModal());
  close.addEventListener('click',()=>sheet.close());
  sheet.addEventListener('click',e=>{if(e.target===sheet||e.target.closest('a,button'))sheet.close();},true);

  const toggle=document.createElement('button');
  toggle.type='button';
  toggle.className='bridge-math-toggle';
  toggle.textContent='x²';
  toggle.setAttribute('aria-label','Math symbols');
  math.id ||= 'bridge-math-symbols';
  toggle.setAttribute('aria-controls',math.id);
  const setMath=open=>{
    toggle.setAttribute('aria-expanded',String(open));
    math.classList.toggle('bridge-show-symbols',open);
  };
  toggle.addEventListener('click',()=>setMath(toggle.getAttribute('aria-expanded')!=='true'));
  form.querySelector('.clear-chat').addEventListener('click',()=>setMath(false));
  setMath(false);
  actions.querySelector('.bridge-attachment-plus').after(toggle);

  const home=document.querySelector('.workspace-home');
  const options=document.querySelector('#workspace-chat-options');
  home.title='Back to BioBridge';
  home.append(icon('M20 12H4m7-7-7 7 7 7'));
  options.title='Chat options';
  options.append(icon('M5 12h.1M12 12h.1M19 12h.1'));
  practice.prepend(icon('M9 3h6M10 3v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3M8 14h8'));
  const send=actions.querySelector('[type=submit]');
  send.append(icon('M12 20V4m-7 7 7-7 7 7'));
  send.title='Send question';

  function layout(){
    if(compact.matches){
      tools.before(bar);
      bar.append(practice);
      sheet.append(course,tools);
      document.body.append(sheet);
    }else if(bar.isConnected){
      sheet.close();
      bar.before(tools,course);
      tools.append(practice);
      bar.remove();
      sheet.remove();
    }
  }
  compact.addEventListener('change',layout);
  layout();
}
