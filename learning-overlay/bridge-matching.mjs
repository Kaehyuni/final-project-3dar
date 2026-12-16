// Apply compatibility folding only to unambiguous print forms. In particular
// a blanket NFKC would turn cm² into cm2 and a superscript charge into "+".
const printForms=/[！-～ﬀ-ﬆ℃℉µ]/g;
const superscripts='⁰¹²³⁴⁵⁶⁷⁸⁹';
function exponent(token){
  return '^'+[...token].map(c=>c==='⁻'?'-':c==='⁺'?'+':superscripts.indexOf(c)).join('');
}

// Keep word and number boundaries. A line break may occur after a hyphen,
// around a unit or between a subscript and the next atom. Never join two
// numbers, guess an OCR glyph or turn a separated list into a decimal.
export function questionKey(text){
  return String(text??'').normalize('NFC')
    .replace(printForms,c=>c.normalize('NFKC'))
    .replace(/(?<=\p{L})\u00ad(?:[ \t]*\r?\n[ \t]*)?(?=\p{L})/gu,'')
    .replace(/[\s\u200b\u2060]+/g,' ').trim()
    .replace(/[‘’ʼ]/g,"'").replace(/[“”]/g,'"')
    .replace(/[‐‑‒–—−﹣]/g,'-').replace(/[⋅∙]/g,'·')
    .replace(/º(?= ?[CF]\b)/g,'°')
    .replace(/(?<=\d) ?[x*✕] ?(?=10 ?(?:\^|[⁺⁻⁰¹²³⁴⁵⁶⁷⁸⁹]))/g,'×')
    .replace(/(?<=10) ?[⁺⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g,s=>exponent(s.trim()))
    .replace(/(?<=m) ?[²³](?![⁰¹²³⁴⁵⁶⁷⁸⁹])/g,s=>exponent(s.trim()))
    .replace(/(?<=[A-Za-z)]) (?=[₀-₉])/g,'')
    .replace(/[₀-₉]/g,d=>String(d.charCodeAt(0)-0x2080))
    .replace(/ ?([!?;:()[\]{}°%·×÷^=≈+<>→⟶⇒⟹↔⇌/−-]) ?/g,'$1')
    .replace(/<->/g,'↔').replace(/(?<![<\-])(?:--?>|=>)|[⟶⇒⟹]/g,'→')
    .replace(/ ?([.,]) ?/g,(s,p,i,q)=>s.length>1&&/\d/.test(q[i-1])&&/\d/.test(q[i+s.length])?p+' ':p)
    .replace(/(?<=\d) (?=[A-Zμ]|m(?:g|L|M|ol|m)|mmol|nm|cm|kg|kJ|kPa|g\b|atm\b|torr\b|u\b|eV\b)/g,'')
    .replace(/[?!]$|(?<!\d)\.$|(?<=[A-Z]\d{1,3})\.$/,'');
}

// The second index is for image review ONLY. These are retrieval signatures,
// not substitutions to apply to a question. Missing superscripts, atoms and
// charges cannot be inferred from OCR. Keep all clear measurements (including
// precision, sign and unit case) and compare legible powers separately.
export function scanSignature(key,powers=[]){
  return key
    .replace(/(?<=\d) ?[x*✕] ?(?=10)/g,'×')
    .replace(/(?<=×|units of )10(?:\^([+-]?\d+)|[27]([+-]\d+)|\d?\*+|[°%])?(?![\d^+-]|\.\d)/g,
      (_,power,partial)=>{powers.push(power||partial||'');return '10^#';})
    .replace(/(?<=m)(?:\^?([23])|[?>])\.?(?!\d)/g,
      (_,power)=>{powers.push(power||'');return '^#';})
    // A dash can be a broken arrow or multiplication dot. Keep minus signs
    // on numbers, including after an assignment or a colon.
    .replace(/[→·]/g,'-').replace(/≈/g,'=')
    .replace(/¢(?=c=)/g,'').replace(/\|/g,'I')
    .replace(/(?:A|Δ)H(?:ᵥₐₚ|vap|va,)/g,'ΔHvap').replace(/\bAH\b/g,'ΔH')
    // Keep possible OCR damage local to formula tokens. A match here can
    // only provide the original printed stem for the student to compare.
    .replace(/CI\b/g,'Cl').replace(/\bCl⁻/g,'Cl').replace(/\bAg[⁺*]/g,'Ag')
    .replace(/(?<![a-z])H(?:2O|20O?|O)(?![a-z\d])/g,'H_O')
    .replace(/(?:Al2O3|ALO(?:3|,))(?=\(s\))/g,'Al_O_')
    .replace(/\bO,(?=[.?!])/g,'O2').replace(/\bCO27(?=\?)/g,'CO2')
    .replace(/(?<!\d) | (?!\d)/g,'');
}

// Neither index receives the question, signature or full digest. Only the
// first byte chooses a static asset. Recheck every candidate in this browser.
async function candidates(key,prefix,fetcher){
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key)));
  const bucket=digest[0].toString(16).padStart(2,'0');
  const response=await fetcher('/data/bridge-questions/'+prefix+bucket+'.bin',{credentials:'omit',signal:AbortSignal.timeout(4500)});
  if(!response.ok)return [];
  const data=new DataView(await response.arrayBuffer());
  const stride=12;
  if(data.byteLength%stride)return [];
  const target=new DataView(digest.buffer).getBigUint64(0);
  let lo=0,hi=data.byteLength/stride;
  while(lo<hi){
    const mid=(lo+hi)>>>1;
    if(data.getBigUint64(mid*stride)<target)lo=mid+1;
    else hi=mid;
  }
  const codes=[];
  for(let offset=lo*stride;offset<data.byteLength&&data.getBigUint64(offset)===target;offset+=stride){
    codes.push(data.getUint32(offset+8));
  }
  return codes;
}

export async function findPrinted(text,resolve,fetcher=globalThis.fetch){
  const key=questionKey(text);
  if(key.length<12||key.length>2000||!globalThis.crypto?.subtle)return null;
  for(const code of await candidates(key,'',fetcher)){
    const plan=await resolve(code);
    if(plan?.steps?.length&&questionKey(plan.question)===key)return plan;
  }
  return null;
}

// An image can suggest a single published question for explicit review.
// No worksheet, result, correction or executable plan is returned here.
export async function suggestPrinted(text,resolve,cards=[],fetcher=globalThis.fetch){
  const key=questionKey(text);
  if(key.length<24||key.length>2000||!/[a-z]{3}/.test(key)||!globalThis.crypto?.subtle)return null;
  const powers=[];
  const signature=scanSignature(key,powers);
  const matches=new Map();
  function consider(question){
    const other=questionKey(question),expected=[];
    if(scanSignature(other,expected)!==signature||expected.length!==powers.length)return;
    if(powers.some((value,i)=>value&&value!==expected[i]))return;
    matches.set(other,question);
  }
  for(const card of cards)consider(card.problem);
  const codes=await candidates(signature,'ocr-',fetcher);
  if(codes.length>8)return null;
  for(const code of codes){
    const plan=await resolve(code);
    if(!plan?.steps?.length)return null;
    consider(plan.question);
  }
  if(matches.size!==1||matches.has(key))return null;
  return {question:matches.values().next().value,needsConfirmation:true};
}
