// Calculator screens contain other equations (history, a worked explanation)
// and many isolated keypad digits. Treat only the display as student work.
const keypad=/^[^\dA-Za-z]{0,4}(7\s*8\s*9|4\s*5\s*6|1\s*2\s*3)\s*[+\-*/−÷×=()xX][+\-*/−÷×=()xX\s]{0,5}$/;
const number=/^[+−-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+−-]?\d+)?$/;
const operand=/^[\d.()\s+*/÷×xX−^eE-]+$/;
const expression=text=>operand.test(text)&&/\d/.test(text)&&/[\d)]\s*[+*/÷×xX−^-]\s*[+−-]?[.(\d]/.test(text);
const normalize=text=>text.replace(/\s/g,'').replace(/[xX×]/g,'*').replace(/÷/g,'/').replace(/−/g,'-');

export function calculatorDisplay(data){
  const lines=data.blocks?.flatMap(block=>block.paragraphs.flatMap(p=>p.lines))||
    data.text.split('\n').map(text=>({text,confidence:data.confidence}));
  const rows=lines.map(line=>({...line,text:line.text.trim()})).filter(line=>line.text);
  const label=rows.findIndex(row=>/^math expression\b/i.test(row.text));
  const settings=rows.findIndex(row=>/^(operation|answer format)\b/i.test(row.text));
  const keys=rows.filter(row=>keypad.test(row.text));
  const distinct=new Set(keys.map(row=>row.text.replace(/\D/g,'')));
  const title=rows.slice(0,3).some(row=>/^.{0,5}\bcalculator\b.{0,8}$/i.test(row.text));
  const labelled=label>=0&&(settings>label||title);
  if(!labelled&&!((title||settings>=0)&&keys.length)&&distinct.size<2)return null;
  const display=keys.length?rows.slice(0,rows.indexOf(keys[0])):rows;
  // Do not drop a question from a worksheet containing an embedded calculator.
  if(display.slice(0,labelled?label:undefined).some(row=>row.text.length>60||row.text.includes('?')))return null;
  const field=labelled?display.slice(label+1,settings>label?settings:label+2):
    display.filter(row=>/\d/.test(row.text)&&/^[\d.()\s+*/÷×xX−^eE=\-]+$/.test(row.text));
  // Result must be a single number, never a keypad row or a later numbered step.
  const result=labelled?display.slice(settings>label?settings+1:label+2).find(row=>number.test(row.text)):null;
  if(!labelled&&field.length===2&&number.test(field[1].text)&&expression(field[0].text)){
    return {field:[field[0]],result:field[1]};
  }
  return {field,result};
}

export function readDisplay({field,result},focused){
  const original=field.map(line=>line.text).join('\n');
  let input=original;
  const inputScore=field.reduce((min,line)=>Math.min(min,line.confidence??0),100);
  const confidence=Math.min(inputScore,result?.confidence??100);
  let uncertain=!field.length||confidence<75;
  if(focused){
    const second=focused.text.trim();
    if(normalize(second)!==normalize(original)){
      uncertain=true;
      if(expression(second)&&focused.confidence>=75&&focused.confidence>inputScore)input=second;
    }
  }
  // Two numbers on separate lines could be a fraction or unrelated values.
  // Never supply an operator by inferring it from the reported answer.
  const parts=input.split('=');
  if(!expression(parts[0].trim())||parts.length>2||parts.length===2&&!number.test(parts[1].trim()))uncertain=true;
  const text=result&&input&&!input.includes('=')?input+' = '+result.text:input||result?.text||'';
  return {text,confidence:field.length?confidence:0,calculator:true,uncertain};
}

// Some fonts make ÷ read as +. Require three separate ink bands showing
// two centered dots and a full-width bar. Never infer an operator from an answer.
export function divisionGlyph({data,width,height}){
  const gray=i=>(data[i]+data[i+1]+data[i+2])/3;
  const background=(gray(0)+gray((width-1)*4)+gray(data.length-4*width)+gray(data.length-4))/4;
  const bands=[];
  let band;
  for(let y=0;y<height;y++){
    let left=width,right=-1;
    for(let x=0;x<width;x++){
      if(Math.abs(gray((x+y*width)*4)-background)<128)continue;
      left=Math.min(left,x);right=x;
    }
    if(right<0){band=null;continue;}
    if(!band){
      band={left,right};bands.push(band);
    }
    band.left=Math.min(band.left,left);
    band.right=Math.max(band.right,right);
  }
  const dot=b=>b.right-b.left+1<width*.53&&Math.abs(b.left+b.right+1-width)<width*.3;
  return bands.length===3&&dot(bands[0])&&dot(bands[2])&&bands[1].right-bands[1].left+1>=width*.72;
}

// A lowercase g can be read as the last digit 9. Flag the lowered glyph
// for human review rather than silently changing either number or unit.
export function loweredDigit(lines){
  return lines?.some(line=>{
    const symbols=line.words.flatMap(word=>word.symbols??[]);
    return symbols.some(({text,bbox:b},i)=>{
      const prev=symbols[i-1];
      if(text!=='9'||!prev||!/^\d$/.test(prev.text))return false;
      const a=prev.bbox,h=a.y1-a.y0;
      return h>8&&b.y1>a.y1+h*.15&&b.y0>a.y0+h*.15&&b.x0>a.x1+h*.15;
    });
  })??false;
}

export function checkDivisions(text,lines,source){
  if(!text.includes('+')||!lines)return text;
  const marks=lines.flatMap(l=>l.words.flatMap(w=>w.symbols??[])).filter(s=>s.text==='+');
  if(marks.length>24||marks.length!==text.split('+').length-1)return text;
  const ctx=source.getContext('2d');
  let i=0;
  return text.replace(/\+/g,()=>{
    const {x0,y0,x1,y1}=marks[i++].bbox;
    const w=x1-x0,h=y1-y0;
    if(w<7||h<7||w>120||h>120||w/h>2||h/w>1.5)return '+';
    return divisionGlyph(ctx.getImageData(x0,y0,w,h))?'÷':'+';
  });
}

// Stretch only the middle 99% of pixel values. Ignore isolated noise and
// leave an almost uniform (e.g. blank) image alone instead of inventing ink.
export function enhanceContrast(pixels){
  const counts=new Uint32Array(256);
  for(let i=0;i<pixels.length;i+=4){
    const value=Math.round((pixels[i]*3+pixels[i+1]*6+pixels[i+2])/10);
    pixels[i]=value;
    counts[value]++;
  }
  const cutoff=pixels.length/4*.005;
  let low=0,high=255,sum=0;
  while(low<255&&(sum+=counts[low])<cutoff)low++;
  sum=0;
  while(high>0&&(sum+=counts[high])<cutoff)high--;
  const range=high-low;
  const invert=counts.slice(0,128).reduce((a,b)=>a+b,0)>pixels.length/8;
  for(let i=0;i<pixels.length;i+=4){
    const value=range<10?pixels[i]:(pixels[i]-low)*255/range;
    pixels[i]=pixels[i+1]=pixels[i+2]=invert?255-value:value;
  }
}
