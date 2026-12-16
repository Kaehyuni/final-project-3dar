import test from 'node:test';
import assert from 'node:assert/strict';
import {facultyRequest,facultyReply} from '../learning-overlay/bridge-faculty.mjs';

// Synthetic records. None of the sentinels belong in a response or context.
const row={course:'CHEM 1411',title:'General Chemistry I',instructor:'Example, Avery',
  term:'2027 Spring',section:'7',campus:'Richland Campus',status:'official_section_listed',
  sourceUrl:'https://schedule.dallascollege.edu/fixture',contact:{email:'private@example.invalid',phone:'555-0100'},office:'Secret Room'};
const sections=[
  row,{...row,section:'8'},{...row,section:'9',instructor:'Taylor Example',campus:'Eastfield Campus'},
  {...row,instructor:'Dr. Avery Example',status:'syllabus_published',course:'CHEM 1412',title:'General Chemistry II'},
  {...row,instructor:'Sámpĺe, Jo',course:'BIOL 1406',title:'Introductory Biology'},
  {...row,instructor:'Example, Casey',term:'2026 Fall'},
  {...row,instructor:'Invalid Surname',sourceUrl:'https://schedule.dallascollege.edu.invalid/'},
  {...row,instructor:'Invalid Surname',status:'not_extracted'},
  {...row,instructor:'Invalid Surname (555-0100)'},{...row,instructor:'Unsafe Surname <private@example.invalid>'},
  {...row,instructor:'Staff',course:'MATH 1111'},{...row,instructor:'To Be Announced',course:'MATH 1111'}
];
async function ask(q,previous){
  const request=facultyRequest(q,previous);
  assert.ok(request,q);
  const answer=await facultyReply(request);
  assert.doesNotMatch(JSON.stringify(answer),/@|555-|Secret Room|https?:/);
  return answer;
}

test('recognizes only the approved tutor biography and keeps a scoped follow-up',async()=>{
  for(const q of ['Who is Kaehyuni?', 'Tell me about Kae Hyuni','KAE-HYUN-I','What does Kaehyuni teach?']){
    const {prompt,faculty}=await ask(q);
    assert.equal(prompt,'Kaehyuni is a chemistry and biology tutor at Richland Learning Commons. He helped create BioBridge to support his students during tutoring.');
    assert.equal((await ask('What does he teach?',faculty)).prompt,prompt);
    assert.equal((await ask('What does he do?',faculty)).prompt,prompt);
  }
  assert.equal((await ask('What does she teach?',{})).faculty,null);
});

test('verified term-specific assignments, ambiguous names, course sections and unavailable records',async t=>{
  const original=globalThis.fetch;
  t.after(()=>{globalThis.fetch=original;});
  let calls=0;
  globalThis.fetch=async(url,options)=>{
    assert.equal(url,'/data/syllabi.json');
    assert.equal(options.credentials,'omit');
    if(!calls++)throw Error('private@example.invalid');
    return {ok:true,json:async()=>({sections,term:'2027 Spring'})};
  };
  assert.match((await ask('Who is Prof. Avery Example?')).prompt,/couldn’t load/);
  const expected='The Spring 2027 course records list Avery Example as an instructor for CHEM 1411 (General Chemistry I), CHEM 1412 (General Chemistry II).';
  for(const q of ['Who is Prof. Avery Example?', 'Who is Professor Avery Example and what courses do they teach?', 'Who is Avery Example?', 'What classes does Avery Example teach?', 'Tell me about Dr. Avery Example']){
    const {prompt,faculty}=await ask(q);
    assert.equal(prompt,expected);
    assert.equal(JSON.stringify(faculty),'{}');
    assert.equal((await ask('Which subjects do they teach?',faculty)).prompt,expected);
  }
  assert.match((await ask('Who is Professor Sample?')).prompt,/BIOL 1406/);
  assert.match((await ask('Who is Dr. Example?')).prompt,/More than one/);
  assert.match((await ask('Who teaches CHEM 1411?')).prompt,/Multiple instructors/);
  for(const q of ['Who teaches CHEM 1411-7?', 'Who is the professor for chem1411 section 7?', 'Who teaches CHEM 1411 at Richland?']){
    assert.equal((await ask(q)).prompt,'The Spring 2027 course records list Avery Example as an instructor for CHEM 1411 (General Chemistry I).');
  }
  for(const q of ['Who teaches CHEM 1411-3?', 'Who teaches CHEM 1411 in Fall 2026?', 'Who teaches MATH 1111?',
    'Who is Dr. Casey Example?', 'Who is Professor Invalid Surname?', 'Who is Professor Unsafe Surname?', 'Who is Dr. Doesnotexist?']){
    assert.match((await ask(q)).prompt,/couldn’t verify/);
  }
  assert.equal(calls,2);
});

test('blocks private and professional contact requests even as follow-ups, keeps normal support and study routes',async()=>{
  const {faculty}=await ask('Who is Kaehyuni?');
  for(const q of ['What’s Kaehyuni’s email?', 'Office hours for CHEM 1411?', 'Tell me Prof. Example’s office location',
    'What is her phone number?', 'Email Dr. Example', 'His home address?', 'What about their age?', 'How do I contact the instructor?']){
    const answer=await ask(q,faculty);
    assert.match(answer.prompt,/don’t share/);
    assert.equal(answer.faculty,null);
  }
  for(const q of ['Who are you?', 'What is a cell?', 'What about atomic mass?', 'How do cells live?', 'How do you find a half life in hours?',
    'My professor wants us to calculate the number of atoms in CO2', 'My professor wants us to calculate time in hours for CHEM 1411',
    'How do I get to the Learning Commons?', 'What are library hours?', 'Can I email my advisor?',
    'Can I scan my work on my phone?', 'Where is the syllabus for CHEM 1411?', 'What does the course cover?']){
    assert.equal(facultyRequest(q,faculty),null,q);
  }
});
