// Scoped to the public teaching assignments in the site's own term snapshot.
// A follow-up can repeat a verified teaching summary, never a raw record.
const summaries=new WeakMap();
const tutor='Kaehyuni is a chemistry and biology tutor at Richland Learning Commons. He helped create BioBridge to support his students during tutoring.';
const privateReply='I can describe an instructor’s teaching role and courses. I don’t share personal details, contact information or office hours.';
const needName='Which instructor or course do you mean? Give the instructor’s full name or a course code and section.';
const noMatch='I couldn’t verify a teaching assignment in the available course records. Check the full name, course code, section and term. Coverage is incomplete.';
const kae=/\bkae[\s-]*hyun[\s-]*(?:i|ee)\b/i;
const role=/\b(?:prof(?:essor)?s?|instructors?|teachers?|faculty|dr|tutors?)\b/i;
const contact=/\b(?:e[\s-]?mail\w*|phone\w*|mobile number|contact\w*|office(?:\s*hours?)?|home address|social media|instagram|facebook|linkedin)\b/i;
const personal=/\b(?:address|location|personal|private|family|married|marital|children|spouse|wife|husband|age|old|birthday|birth date|date of birth|residence|lives?|salary|pay|schedule|hours?|available|availability|reach|message|call|text|where (?:is|can i find|does)|number|socials?)\b/i;
const support=/\b(?:library|learning commons|tutoring cent(?:er|re)|testing|admissions|registrar|advisor|advising|financial aid|student services|bookstore|help desk|technical support|it support|student email|my email|email account|success coach|campus (?:security|hours)|counseling)\b/i;
const coursePattern=/\b((?!fall\b)[A-Z]{3,5})[ -]?(\d{4})(?:\s*(?:[-.]|section\s*|sec\.?\s*|#)\s*([\dA-Z]+))?\b/i;
const pronoun=/^(?:he|she|they|him|her|them|(?:this|that) (?:person|instructor|professor))$/i;
const title=/^(?:(?:my|the|our) )?(?:(?:prof(?:essor)?|dr|instructor|teacher|tutor|mr|mrs|ms)\.?\s+)+/i;

export function facultyRequest(text,previous=null){
  const q=text.trim().replace(/’/g,"'").replace(/\s+/g,' ').replace(/[.!?]+$/,'')
    .replace(/^(?:hi|hey|hello)[, ]+/i,'').replace(/^(?:please )?(?:(?:can|could|would) you )?(?:please )?/i,'');
  if(!q)return null;
  const context=summaries.has(previous);
  const named=role.test(q)||kae.test(q);
  if(support.test(q)&&!named)return null;
  const referent=named||/\b(?:he|she|her|him|his|them|their|they)\b/i.test(q);
  const direct=/\b(?:office hours?|phone number|e[\s-]?mail|contact (?:info|details|for|my))\b/i.test(q);
  if((referent||direct||context)&&contact.test(q)&&!/(?:my |the |on |a )phone\b(?! number)|contact (?:force|lens)/i.test(q))return {kind:'private'};
  if(/\b(?:wants?|asked|said|says?|told|calculate|compute|solve|find the number)\b/i.test(q)&&!kae.test(q))return null;
  if(personal.test(q)&&(referent||context&&/^(?:what about |and )?(?:hours?|address|schedule|availability|number|family|age)$/i.test(q)))return {kind:'private'};
  if(kae.test(q))return {kind:'tutor'};
  const teaches=/^(?:what|which)(?: (?:other )?(?:courses?|class(?:es)?|subjects?|sections?))?(?: else)? (?:do|does|did|is|are) (.+?) (?:teach(?:ing)?|tutor(?:ing)?)$/i.exec(q);
  const identity=/^(?:who(?: is| are| was|'s)|tell me (?:more |all )?about|what do you know about|do you know|what about|look up|find) (.+)$/i.exec(q);
  const candidate=(teaches?.[1]||identity?.[1]||q)
    .replace(/,? and what (?:courses? |classes |subjects? )?(?:does (?:he|she)|do they) teach$/i,'');
  if(pronoun.test(candidate)||/^(?:what (?:classes|subjects|courses)|what else|tell me more|what (?:do they|does (?:he|she)) do)$/i.test(q)&&context){
    return context?{kind:'repeat',previous}:teaches?{kind:'clarify'}:null;
  }
  const course=coursePattern.exec(q);
  const whoTeaches=/\bwho(?:'s| is| will be| are)? (?:teach(?:es|ing)?|covering)\b/i.test(q);
  if(course&&(whoTeaches||role.test(q))){
    const [,subject,number,section]=course;
    const term=q.match(/\b(?:spring|summer|fall|winter)\b/i)?.[0];
    const year=q.match(/\b20\d{2}\b/)?.[0];
    const campus=q.match(/\b(?:at|on) (?:the )?([\p{L} ]+?)(?: campus)?(?: (?:in|for|during) |$)/iu)?.[1];
    return {kind:'course',code:subject.toUpperCase()+' '+number,section,term,year,campus};
  }
  if(whoTeaches)return {kind:'clarify'};
  const bareName=/^who(?: is|'s) (?!my |our |the |a |an |you |your |i |me |responsible |teaching )([\p{L}.'-]+,? ){1,3}[\p{L}.'-]+$/iu.test(q);
  if(!teaches&&!bareName&&!role.test(q))return null;
  if(!teaches&&!identity&&!/^(?:prof(?:essor)?|dr|teacher|instructor|faculty|tutor)s?\b/i.test(q))return null;
  const name=candidate.replace(title,'').replace(/ (?:at|from) (?:richland|dallas college)(?: campus)?$/i,'').trim();
  if(!name||name.length>90||role.test(name)||!/^[\p{L}\p{M} .,'-]+$/u.test(name))return {kind:'clarify'};
  return {kind:'instructor',name};
}

function normalized(text){
  return text.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\d]+/gu,' ').trim();
}
function nameParts(raw){
  if(typeof raw!=='string'||raw.length>95)return null;
  const value=raw.replace(/’/g,"'").replace(title,'').trim();
  if(!/^[\p{L}\p{M} .'-]+(?:,\s*[\p{L}\p{M} .'-]+)?$/u.test(value)||
     /\b(?:staff|tba|tbd|pending|unknown|unassigned|instructor|faculty|announced|determined|unavailable|specified|email|office|phone|contact)\b/i.test(value))return null;
  const [first,second]=value.split(/,\s*/);
  const name=second?second+' '+first:value;
  if(!/^\p{L}[\p{L}\p{M}.'-]*\s+\p{L}/u.test(name))return null;
  return {name,key:normalized(name),surname:normalized(second?first:name.split(' ').at(-1))};
}

function assignment(s,term){
  if(s?.term!==term||!['official_section_listed','syllabus_published'].includes(s.status)||
     !/^https:\/\/(?:schedule\.dallascollege\.edu|dallascollege\.simplesyllabus\.com)\//.test(s.sourceUrl)||
     !/^[A-Z]{3,5} \d{4}$/.test(s.course))return null;
  const instructor=nameParts(s.instructor);
  if(!instructor)return null;
  const title=typeof s.title==='string'&&/^[\p{L} /-]{1,100}$/u.test(s.title)&&!contact.test(s.title)?' ('+s.title+')':'';
  return {...instructor,course:s.course,label:s.course+title,section:s.section,campus:s.campus};
}

let saved;
async function catalog(){
  const response=await fetch('/data/syllabi.json',{credentials:'omit'});
  if(!response.ok)throw Error('Unavailable');
  const {term,sections}=await response.json();
  if(!/^20\d{2} (?:Spring|Summer|Fall|Winter)$/.test(term)||!Array.isArray(sections))throw Error('Unknown term');
  return {term,rows:sections.map(s=>assignment(s,term)).filter(Boolean)};
}
function reply(prompt){return {prompt,faculty:null};}
function verified(prompt){
  const faculty={};
  summaries.set(faculty,prompt);
  return {prompt,faculty};
}

export async function facultyReply(request){
  if(request.kind==='private')return reply(privateReply);
  if(request.kind==='tutor')return verified(tutor);
  if(request.kind==='repeat')return summaries.has(request.previous)?verified(summaries.get(request.previous)):reply(needName);
  if(!['course','instructor'].includes(request.kind))return reply(needName);
  let data;
  try{data=await (saved??=catalog());}
  catch{
    saved=null;
    return reply('The course records couldn’t load. I can’t verify that teaching assignment right now.');
  }
  const [year,season]=data.term.split(' ');
  const start='The '+season+' '+year+' course records list ';
  if(request.kind==='course'){
    if(request.year&&request.year!==year||request.term&&normalized(request.term)!==normalized(season))return reply(noMatch);
    const matches=data.rows.filter(s=>s.course===request.code&&(!request.section||String(s.section).toUpperCase()===request.section.toUpperCase())
      &&(!request.campus||normalized(String(s.campus).replace(/ campus$/i,''))===normalized(request.campus)));
    if(!matches.length)return reply(noMatch);
    const names=[...new Map(matches.map(s=>[s.key,s.name])).values()];
    if(names.length>1)return reply('Multiple instructors are listed for '+request.code+'. Please include the section number or the instructor’s full name.');
    return verified(start+names[0]+' as an instructor for '+matches[0].label+'.');
  }
  const key=nameParts(request.name)?.key||normalized(request.name);
  const matches=data.rows.filter(s=>s.key===key||s.surname===key);
  if(!matches.length)return reply(noMatch);
  if(new Set(matches.map(s=>s.key)).size>1)return reply('More than one instructor matches that name. Please give the full name or a course code and section.');
  const courses=[...new Set(matches.map(s=>s.label))];
  return verified(start+matches[0].name+' as an instructor for '+courses.join(', ')+'.');
}
