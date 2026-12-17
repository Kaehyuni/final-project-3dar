const clear=mark=>mark.score<=.12&&!mark.level;
const centered=(t,{base,height:h})=>Math.abs((t.top+t.bottom)/2-(base-.42*h))<.15*h;
const dash=(t,h)=>t.char==='−'&&!t.level&&t.height<.17*h&&t.width>3*t.height;
function operator(t,band){
  const h=band.height;
  return t.width>.55*h&&t.width<1.25*h&&centered(t,band)&&(dash(t,h)||
    t.char==='+'&&clear(t)&&t.height>.6*h&&t.height<1.2*h);
}

function halfBar(fraction,band){
  const h=band.height;
  const bar=fraction.find(t=>dash(t,h)&&centered(t,band));
  if(!bar||bar.width<.35*h||bar.width>.85*h)return;
  const top=fraction.find(t=>t.bottom<bar.top),bottom=fraction.find(t=>t.top>bar.bottom);
  if(top?.char!=='1'||top.level!=='high'||bottom?.char!=='2'||bottom.level!=='low')return;
  if([top,bottom].every(t=>t.score<=.14&&t.height>.45*h&&t.height<.83*h&&
    Math.min(t.right,bar.right)-Math.max(t.left,bar.left)+1>.75*t.width))return bar;
}

// Only for a quantum-number question. Read one complete choice at a time,
// including the sign and both levels of a printed fraction. A forbidden set
// is a legitimate distractor, so never "fix" values using quantum rules.
export function quantumTuple(band,raw){
  if(typeof raw!=='string'||!band?.marks)return;
  const {marks,base,height:h}=band;
  if(!(h>=13&&base>0)||![14,15].includes(marks.length))return;
  // OCR may merge fields or mistake the stacked fraction for one glyph.
  // It must still corroborate the three whole digits and final sign.
  const line=raw.replace(/\s+/g,'').replace(/[-—–]/g,'−');
  const read=/^(?:([A-Z])(\))?\(?|\()(\d),?(\d),?([+−]?)(\d),?([+−])(?:\d|½|1\/2)\)$/.exec(line);
  if(!read)return;
  const [,letter,rightParen,shell,subshell,rawSign,magnetic,rawSpin]=read;
  const [label,paren,open,n,c1,ell,c2]=marks;
  const [m,c3,spin,...fraction]=marks.slice(-7,-1);
  const sign=marks.length===15?marks[7]:null;
  const close=marks.at(-1);
  if(!clear(label)||!/^[A-Z]$/.test(label.char)||rightParen&&letter!==label.char)return;
  if(![paren,open,close].every(t=>clear(t)&&t.height>h&&t.top<base-h*.8&&t.bottom>base)
    ||paren.char!==')'||open.char!=='('||close.char!==')')return;
  if(![n,ell,m].every(t=>clear(t)&&t.height>=.8*h&&t.height<=1.2*h&&Math.abs(t.bottom-base)<.13*h))return;
  if(n.char!==shell||ell.char!==subshell||m.char!==magnetic)return;
  // Commas have no glyph template. Require three small, matching marks
  // crossing the baseline, rather than interpreting them as subscripts.
  if(![c1,c2,c3].every(t=>t.level==='low'&&t.top<base&&t.bottom>base+.12*h&&
    t.width<.3*h&&t.height>.24*h&&t.height<.48*h&&t.width<t.height&&
    Math.abs(t.height-c1.height)<=.1*h&&Math.abs(t.width-c1.width)<=.1*h))return;
  if(sign&&!operator(sign,band)||rawSign&&rawSign!==sign?.char||!operator(spin,band)||spin.char!==rawSpin)return;
  const bar=halfBar(fraction,band);
  if(!bar)return;
  // Only the fraction may share a horizontal span.
  const row=[...marks.slice(0,-4),bar,close];
  if(row.some((t,i)=>i&&(t.left<=row[i-1].right||t.left-row[i-1].right>1.3*h)))return;
  return label.char+') ('+n.char+', '+ell.char+', '+(sign?.char||'')+m.char+', '+spin.char+'½)';
}

// Require distinct, legible lowered letter shapes for both m labels.
function labels({base,height:h},ell,m1,l,m2,s,commas){
  const index=(m,t,name)=>m.char==='m'&&t.level==='low'&&t.letter?.char===name&&
    t.letter.score<=.14&&t.bottom>base+.2*h&&t.left-m.right<.3*h;
  return ell.char==='l'&&[ell,m1,m2].every(clear)&&index(m1,l,'l')&&index(m2,s,'s')&&
    commas.every(t=>t.top<base&&t.bottom>base+.06*h&&t.width<.3*h&&t.height>.2*h&&t.height<.48*h);
}

export function quantumLabels(text,bands){
  const heading=/\bquantum numbers\s+\(n,\s*[Il],\s*m[;,]\s*,?\s*m[;,]?\)/i;
  if(heading.test(text)){
    for(const band of bands){
      const marks=band.marks;
      for(let i=0;i+10<marks.length;i++){
        if(marks[i].char!=='(')continue;
        const [open,n,a,ell,b,m1,l,c,m2,s,close]=marks.slice(i,i+11);
        if(n.char==='n'&&close.char===')'&&[open,n,close].every(clear)&&labels(band,ell,m1,l,m2,s,[a,b,c]))
          return text.replace(heading,'quantum numbers (n, ℓ, mℓ, mₛ)');
      }
    }
    return text;
  }
  // The numerator may be extracted as a separate line before the four
  // assignments. Require all four equals signs and agreement on every digit.
  const match=/\bquantum number set n\s*\n\s*1\s*\n\s*(=[^\n]+)$/im.exec(text);
  if(!match)return text;
  const raw=/^=(\d),?[1lI]=(\d),m=([+−])(\d),m=([+−])>\.?$/.exec(match[1].replace(/\s+/g,'').replace(/[-—–]/g,'−'));
  if(!raw)return text;
  const rows=bands.filter((b,i)=>b.marks.length===25&&bands[i-1]?.marks.at(-1)?.char==='n'&&clear(bands[i-1].marks.at(-1)));
  if(rows.length!==1)return text;
  const band=rows[0],{marks:r,height:h}=band;
  if(!labels(band,r[4],r[9],r[10],r[16],r[17],[r[3],r[8],r[15]]))return text;
  for(const i of [0,5,11,18]){
    const a=r[i],b=r[i+1];
    if(!dash(a,h)||!dash(b,h)||Math.abs(a.left-b.left)>.1*h||Math.abs(a.right-b.right)>.1*h||
      b.top-a.top<.16*h||b.top-a.top>.45*h)return text;
  }
  if(![r[2],r[7],r[14]].every(clear)||![r[13],r[20]].every(t=>operator(t,band))||
    [2,7,13,14,20].some((i,j)=>r[i].char!==raw[j+1])||!halfBar(r.slice(21,24),band)||r[24].char!=='.')return text;
  const [,n,ell,sign,m,spin]=raw;
  return text.replace(match[0],'quantum number set n = '+n+', ℓ = '+ell+', mℓ = '+sign+m+', mₛ = '+spin+'½.');
}
