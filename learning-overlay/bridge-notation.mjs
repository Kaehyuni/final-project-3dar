import {formulaAtoms} from './bridge-atoms.mjs';
import {quantumTuple,quantumLabels} from './bridge-quantum-notation.mjs';

// A second, local reading of typeset math. Tesseract supplies the prose. Use
// the source pixels for symbols that can be smaller than a punctuation mark.
const size=14;
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789()+→Δ°−=[]?σπ';
const labelLetters=[...'abcdefghijklmnopqrstuvwxyz','ln','rxn'];
let templates;

// Collect ink by connectivity, not by OCR offsets. Touching bounding boxes
// can belong to separate glyphs (e.g. a sloping H and a low index).
function components({data,width:w,height:h},threshold=560){
  const mask=new Uint8Array(w*h);
  let ink=0;
  for(let i=0;i<mask.length;i++){
    if(data[4*i+3]>128&&data[4*i]+2*data[4*i+1]+data[4*i+2]<threshold){mask[i]=1;ink++;}
  }
  if(ink>mask.length*.32)return [];
  const queue=new Int32Array(ink);
  const marks=[];
  for(let i=0;i<mask.length;i++){
    if(!mask[i])continue;
    let n=1,left=w,top=h,right=0,bottom=0;
    mask[i]=0;
    queue[0]=i;
    for(let j=0;j<n;j++){
      const k=queue[j],x=k%w,y=(k/w)|0;
      left=Math.min(x,left);right=Math.max(x,right);
      top=Math.min(y,top);bottom=Math.max(y,bottom);
      for(let v=-w;v<=w;v+=w){
        for(let u=-1;u<=1;u++){
          const next=k+v+u;
          if(x+u>=0&&x+u<w&&mask[next]){queue[n++]=next;mask[next]=0;}
        }
      }
    }
    if(n<3)continue;
    const width=right-left+1,height=bottom-top+1;
    const mark={left,right,top,bottom,width,height,area:n};
    if(width<=140&&height<=120)mark.ink=queue.slice(0,n);
    marks.push(mark);
    if(marks.length>6500)return [];
  }
  return marks;
}

export function glyphFeature(box,w){
  const pixels=new Float32Array(size*size);
  const sx=size/box.width,sy=size/box.height;
  // A compressed subscript may be only a few pixels wide. Spread each
  // pixel's weight across its enlarged footprint to avoid holes in the ink.
  const samples=Math.ceil(Math.max(sx,sy)),weight=sx*sy/(samples*samples);
  for(const k of box.ink)for(let a=0;a<samples;a++)for(let b=0;b<samples;b++){
    const x=(k%w-box.left+(a+.5)/samples)*sx-.5;
    const y=(((k/w)|0)-box.top+(b+.5)/samples)*sy-.5;
    const i=Math.floor(x),j=Math.floor(y);
    for(let v=j;v<=j+1;v++)for(let u=i;u<=i+1;u++){
      if(v<0||v>=size||u<0||u>=size)continue;
      pixels[v*size+u]+=weight*(1-Math.abs(u-x))*(1-Math.abs(v-y));
    }
  }
  return {pixels,aspect:box.width/box.height};
}

// Generate references on the device. No student material or specific
// chemical formulas are used to build the glyph vocabulary.
function fontSamples(){
  const samples=[];
  const canvas=document.createElement('canvas');
  const stride=90;
  canvas.width=stride*alphabet.length;canvas.height=90;
  const c=canvas.getContext('2d',{willReadFrequently:true});
  for(const face of ['"Times New Roman"','Georgia','Arial']){
    for(const style of ['','italic','bold','bold italic']){
      c.clearRect(0,0,canvas.width,canvas.height);
      c.font=style+' 48px '+face;
      for(let i=0;i<alphabet.length;i++)c.fillText(alphabet[i],stride*i+12,58);
      const marks=components(c.getImageData(0,0,canvas.width,canvas.height));
      for(const m of marks){
        const char=alphabet[Math.floor(m.left/stride)];
        if(m.height<7||m.width<3||!m.ink)continue;
        samples.push({...glyphFeature(m,canvas.width),char});
      }
    }
  }
  // Bold math fonts sometimes join adjacent letters into one component.
  for(const face of ['"Times New Roman"','Georgia','Arial']){
    for(const text of ['ΔH','rxn','kJ','ln']){
      for(const style of ['','italic','bold','bold italic']){
        c.clearRect(0,0,180,90);
        c.font=style+' 44px '+face;
        c.fillText(text,8,60);
        const parts=components(c.getImageData(0,0,180,90));
        if(!parts.length)continue;
        const left=Math.min(...parts.map(b=>b.left)),top=Math.min(...parts.map(b=>b.top));
        const width=Math.max(...parts.map(b=>b.right))-left+1,height=Math.max(...parts.map(b=>b.bottom))-top+1;
        samples.push({...glyphFeature({left,top,width,height,ink:parts.flatMap(b=>[...b.ink])},180),char:text});
      }
    }
  }
  canvas.width=canvas.height=0;
  return samples;
}

