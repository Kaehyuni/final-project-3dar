// Find lowered glyphs by their position on a line. OCR often labels them as punctuation.
// Use offsets into the original text so paragraphs, measurements and units stay intact.
export function subscriptCandidates({text,blocks}) {
  const hits=[];
  let cursor=0;
  for(const block of blocks??[])for(const paragraph of block.paragraphs)for(const line of paragraph.lines){
    const raw=line.text?.trim();
    const offset=raw?text.indexOf(raw,cursor):cursor;
    if(offset<0)continue;
    const before=hits.length;
    cursor=offset;
    const symbols=line.words.flatMap(word=>word.symbols??[]);
    const base=line.baseline;
    for(const [i,s] of symbols.entries()){
      while(cursor<text.length&&/\s/.test(text[cursor]))cursor++;
      if(!s.text||!text.startsWith(s.text,cursor)){
        hits.length=before;
        break;
      }
      const start=cursor;
      cursor+=s.text.length;
      if(!base||!i||!/^\d$|^[,;:.]$/.test(s.text))continue;
      const prev=symbols[i-1], next=symbols[i+1], b=s.bbox, a=prev.bbox;
      if(!/^[A-Z)]$/.test(prev.text)&&!(/^[a-z]$/.test(prev.text)&&/^[A-Z]$/.test(symbols[i-2]?.text)))continue;
      const h=a.y1-a.y0, height=b.y1-b.y0;
      const y=base.y0+(base.y1-base.y0)*(b.x0-base.x0)/Math.max(1,base.x1-base.x0);
      if(h<10||b.x0-a.x1>h*.26||b.x0<a.x1-h*.12||height<h*.43||height>h*.9||
         b.y1<y+h*.13||b.y0<a.y0+h*.32||b.x1-b.x0<height*.28||b.x1-b.x0>height)continue;
      const join=next&&/^[A-Z]$/.test(next.text)&&next.bbox.x0-b.x1<h*.32;
      const end=join ? cursor+(text.slice(cursor).match(/^[ \t]*/)[0].length) : cursor;
      hits.push({start,end,bbox:b,original:s.text});
      if(hits.length>64)return [];
    }
    if(raw)cursor=offset+raw.length;
  }
  return hits;
}

export function restoreSubscripts(text,hits,recognition){
  // Each crop was centered in its own 48px cell. Locate recognized
  // digits by position, even if another cell was skipped or split in two.
  if(recognition.blocks?.length){
    const cells=hits.map(()=>[]);
    for(const block of recognition.blocks)for(const para of block.paragraphs)for(const line of para.lines){
      for(const word of line.words)for(const s of word.symbols??[]){
        if(!s.bbox)continue;
        const center=(s.bbox.x0+s.bbox.x1)/2;
        const i=Math.round((center-36)/48);
        if(cells[i]&&Math.abs(center-36-i*48)<18)cells[i].push(s);
      }
    }
    for(let i=hits.length-1;i>=0;i--){
      const {start,end,original}=hits[i];
      if(cells[i].length!==1)continue;
      const {text:digit,confidence}=cells[i][0];
      if(!(confidence>=80)||!/^\d$/.test(digit)||(/\d/.test(original)&&original!==digit))continue;
      text=text.slice(0,start)+'₀₁₂₃₄₅₆₇₈₉'[Number(digit)]+text.slice(end);
    }
    return text;
  }
  const digits=recognition.text.replace(/\s/g,'');
  if(!hits.length||!(recognition.confidence>=80)||digits.length!==hits.length||!/^[0-9]+$/.test(digits))return text;
  // A disagreement with an already legible digit suggests alignment was lost.
  if(hits.some((h,i)=>/\d/.test(h.original)&&digits[i]!==h.original))return text;
  for(let i=hits.length-1;i>=0;i--){
    const {start,end}=hits[i];
    text=text.slice(0,start)+'₀₁₂₃₄₅₆₇₈₉'[Number(digits[i])]+text.slice(end);
  }
  return text;
}
