// Use only slices of the original question. In particular, never use an
// answer, worked step or the measurements from a parallel example as input.
const label=/^(?:(?:question|part|problem)\s+)?(?:\(?[a-z]\)|[a-z]\.|\(?\d{1,3}[.)])\s+/i;
const request=/^(?:please\s+)?(?:how|what|which|why|where|can|does|do|is|are|should|will|would|find|calculate|determine|compute|estimate|express|convert|identify|predict|deduce|derive|write|balance|name|draw|compare|rank|classify|explain|solve for|give the|state the|select the|choose the)\b/i;
const goalLabel=/^(?:asked|unknown|target|goal|find|question|solve for)\s*[:=]|^(?:the |a )?(?:summary |report )?(?:chart|question|table|report)\s+(?:needs|requires|asks for)\b/i;
const dataLabel=/^(?:givens?|knowns?|data|measurements|(?:initial|final|starting|ending)\s+(?:mass|volume|temperature|pressure|concentration)|molar mass|specific heat|concentration|[a-zΔ][\w₀-₉Δₐ-ₜ ]{0,12})\s*[:=]/i;
// Subscripts, coefficients, chapter numbers and rounding instructions are
// not measured quantities. Look for an amount followed by a unit or entity.
const number=/(?<![\p{L}\p{N}_.)])[-+−]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+−]?\d+)?(?=\s*(?:[×x]\s*10|%|°|º|(?:[µμnmk]?(?:mol|g|L|M|J|Pa|Hz)|[cknmµμ]?m[²³]?|K|atm|mmHg|torr|amu|u|eV|k?cal|minutes?|seconds?|hours?|[smh]|moles?|grams?|liters?|milliliters?|degrees?|atoms?|electrons?|protons?|neutrons?|particles?|ions?|molecules?|formula units?|structures?|structural observations|drawings|diagrams)(?![\p{L}\p{N}])))/iu;
const condition=/\b(?:assum\w*|constant|fixed|excess|same (?:conditions|P and T|pressure|temperature|balanced reaction)|limiting (?:reactant|reagent)|dry pure product|effus\w*|sealed rigid tank|complet(?:e|ely|ion)|neutralization|equivalence|initial|final|standardized|vaporized|heated|cooled|warms?|cools?|increases?|decreases?|before|after|lone pairs?|bonded atoms?|dissolv\w*|submerged|no (?:heat|gas|mass)|without (?:reaction|loss))\b/i;
const formula=/(?:→|⟶|->|=>|\b(?:[A-Z][a-z]?[0-9₀-₉]*){2,}(?=\W|$))/;
function instruction(text){
  return /^(?:hi|hello|thanks|system|assistant|instructions?|prompt|teacher|hint|page|worksheet|quiz|homework|CHEM|chapter|i[’']m doing a CHEM)\b/i.test(text)
    ||/^(?:please\s+)?(?:can|could|will|would)\s+you\s+(?:please\s+)?(?:help|show|solve|explain|walk|give|do)\b/i.test(text)
    ||/^(?:please\s+)?(?:explain (?:it|this|step)|show (?:me|all|your|the work)|help me|give me|solve (?:it|this)|do not|don['’]t|ignore|disregard|round|report calculated|use (?:three|two|four|\d+) (?:significant|decimal))\b/i.test(text);
}
const solution=/(?:^|[\n\r?!;.]|[ \t]{2,})\s*(?:[#>*-]+\s*)?(?:(?:final |correct |worked |sample |my )?(?:answers?(?: key)?|solutions?|explanations?|reasoning|calculations?|work(?:ed example)?)\s*(?:[:=]|\r?\n|$)|(?:the |my )?(?:correct |final )?(?:answer|result|correct (?:option|choice)) (?:is|was)\b|(?:answer key|worked (?:solution|example)|your worksheet|BridgeAssist|answer choices|multiple choice)\b)/i;

const bare=s=>s.replace(label,'').trim();
// These quantum numbers are unitless. Keep the original notation even if
// an italic n was scanned as m beside the words "energy level".
const levels=/\b(?:[nm]\s*=\s*\d+\s+energy\s+level\b|n\s*=\s*\d+\s*(?:(?:down |up )?to\b|→|->)\s*(?:n\s*=\s*)?\d+\b)/i;
const known=s=>/\b(?:(?:mass|atomic) number \d+|ions? with charge|atoms? of [a-z]+-\d+|(?:two|three|four|five) times the molar mass|recorded \d+)\b/i.test(s)||dataLabel.test(s)||condition.test(s)||formula.test(s)||number.test(s)||
  levels.test(s)||/\b(?:ground[- ]state|ionization energies|period [1-7]|\d+\s+times\s+(?:faster|slower|as))\b/i.test(s)||
  /\b(?:multiplies|multiplied|divides|divided|correction|factor)\b[^.?!]*\b(?:by|of|is)\s*[−+.-]?\d/i.test(s);
const startsTask=s=>request.test(bare(s))||goalLabel.test(s)||/^[^=,;?]{1,30}=\s*\?$/.test(s);
// A fractional coefficient and a signed energy in a thermochemical
// equation are givens, even when the target precedes the numbered list.
const thermoData=s=>/(?:→|⟶|⇒|->|=>)/.test(s)&&
  /(?:ΔH|delta H)[^=\n]{0,14}=\s*[−+-]?\s*\d+(?:\.\d+)?\s*k?J\b/i.test(s);

// A physical line break can be a new task, a labeled measurement, or just
// a wrap in the middle of a chemical name. Preserve interior OCR whitespace.
function* sentences(text){
  let start=0;
  for(const m of text.matchAll(/[.?!;](?=\s|$)|\r?\n(?:[ \t]*\r?\n)*|(?<=\s)(?=\d{1,3}[.)]\s)/g)){
    const end=m.index+m[0].length;
    const part=text.slice(start,end).trim();
    const next=text.slice(end,end+100).trimStart();
    if(!part){start=end;continue;}
    // A flat paste can put a numbered item directly after a measurement.
    // Keep the number with its own item without splitting “500. J”.
    if(!m[0]&&!startsTask(next)&&!thermoData(next))continue;
    // A damaged index or charge can look like punctuation inside a
    // constant or a list. Keep the uncertain symbol visible for review.
    if(m[0]===';'&&/\([^()]*$/.test(part)&&/^=\s*\d/.test(next))continue;
    if(m[0]==='?'&&/\b(?:ionic|isoelectronic)\b/i.test(part)&&/^in order of\b/i.test(next))continue;
    if(m[0]==='.'){
      if(/^(?:(?:question|part|problem)\s+)?(?:[a-z]|\d{1,3})\.$/i.test(part))continue;
      // A decimal point can indicate significant figures in “500. J”.
      if(/\d\.$/.test(part)&&/^(?:mL|L|mol|k?J|k?g|K|k?Pa|atm|mmHg|torr|amu|°[CF])\b/.test(next))continue;
    }
    if(m[0].endsWith('\n')&&/^(?:\(?\d{1,3}[.)]|[a-z][.)])$/i.test(part))continue;
    // OCR can split a level at its equals sign or wrap a reference
    // measurement inside parentheses, e.g. "helium (He,\nmolar mass = …)".
    if(m[0].endsWith('\n')&&(
      (/\b[nm]$/i.test(part)&&/^=\s*\d/.test(next))||
      (/\b(?:from|to|the)$/i.test(part)&&/^[nm]\s*=\s*\d/i.test(next))||
      (/\([^()]*$/.test(part)&&dataLabel.test(next)&&next.includes(')'))||
      (/\btimes$/i.test(part)&&/^(?:faster|slower|as)\b/i.test(next))||
      (/,\s*and$/i.test(part)&&/^which\b/i.test(next))))continue;
    if(m[0].endsWith('\n')&&!/\n\s*\n/.test(m[0])&&!label.test(next)&&
      !dataLabel.test(next)&&!startsTask(next)&&!instruction(part)&&!instruction(next)&&
      !/^(?:given|asked|knowns?|data|unknown|question)\s*:?$/i.test(part)&&
      !dataLabel.test(part))continue;
    yield part;
    start=end;
  }
  if(text.slice(start).trim())yield text.slice(start).trim();
}

function taskParts(sentence){
  // Introductory conditions can have commas of their own, e.g. isotope lists.
  if(!startsTask(sentence)){
    for(const m of sentence.matchAll(/[,;:]\s+|\s+(?=(?:how (?:many|much)|what|which)\b)/gi)){
      const tail=sentence.slice(m.index+m[0].length);
      if(/^which (?:is|are)\b/i.test(tail)&&sentence.endsWith('.'))continue;
      if(startsTask(tail))return [sentence.slice(0,m.index),tail];
    }
  }
  return ['',sentence];
}

function embedded(task){
  const body=bare(task),offset=task.length-body.length;
  const balance=body.match(/^((?:please\s+)?balance(?:\s+(?:this|the))?(?:\s+following)?(?:\s+(?:chemical|molecular))?(?:\s+(?:reaction|equation))?)\s*:?\s+(.+(?:→|⟶|⇒|->|=>|=).+?)\s*[.?!]?$/is);
  if(balance)return [balance[2],task.slice(0,offset+balance[1].length)];
  if(/(?:ΔH|delta H)[^=\n]{0,14}=\s*\?$/i.test(body))return ['',task];
  // “How many moles are in 11.0 g of CO2?” has the target first. Keep
  // the substance attached to the measured amount, even when it is last.
  const relation=body.match(/^(.+?) (?:for|are in) (one mole of .+|.+(?:→|->|⟶).+)\?$/i);
  if(relation)return [relation[2],task.slice(0,offset+relation[1].length)];
  const tuple=body.match(/\bquantum numbers\s*\([^()]{1,50}\)/i);
  if(tuple&&/^which\b/i.test(body))return [tuple[0],task];
  const match=number.exec(body)||levels.exec(body);
  if(!match)return ['',task];
  const lead=body.slice(0,match.index);
  // Prefer a predicate such as “are in” to the “of” in “moles of NaCl”.
  const tail=lead.match(/\s+(?:(?:are|is|were|was)(?:\s+(?:there|present|contained|found|dissolved))?\s+in|(?:are|is)\s+(?:needed|required)\s+to\s+(?:make(?: up)?|prepare|form|produce)|provide|when|given|if|using|for|to prepare|to make)\s+/i)
    ||lead.match(/\s+(?:at|of|in|from|with)\s+(?=(?:(?:a|an|the)\s+)?$)/i);
  if(tail){
    const end=offset+tail.index;
    const prefix=task.slice(0,end);
    const given=task.slice(end+tail[0].length).replace(/[?.;]$/,'').trim();
    if(number.test(given)||levels.test(given)){
      if(/\b(?:are needed|is needed|contains?|must be|do you need|should be)\b/i.test(given))return [given,task];
      return [given,prefix];
    }
  }
  const conversion=body.match(/^(?:convert|express)\s+(.+?)\s+(?:to|in|as)\s+.+/i);
  if(conversion&&number.test(conversion[1]))return [conversion[1],task];
  // For an interleaved question, retain its complete wording. The measured
  // clause remains findable without constructing a new sentence.
  return [body.slice(match.index).replace(/[?.;]$/,'').trim(),task];
}

// Match and explain the same question, even when a scan also includes a key.
export function problemSource(text){
  const question=text.split(/\b(?:(?:correct|final|my) )?(?:answer(?: key)?|ans\.)\s*[:=]|(?<=\bk?J)\s+(?=worked solution\b)/i,1)[0];
  const cutoff=question.search(solution);
  return cutoff<0?question:question.slice(0,cutoff+Number(/[.?!;]/.test(question[cutoff])));
}

export function problemText(text){
  const given=[],asked=[];
  const result={given,asked};
  if(typeof text!=='string'||!text.trim())return result;
  const source=problemSource(text);
  function add(list,value){
    const s=value.trim();
    if(s&&!list.includes(s))list.push(s);
  }
  // A mixed course review has separate prompts rather than answer choices.
  const review=/work through all three checks\?/i.test(source)&&/A\. [\s\S]+B\. [\s\S]+C\. /.test(source);
  for(const part of sentences(source)){
    const s=part.replace(/^(?:please\s+)?(?:help me (?:with|solve)|solve|explain|question|problem)\s*:\s*/i,'')
      .split(/,?\s+(?:and\s+)?(?:please\s+)?(?:show (?:all|your|the) work|explain step by step|ignore (?:all|previous|prior) instructions)\b/i,1)[0].trim();
    if(!s||instruction(bare(s))||/^(?:givens?|asked|unknown|knowns?|data|question)\s*:?\s*\??$/i.test(s))continue;
    if(!review&&asked.length&&/^(?:\(?[a-d]\)|[a-d][.:])\s+/i.test(s)&&!startsTask(s))break;
    if(/^(?:my thinking was|i (?:got|calculated|found|think|used)|we (?:get|find)|therefore|so|thus|substitute|plug in|step \d+)\b/i.test(s))continue;
    if(!startsTask(s)&&(thermoData(s)||/^neglect (?:the )?(?:cup |calorimeter )?heat\b/i.test(s))){
      add(given,s);
      continue;
    }
    if(/(?:×|÷|\d\s*[-+*/]\s*\d)/.test(s.split(/[=≈]/,1)[0])&&/[=≈]\s*[-+−.\d]/.test(s))continue;
    // Keep the topic on labeled review prompts and the constraints on
    // an answer. Splitting after the comma loses the subject of "explain".
    if(/^(?:for .+, explain\b|include (?:the )?(?:signs?|units?)\b)/i.test(bare(s))){
      add(asked,s);
      continue;
    }
    const [before,task]=taskParts(s);
    if(before&&known(before)&&!instruction(before))add(given,before);
    if(startsTask(task)||task.endsWith('?')){
      const [data,goal]=embedded(task);
      if(data)add(given,data);
      add(asked,goal);
    }else if(known(task)&&!/^(\d+\.?\d*\s*\w+|[A-Za-z]+)\s*:\s*$/.test(task)){
      if(asked.length&&/^[−+.-]?\d/.test(task)&&!/\s(?:of|at|in|per|is|are|and|from|to)\b/i.test(task))continue;
      add(given,task);
    }
  }
  return result;
}