function classify(box,width,options=null){
  if(!box.ink||box.width<2||box.height<4)return {char:'?',score:1};
  const {pixels,aspect}=glyphFeature(box,width);
  templates??=fontSamples();
  let char='?',score=1;
  for(const ref of templates){
    if(options&&!options.includes(ref.char))continue;
    const ratio=aspect/ref.aspect;
    if(ratio<.54||ratio>1.85)continue;
    let error=Math.abs(1-ratio)*.17*size*size;
    for(let i=0;i<pixels.length;i++){
      const diff=pixels[i]-ref.pixels[i];
      error+=diff*diff;
    }
    error/=pixels.length;
    if(error<score){score=error;char=ref.char;}
  }
  return {char,score};
}

// A faint diagonal bridge can join a lowered digit to a closing parenthesis.
// Try a darker threshold locally. Accept only two distinct, legible shapes.
function separateIndex(m,image,band){
  const h=band.height;
  if(!m.ink||m.height<h*1.16||m.width<h*.6||m.bottom<band.base+h*.17)return [m];
  const {width,height}=m,data=new Uint8ClampedArray(width*height*4);
  for(const k of m.ink){
    const i=((k/image.width|0)-m.top)*width+k%image.width-m.left;
    data.set(image.data.subarray(k*4,k*4+4),i*4);
  }
  for(const threshold of [425,310]){
    const parts=components({data,width,height},threshold).sort((a,b)=>a.left-b.left);
    if(parts.length!==2)continue;
    const [index,paren]=parts;
    if(index.height>.84*h||index.height<.4*h||paren.height<h||index.top<paren.top+.4*h)continue;
    const digit=classify(index,width,'0123456789'),close=classify(paren,width);
    if(close.char!==')'||close.score>.09||digit.score>.10)continue;
    for(const part of parts){
      part.left+=m.left;part.right+=m.left;part.top+=m.top;part.bottom+=m.top;
      part.ink=part.ink.map(k=>(m.top+(k/width|0))*image.width+m.left+k%width);
    }
    return parts;
  }
  return [m];
}

