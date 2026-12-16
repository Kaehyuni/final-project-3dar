import test from 'node:test';
import assert from 'node:assert/strict';
import {setupFor} from '../learning-overlay/bridge-reader.mjs';
import {approachHelp,approachRequest,balanceFeedback,checkWork,photoChoice,splitAttempt} from '../learning-overlay/bridge-work-check.mjs';
import {conversationReply} from '../learning-overlay/bridge-conversation.mjs';

// The full math engine is a separate release asset. Supply its public
// numeric interface to test the work matcher independently of the browser.
function mathInput(expression){
  const m=/^([\d.]+)\s*([+*/-])\s*([\d.]+)$/.exec(expression.trim());
  if(!m)throw Error('Unexpected expression');
  const a=Number(m[1]),b=Number(m[3]);
  return {answer:String(({'+':a+b,'-':a-b,'/':a/b,'*':a*b})[m[2]])};
}
const lesson=source=>({source,plan:setupFor(source)});
const density=lesson('A sample has mass 15.6 g and volume 3.2 mL. Find its density to three decimal places.');
const inspect=(text,extra={})=>checkWork({text,attachment:true,mathInput,lesson:density,...extra});
const read=info=>[info.prompt,...info.sections.flatMap(s=>[s.title,...s.lines])].join(' ');

test('checks the original student expression and display without filling in missing answers',()=>{
  for(const text of ['15.6/3.2','15.6 g ÷ 3.2 mL','15.6g/3.2mL','I got 15.6 / 3.2']){
    const reply=read(inspect(text));
    assert.match(reply,/Setup matches.*ρ = m ÷ V.*g\/mL/);
    assert.match(reply,/3 decimal places/);
    assert.doesNotMatch(reply,/4\.875/);
  }
  assert.match(read(inspect('15.6/3.2\n4.875')),/digits you reported agree.*requested format/);
  assert.match(read(inspect('15.6 ÷ 3.2 = 4.9 g/mL')),/consistent with rounding.*1 decimal place/);
  assert.match(read(inspect('4.9 g/mL')),/Show the calculation.*1 decimal place/);
  assert.match(read(inspect('3.2 / 15.6')),/reversed/);
  assert.match(read(inspect('15.6 + 3.2 = 4.875')),/Check the setup.*needs ÷.*doesn’t match/);
  assert.match(read(inspect('15.6 mL ÷ 3.2 g')),/Check the setup.*unit beside each number/);
  assert.match(read(inspect('15.6 ÷ 3.2 = 4.875 g')),/Check the setup.*final unit/);
});

test('preserves multiple steps and does not infer an operator or problem from a numerical answer',()=>{
  const info=inspect('1.25 × 8 = 10\n10 + 0.3 = 10.8',{lesson:null});
  assert.match(read(info),/digits you reported agree.*doesn’t match.*original question/);
  assert.doesNotMatch(read(info),/Setup matches/);
  const output=read(inspect('15.6\n3.2\n4.875',{calculator:true}));
  assert.match(output,/can’t verify/);
  assert.doesNotMatch(output,/Setup matches/);
  assert.match(read(inspect('15.6 / 0 = 5')),/can’t verify/);
  assert.equal(inspect('What is the density?'),null);
  assert.equal(inspect('not a number + alert(1)'),null);
  assert.equal(inspect('2 3 + 4'),null);
  assert.equal(photoChoice('Option A'),'Option A');
  assert.equal(photoChoice('(b)'),'Option B');
  assert.equal(photoChoice('A. 15.6 g'),'');
  assert.deepEqual(splitAttempt(density.source+'\nMy work:\n15.6 / 3.2'),{question:density.source,work:'15.6 / 3.2'});
  assert.equal(splitAttempt('A sample weighs 15.6 g\n3.2 mL'),null);
});

test('checks an exact unit conversion against another chemistry worksheet',()=>{
  const other=lesson('How many grams of NaCl are needed to prepare 225 mL of a 0.175 M solution?');
  assert.match(read(inspect('225 ÷ 1000 = 0.225 L',{lesson:other})),/Setup matches/);
  for(const line of ['225 mL ÷ 1000 mL/L','225 mL × 0.001 L/mL','225 ÷ 1000 mL/L']){
    assert.match(read(inspect(line+' = 0.225 L',{lesson:other})),/Setup matches/,line);
  }
  for(const line of ['225 mL ÷ 1000 g','225 mL ÷ 1000 mL','225 ÷ 1000 mL','225 g ÷ 1000 mL/L','225 mL × 0.001 mL/L']){
    assert.match(read(inspect(line+' = 0.225 L',{lesson:other})),/Check the setup.*conversion factor/,line);
  }
  assert.match(read(inspect('225 × 1000',{lesson:other})),/Check the setup/);
  assert.doesNotMatch(read(inspect('225 ÷ 1000',{lesson:density})),/Setup matches/);
  const plan=approachHelp(other);
  assert.equal(plan.sections.length,3);
  assert.match(read(plan),/Convert the final volume.*Find moles.*Find the solute mass/);
  for(const question of ['How do I approach this problem?','How do I set it up?','How to approach on the problem','Where should I start?','What formula do we use?']){
    assert.ok(approachRequest(question),question);
  }
  assert.equal(approachRequest('How do I calculate mass for a new sample?'),false);
});

test('counts the atoms in the actual trial only, without completing a reaction',()=>{
  const trial=balanceFeedback('H₂ + O₂ → H₂O');
  assert.match(read(trial),/counts differ.*O +2 → 1/);
  assert.doesNotMatch(read(trial),/2H₂O/);
  assert.match(read(balanceFeedback('2H2 + O2 -> 2H2O')),/same atom counts/);
  for(const prefix of ['Balance: ', '1. Balance: ', 'Please balance the equation for ', 'Count atoms in ']){
    assert.match(read(balanceFeedback(prefix+'2H₂ + O₂ → 2H₂O')),/same atom counts.*H +4 → 4/,prefix);
  }
  assert.match(read(balanceFeedback('2. Balance: H₂ + O₂ → 2H₂O')),/counts differ.*H +2 → 4/);
  assert.equal(balanceFeedback('Fe3+ + OH- → Fe(OH)3'),null);
});

test('small talk responds directly while actual study questions continue through the subject router',()=>{
  assert.match(conversationReply('Hi nice to meet you ;D'),/meet you too/);
  assert.match(conversationReply('How are you/'),/Thanks for asking/);
  assert.match(conversationReply('What are you doing?'),/BridgeAssist/);
  assert.match(conversationReply('That is not what I want you to say when greeting.'),/missed your greeting/);
  assert.match(conversationReply('Hey!',true),/worksheet/);
  for(const question of ['Hi, what does oxygen do in respiration?','What are you doing with this mass?','What is a cell?','I need help with my exam','I’m overwhelmed']){
    assert.equal(conversationReply(question),null,question);
  }
});