export function pictureRows(image){
  const marks=components(image);
  const bands=[];
  for(const mark of marks){
    let band=bands.at(-1);
    if(!band||band.bottom+2<mark.top){
      band={top:mark.top,bottom:mark.bottom,marks:[]};
      bands.push(band);
    }
    band.bottom=Math.max(band.bottom,mark.bottom);
    band.marks.push(mark);
  }
  for(const band of bands){
    band.marks.sort((a,b)=>a.left-b.left);
    const large=band.marks.filter(m=>m.height>=12&&m.height<115&&m.width>=m.height*.22);
    // Find the dominant baseline and cap height, ignoring descenders,
    // brackets and the tops of stacked fractions.
    let votes=0;
    const hist=new Map();
    for(const m of large){
      const y=m.bottom;
      for(let j=y-1;j<=y+1;j++){
        const n=(hist.get(j)||0)+(j===y?2:1)*Math.min(m.width,m.height);
        hist.set(j,n);
        if(n>votes){band.base=j;votes=n;}
      }
    }
    // A reaction can contain more low indices and tall parentheses than
    // baseline letters. Use full-size letters as an independent anchor.
    const caps=large.filter(m=>m.width>=m.height*.72&&m.width<m.height*1.4&&m.height>=.57*(band.bottom-band.top));
    if(caps.length>=2&&large.filter(m=>m.height>caps[0].height*1.21&&m.width<m.height*.4).length>=2){
      band.base=caps.map(m=>m.bottom).sort((a,b)=>a-b)[caps.length>>1];
    }
    const tall=large.filter(m=>Math.abs(m.bottom-band.base)<3).map(m=>m.height).sort((a,b)=>a-b);
    const h=band.height=tall[Math.floor(tall.length*.9)]||0;
    if(h<13||band.bottom-band.top>h*3.4)continue;
    band.marks=band.marks.flatMap(m=>separateIndex(m,image,band));
    for(const m of band.marks){
      const drop=(m.bottom-band.base)/h;
      if(m.height<.16*h&&m.width>h*(drop<-.55 ? .21 : .34)&&m.width>=2*m.height)m.char='−';
      else if(m.height<.24*h&&m.width<h*.3&&drop>-.19&&drop<.15)m.char='.';
      else if(drop>.14&&m.height<=.84*h){
        Object.assign(m,classify(m,image.width,'0123456789xyzfrnrxn'));
        // Keep letter candidates separate so 'o' cannot displace an atom count.
        m.letter=classify(m,image.width,labelLetters);
        m.level='low';
      }else if(drop<-.32&&m.height<.8*h){
        Object.assign(m,classify(m,image.width,'0123456789+°'));
        m.level='high';
      }else Object.assign(m,classify(m,image.width));
      if(m.char==='−'&&drop<-.55)m.level='high';
      if(m.char==='0'&&m.width>m.height*.83&&m.level===undefined)m.char='O';
      // A cap-height ring on the baseline cannot be a degree superscript.
      if(m.char==='°'&&!m.level&&m.height>=.85*h&&Math.abs(drop)<.12)m.char='O';
      delete m.ink;
    }
  }
  return bands;
}

const digits='₀₁₂₃₄₅₆₇₈₉';
const powers='⁰¹²³⁴⁵⁶⁷⁸⁹';
const overlap=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)+1;
const ordinal=m=>m.char==='−'?'⁻':m.char==='+'?'⁺':powers[m.char];
function glyphText(m){
  if(m.level==='high')return ordinal(m)??m.char;
  if(m.level==='low')return digits[m.char]??'_'+m.char;
  return m.char;
}

// Heat labels may have adjacent letters joined in bold type. Require
// independent shape evidence for the base and *every* lowered letter.
function heatLabel(marks){
  const first=marks.findIndex(m=>m.level==='low');
  if(first<1||first>3)return;
  const base=marks.slice(0,first).map(m=>m.char).join('');
  if(!/^\(?(?:q|ΔH)$/.test(base))return;
  let end=first,index='';
  while(marks[end]?.level==='low'){
    const letter=marks[end].letter??marks[end];
    if(!(letter.score<=.17))return;
    index+=letter.char;
    end++;
  }
  if(!/^(?:soln|surr|sys|cal|rxn)$/.test(index))return;
  const suffix=marks.slice(end).map(m=>m.char).join('');
  if(!/^\)?\.?$/.test(suffix)||base.startsWith('(')!==suffix.startsWith(')'))return;
  if(marks.some(m=>m.level==='high'||!m.level&&m.score>.17))return;
  return base+'_'+index+suffix;
}

function groups(band){
  const runs=[];
  for(const m of band.marks){
    let run=runs.at(-1);
    const gap=run?(m.left-run.right)/band.height:Infinity;
    // The leading serif of an italic capital may lean over a word space.
    const startsToken=run&&gap>.22&&/^[A-Z]$/.test(m.char)&&/^[a-z]$/.test(run.marks.at(-1).char)&&
      !run.marks.some(prev=>prev.level||prev.char==='('||/^[A-Z]$/.test(prev.char)&&prev.height>band.height*.85);
    if(!run||gap>.34||startsToken){
      run={marks:[],left:m.left,right:m.right};
      runs.push(run);
    }
    run.marks.push(m);run.right=Math.max(run.right,m.right);
  }
  for(const run of runs){
    const marks=run.marks;
    run.heat=heatLabel(marks);
    if(run.heat)continue;
    // A lowered italic i has a disconnected dot above its stem. Neither
    // component is independently a digit, even when the stem resembles 1.
    if(marks.length===3&&/^[A-Z]$/.test(marks[0].char)){
      const stem=marks.slice(1).find(m=>m.level==='low');
      const dot=marks.slice(1).find(m=>m!==stem);
      if(stem&&stem.height<band.height*.65&&stem.width<stem.height*.7&&
        dot.height<band.height*.2&&dot.width<band.height*.23&&dot.bottom<stem.top&&
        Math.abs(dot.left-stem.left)<band.height*.24){
        run.text=marks[0].char+'_i';
        continue;
      }
    }
    // Require independently legible shapes. A missed glyph must not shift
    // the indices of every following formula.
    if(marks.some(m=>!m.char||m.score>.17))continue;
    const bar=marks.find(m=>m.char==='−'&&!m.level);
    if(bar&&marks.length===3){
      const above=marks.find(m=>m.bottom<bar.top),below=marks.find(m=>m.top>bar.bottom);
      if(above&&below&&[above,below].every(m=>/^\d$/.test(m.char)&&overlap(m,bar)>.6*m.width)){
        run.text=above.char+'/'+below.char;
        continue;
      }
    }
    if(bar&&marks.length>=2&&marks[1].char==='−'&&overlap(marks[0],marks[1])>.8*bar.width){
      if(marks.length===2)run.text='=';
      if(marks.length===4&&marks[2].char==='?'&&marks[3].char==='.')run.text='= ?';
      continue;
    }
    let value=marks.map(glyphText).join('');
    // A subscript can extend to the left of a superscript. The degree
    // sign and the label are on separate writing levels.
    value=value.replace(/ΔH(?:_r°_x_n|°_r_x_n)/g,'ΔH°_rxn').replace(/ΔH°f/g,'ΔH°_f');
    if(marks.at(-2)?.height<band.height*.84)value=value.replace(/\(S\)$/,'(s)');
    run.text=value;
  }
  return runs;
}

function validFormula(text){
  if(!text||text.length>65)return false;
  const formula=text.replace(/\((?:aq|g|l|s)\)$/,'').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]*[⁺⁻]$/,'');
  if(/_[a-z]/.test(formula)&&!/^([A-Z][a-z]?_[xyz])+$/.test(formula))return false;
  return Boolean(formulaAtoms(formula.replace(/_[xyz]/g,'')));
}

function reaction(text){
  const parts=text.split(' → ');
  return parts.length===2&&parts.every(side=>side.split(' + ').every(term=>
    validFormula(term.replace(/^(?:[1-9]\d?\/[1-9]\d? |[1-9]\d?)/,''))));
}

// Only accept a complete stand-alone expression. Reject unknown operators,
// measurements and states rather than extrapolating products or coefficients.
function equationLine(runs,original){
  const arrow=runs.some(r=>r.text==='→');
  const enthalpy=runs.findIndex(r=>r.text?.startsWith('ΔH°'));
  if(!arrow&&enthalpy<0)return;
  const first=arrow?0:enthalpy;
  if(first>1||first===1&&runs[0].right-runs[0].left>16)return;
  if(runs.slice(first).some(r=>!r.text))return;
  const result=[];
  if(arrow){
    const part=runs.slice(0,enthalpy<0?runs.length:enthalpy).map(r=>r.text).join(' ');
    if(!reaction(part.replace(/^\d+\. /,'')))return;
    result.push(part);
  }
  if(enthalpy>=0){
    const [label,equals,...tail]=runs.slice(enthalpy).map(r=>r.text);
    const tag=/^ΔH°(?:_[a-z]+|[₀-₉]+)?(?:\[(.+)\])?$/.exec(label);
    if(!tag||tag[1]&&!validFormula(tag[1]))return;
    if(equals==='= ?'&&!tail.length)result.push(label+' = ?');
    else{
      if(equals!=='='||!original)return;
      const unit=tail.pop(),number=tail.join('');
      // Keep a unit suffix from the text layer. If the last letters were
      // clipped, require a complete kJ shape and independent digit evidence.
      // A reconstructed equation always goes to visual review.
      const printed=original.match(/k+j(\/mol)?\s*$/i);
      if(!printed&&(unit!=='kJ'||!original.replace(/\D/g,'').endsWith(number.replace(/\D/g,''))))return;
      if(!unit?.startsWith('kJ')||!/^[−+]?\d{1,6}(?:\.\d{1,6})?$/.test(number))return;
      result.push(label+' = '+number+' kJ'+(printed?.[1]||''));
    }
  }
  return result.join('    ');
}

function inlineFormula(value){
  if(!value)return false;
  const core=value.replace(/^\(/,'').replace(/\)?\.?$/,'');
  if(/^(?:ΔH°_(?:rxn|f)|[A-Z]_[ifxyz])$/.test(core))return true;
  return /[₀-₉⁺⁻_]/.test(core)&&validFormula(core);
}

// When the OCR word includes punctuation, a raised digit can be mistaken for
// that punctuation. Cross-check the original word against its own ink only.
function scienceWord(raw,marks,before,after,source){
  const clear=m=>m.score===undefined||m.score<=.17;
  const shape=marks.map(glyphText).join('');
  if(!marks.length)return;
  // Three parallel bars distinguish a triple bond from an equals sign.
  if(raw==='='&&/[A-Z]\s*$/.test(before)&&/^\s*[A-Z]/.test(after)&&marks.length===3&&
    marks.every(m=>m.char==='−'&&overlap(m,marks[0])>.85*m.width))return '≡';
  if(raw==='m'&&shape==='n'&&marks.every(clear)&&/^\s*=\s*\d+\s+energy level/i.test(after))return 'n';
  if(raw==='(AE)'&&marks[1]?.char==='Δ'&&clear(marks[1])&&/change in energy\s*$/i.test(before))return '(ΔE)';
  if(/^\(R[^\d\s]{1,3}$/.test(raw)&&/\bRydberg constant for energy\s*$/i.test(before)&&
    /^\s*=\s*\d/.test(after)&&shape.startsWith('(R')&&marks.length===4){
    // A thin italic H can break at its crossbar into two lowered stems.
    const [,,a,b]=marks;
    if(a.level==='low'&&b.level==='low'&&a.height>.5*marks[1].height&&
      Math.abs(a.height-b.height)<=1&&Math.abs(a.top-b.top)<=1&&b.left-a.right<.38*a.height&&
      a.width<=.55*a.height&&b.width<=.55*b.height)return '(R_H';
  }
  if(/^\(T[a-z]\)$/.test(raw)&&shape==='(Tf)'&&marks.every(clear)&&
    marks[2].bottom-marks[1].bottom>marks[1].height*.3)return '(T_f)';
  if(/^10\S{1,5}$/.test(raw)&&/\d\s*[×x]\s*$/.test(before)&&/^[1I]0[⁺⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]{1,3}$/.test(shape)&&
    marks.every(m=>clear(m)||m.level==='high'&&m.char==='1'&&m.width<=m.height*.5&&m.score<.28))return '10'+shape.slice(2);
  if(/\bisotopes?\b/i.test(source)&&/^[⁰¹²³⁴⁵⁶⁷⁸⁹]{1,3}(?:[A-Z][a-z]?)?$/.test(shape)&&marks.every(clear)){
    const atom=shape.match(/[A-Z][a-z]?$/)?.[0];
    if(atom?raw.endsWith(atom):/^\n[A-Z][a-z]?\b/.test(after))return shape;
  }
  if(/^IE[,;0-9]/.test(raw)&&/^IE[₀-₉]$/.test(shape.slice(0,3))&&marks.slice(0,3).every(clear))return shape.slice(0,3)+raw.slice(3);
  if(/\b(?:sigma|pi) \(/i.test(source)&&/^(?:[07go]|77|\((?:0|77)\))$/.test(raw)&&
    /^\(?[σπ]\)?$/.test(shape)&&marks.every(clear))return shape;
  // A semicolon or comma can be a separate low component at the right edge.
  const suffix=raw.match(/[,;:.]$/)?.[0]||'';
  const letters=marks.slice();
  const ionList=/\bisoelectronic species\b/i.test(source);
  if(suffix||ionList)while(letters.length>1&&letters.at(-1).height<marks[0].height*.45&&
    letters.at(-1).width<marks[0].height*.35)letters.pop();
  if(!letters.every(clear))return;
  const token=letters.map(glyphText).join('');
  if(ionList&&/^[OX][⁰¹²³⁴⁵⁶⁷⁸⁹]*[⁺⁻]$/.test(token)&&/^[OX0]/.test(raw))
    return token+(letters.length!==marks.length?',':'');
  if(suffix&&letters.length===marks.length)return;
  if(/^(?:sp|[1-7][spdf])/i.test(raw)&&/^(?:Sp[²³](?:d²?)?|(?:[1-7][Spdf][⁰¹²³⁴⁵⁶⁷⁸⁹]{1,2})+)$/.test(token))
    return token.toLowerCase()+suffix;
  if(!suffix||!/[₀-₉⁺⁻]/.test(token)||!/[A-Z]/.test(raw)||/\d\.\d/.test(raw))return;
  // I and lowercase l can be identical strokes. Only accept the latter
  // when the text engine independently reads the same element symbol.
  const formula=token.replace(/[A-Z]I/g,pair=>raw.includes(pair[0]+'l')?pair[0]+'l':pair);
  const core=formula.startsWith('(')&&formula.endsWith(')')?formula.slice(1,-1):formula;
  if(validFormula(core)||/^X[⁰¹²³⁴⁵⁶⁷⁸⁹]*[⁺⁻]$/.test(core))return formula+suffix;
}

function reviseLine(line,runs,band,source,lineStart){
  const words=line.words;
  let text=line.text.trim(),cursor=0;
  const ranges=[];
  for(const word of words){
    const start=text.indexOf(word.text,cursor);
    if(start<0)return;
    cursor=start+word.text.length;
    ranges.push({start,end:cursor,left:word.bbox.x0,right:word.bbox.x1-1});
  }
  // A pair of identical upright strokes in an oxidation state may scan
  // as two lowercase Ls. Require the strokes as well as the name context.
  text=text.replace(/\b([a-z]{3,})\(l{2,3}\)/gi,(original,name,at)=>{
    const index=ranges.findIndex(r=>r.start<=at&&r.end>=at+original.length);
    if(index<0||!/[₀-₉]|[A-Z][a-z]?[A-Z]|\b(?:solution|ions?|nitrate|oxide|chloride|sulfate)\b/.test(text))return original;
    const count=original.length-name.length-2;
    const run=runs.find(r=>overlap(r,ranges[index])>0&&r.marks.at(-count-2)?.char==='('&&r.marks.at(-1)?.char===')');
    if(!run)return original;
    const strokes=run.marks.slice(-count-1,-1);
    return strokes.every(m=>m.width<m.height*.23&&m.height>10&&Math.abs(m.height-strokes[0].height)<=1)?name+'('+'I'.repeat(count)+')':original;
  });
  const edits=[];
  // On a formation-enthalpy table the OCR engine can split a single
  // round bullet into two letters. Never remove an element or a coefficient.
  if(/^eo?\s+[A-Z].+\([gls]\):\s*[−+-]?\d.*kJ\/mol\b/.test(text)){
    const mark=band.marks[0];
    if(mark&&mark.width>=.32*band.height&&mark.height<=.55*band.height&&
      Math.abs(mark.width-mark.height)<=2&&mark.bottom<band.base-.1*band.height&&
      overlap(mark,ranges[0])>=.9*mark.width&&band.marks[1]?.left>mark.right+band.height)
      edits.push({start:0,end:ranges[0].end,value:'•'});
  }
  for(const {start,end,left,right} of ranges){
    const raw=text.slice(start,end);
    if(!/[A-Z0-9]|^[mgo=]$|^sp/.test(raw))continue;
    const marks=band.marks.filter(m=>overlap(m,{left,right})>.5*m.width);
    const value=scienceWord(raw,marks,text.slice(0,start),source.slice(lineStart+end),source);
    if(value&&value!==raw)edits.push({start,end,value});
  }
  // OCR sometimes splits a compound unit into several words. Check the
  // dash shape against the height of the whole unit, keeping subtraction.
  for(const match of text.matchAll(/\bk?J\/\(?k?g\s*[-−]\s*(?:[°*]\s*C|K)\)?/g)){
    const start=match.index,end=start+match[0].length;
    const parts=words.filter((_,i)=>ranges[i].start<end&&ranges[i].end>start);
    const unitMark=ranges.find(r=>r.start>=start&&r.end<=end&&/^[-−][°*]$/.test(text.slice(r.start,r.end)));
    if(unitMark){
      const marks=band.marks.filter(m=>overlap(m,unitMark)>.5*m.width);
      const [dot,degree]=marks;
      if(marks.length===2&&degree.char==='°'&&degree.level==='high'&&dot.height<band.height*.23&&
        Math.abs(dot.width-dot.height)<=Math.max(1,dot.width*.3)&&dot.bottom<band.base-band.height*.12){
        const unit=match[0].replace(/[-−][°*]/,'·°').replace(/\s/g,'');
        edits.push({start,end,value:unit.replace(/\/(k?g·°C)/,'/($1)')});
        continue;
      }
    }
    const symbol=parts.flatMap(word=>word.symbols??[]).find(s=>/^[-−]$/.test(s.text));
    if(!symbol?.bbox)continue;
    const {x0,x1,y0,y1}=symbol.bbox;
    const top=Math.min(...parts.map(w=>w.bbox.y0)),height=Math.max(...parts.map(w=>w.bbox.y1))-top;
    if(y1-y0<height*.22&&x1-x0<=1.4*(y1-y0)&&y1-y0<=1.4*(x1-x0)&&
      y0>top+height*.22&&y1<top+height*.73){
      edits.push({start,end,value:match[0].replace(/[-−]/,'·').replace(/\s/g,'')});
    }
  }
  for(const run of runs){
    if(!run.heat&&!inlineFormula(run.text))continue;
    const matched=ranges.filter(r=>overlap(run,r)>.45*(r.right-r.left+1));
    if(!matched.length)continue;
    const {start,left}=matched[0],{end,right}=matched.at(-1);
    if(edits.some(e=>e.start<end&&e.end>start))continue;
    if(left<run.left-10||right>run.right+10)continue;
    const raw=text.slice(start,end);
    if(run.heat){
      // Restrict the replacement to missing indices. Never overwrite
      // numbers, another variable, or an existing readable index.
      if(!/^\(?(?:q|[AΔ]H)[,;:.]*\)?\.?$/.test(raw))continue;
      if(/^\(?q/.test(raw)!==/^\(?q/.test(run.heat))continue;
      edits.push({start,end,value:run.heat});
      continue;
    }
    // Preserve prose and standalone numerical values. OCR punctuation or
    // a misplaced character in the formula is allowed to differ.
    if(/\d[.,]\d/.test(raw)||(!/[\p{Lu}]/u.test(raw)&&!(/^[A-Z]_i$/.test(run.text)&&/^[17][;,:]$/.test(raw)))||/[a-z]{4}/.test(raw))continue;
    if(raw!==run.text)edits.push({start,end,value:run.text});
  }
  // Look for variable labels split across several OCR words. Require both
  // the corresponding scientific term and matching marks in that span.
  const ink=match=>ranges.filter(r=>r.start>=match.index&&r.end<=match.index+match[0].length)
    .flatMap(r=>band.marks.filter(m=>overlap(m,r)>.5*m.width));
  const replace=(match,value)=>{
    const start=match.index,end=start+match[0].length;
    if(!edits.some(e=>e.start<end&&e.end>start))edits.push({start,end,value});
  };
  const planck=/\bPlanck/i.test(text)&&/\bJ\s*[-−]\s*[5s]\)[,.]?/.exec(text);
  if(planck){
    const [j,dot,s,close]=ink(planck);
    if(j?.char==='J'&&s?.char==='S'&&s.score<=.13&&close?.char===')'&&
      dot.width<=.25*j.height&&dot.height<=.25*j.height&&Math.abs(dot.width-dot.height)<=1&&
      dot.bottom<j.bottom-.14*j.height)replace(planck,planck[0].replace(/J\s*[-−]\s*[5s]/,'J·s'));
  }
  const heat=/\b(?:enthalp\w*|combustion)\b/i.test(text)&&/\(?[AΔ]H[?®",.°]+(?:\s+(?:[,.]+|[fF]x))?\)?:?(?!\w)/.exec(text);
  if(heat){
    const marks=ink(heat);
    const base=marks.map(m=>m.char).join('');
    const index=marks.filter(m=>m.level==='low');
    if(/formation/i.test(text)&&base.startsWith('(ΔH°f)')&&marks[4]?.char==='f'&&marks[4].bottom>marks[2].bottom+.2*band.height)
      replace(heat,'(ΔH°_f)'+(base.endsWith('+.')?':':''));
    if(/reaction|combustion/i.test(text)&&/^(?:ΔH°|\(.+\))/.test(base)&&index[0]?.char==='rxn'&&
      (index.length===1&&index[0].score<.12||index.length===2&&index[1].char==='n'&&base.startsWith('ΔH°')))
      replace(heat,base.startsWith('(')?'(ΔH°_rxn)':'ΔH°_rxn');
  }
  for(const {start,end,value} of edits.sort((a,b)=>b.start-a.start))text=text.slice(0,start)+value+text.slice(end);
  return text;
}

export function restoreNotation(data,bands){
  const lines=(data.blocks??[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines));
  let cursor=0;
  const located=[];
  for(const line of lines){
    const raw=line.text.trim();
    const start=data.text.indexOf(raw,cursor);
    if(!raw||start<0||!line.bbox)continue;
    cursor=start+raw.length;
    located.push({start,end:cursor,raw,line});
  }
  if(!located.length)return;
  let changed=false,review=false;
  const edits=[];
  for(const band of bands){
    if(band.height<13||!band.base||!band.marks.some(m=>m.level||m.char==='→')&&!/energy level|temperature/i.test(data.text))continue;
    const candidates=located.filter(({line:{bbox}})=>band.base>=bbox.y0&&band.base<=bbox.y1+3);
    const runs=groups(band);
    if(!candidates.length){
      // A failed word-to-text alignment is not proof that a line is absent.
      if(lines.some(l=>l.bbox&&band.base>=l.bbox.y0&&band.base<=l.bbox.y1+3))continue;
      const missing=equationLine(runs);
      if(!missing||!missing.includes('→'))continue;
      const next=located.find(l=>l.line.bbox.y0>band.bottom);
      const at=next?.start??data.text.length;
      edits.push({start:at,end:at,value:(at&&!data.text.slice(0,at).endsWith('\n')?'\n':'')+missing+'\n'});
      changed=review=true;
      continue;
    }
    if(candidates.length!==1)continue;
    const [{start,end,line,raw}]=candidates;
    const equation=equationLine(runs,raw);
    const tuple=/quantum numbers/i.test(data.text)&&quantumTuple(band,raw);
    const value=tuple||equation||reviseLine(line,runs,band,data.text,start);
    if(tuple||/\b(?:quantum numbers?|hybridization|isotopes|ionization energies|Rydberg|electron configuration|sigma bonds?)\b/i.test(data.text))review=true;
    if(value&&value!==raw){
      // A disagreement about an already visible digit or a decimal needs
      // confirmation, even when the full-page confidence was high.
      const numbers=s=>s.normalize('NFKC').replace(/[^\d.]/g,'');
      const originalDigits=numbers(raw);
      let next=0;
      for(const digit of numbers(value))if(originalDigits[next]===digit)next++;
      if(next<originalDigits.length)review=true;
    }
    if(equation||runs.some(r=>r.text==='→')||/[A-Z][,;](?:[A-Z0-9,;)]|\s|$)|\b[A-Z][a-z]?\?\*/.test(value||raw))review=true;
    if(!value||value===raw)continue;
    changed=true;
    edits.push({start,end,value});
  }
  if(!changed&&!review)return;
  let text=data.text;
  // An omitted reaction is inserted at the start of the following line.
  // Replace that line first, while its original offsets still point to it.
  for(const {start,end,value} of edits.sort((a,b)=>b.start-a.start||b.end-a.end)){
    text=text.slice(0,start)+value+text.slice(end);
  }
  if(/\bisotopes?\b/i.test(text))text=text.replace(/([⁰¹²³⁴⁵⁶⁷⁸⁹])\n([A-Z][a-z]?)\b/g,'$1$2');
  if(/\benergy level/i.test(text))text=text.replace(/\bn\s*\n+\s*=\s*(?=\d+\s+energy level)/gi,'n = ');
  if(/\bquantum numbers?\b/i.test(text))text=quantumLabels(text,bands);
  return {text,review};
}
