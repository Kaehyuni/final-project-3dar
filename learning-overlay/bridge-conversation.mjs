// Only whole conversational turns bypass search. A subject question starting
// with a greeting still belongs to the normal study and student support routes.
export function conversationReply(text,hasLesson=false){
  const q=text.trim().replace(/’/g,"'").replace(/\s+/g,' ');
  const privacy=/\b(?:personal|private|confidential)\s+(?:info(?:rmation)?|data|details?|e-?mail|phone|number|address|life|records?|contact|photos?)\b|\b(?:home address|cell(?:phone)? number|grades? of|date of birth|social security number|student id number)\b/i;
  const bio=/^(?:please )?(?:(?:can|could|would) you )?(?:who (?:is|are|am|was)|who's|tell me (?:all )?about|what do you know about|do you know)\s+(?:(?:my |the |our )?(?:prof(?:essor)?|teacher|instructor|dr|student|tutor)\b|me\b|i\b)/i;
  // A short name-only lookup should not trigger a search for a matching
  // student, uploader or teacher. Never substitute a name into the reply.
  const identity=/^(?:who(?: is|'s)|do you know)\s+(?!you\b|the\b|a\b|an\b|responsible\b|going\b|doing\b|providing\b|teaching\b|credited\b|considered\b)(?:[\p{L}’'-]+ ){0,2}[\p{L}’'-]+[.?!]*$/iu;
  if(privacy.test(q)||bio.test(q)||identity.test(q)){
    return 'I can share verified teaching roles and courses. I don’t share personal information about students, tutors or instructors.';
  }
  const short=q.toLowerCase().replace(/(?:[\s.!?,;:/\\~]|[:;]-?[d)p(]|[\p{Extended_Pictographic}\uFE0F])+$/gu,'').trim();
  const hello=/^(?:hi+|hey+|hello+|howdy|good (?:morning|afternoon|evening))(?: there| bridgeassist)?(?:[\s,.!]+|$)/;
  const rest=short.replace(hello,'');
  if(/^(?:can|how (?:do|can)) (?:i|we) (?:send|share|attach|scan|upload|take|show you) (?:my |a |an |you )?(?:work|photos?|files?|pictures?|calculator|camera|images?|screenshots?)\b/i.test(short)){
    return 'Use + beside the message box. Choose Attach files for a photo or document, Use camera to photograph your work, or Attach calculator for a calculation you entered here. Open the attachment to check the numbers and units, then send it.';
  }
  const next=hasLesson?'Want to keep working on your worksheet?':'What are you working on today?';
  if(hello.test(short)&&!rest)return 'Hi! '+next;
  if(/^(?:it'?s |so )?(?:nice|great|good|pleased) to (?:meet|see) you(?: too)?$/.test(rest))return 'Nice to meet you too! '+next;
  if(/^(?:how (?:are|r) (?:you|u)(?: doing| today)?|how's it going|how are things|how do you do)$/.test(rest))
    return 'Thanks for asking! I’m ready to help. How’s your day going?';
  if(/^(?:what (?:are you|r u) (?:doing|up to)(?: right now)?|what'?s up|what do you do|what can you do|who are you)$/.test(rest))
    return 'I’m BridgeAssist, your biology and chemistry study helper. I can walk through a problem, check a calculation or explain a concept. You can also use + to show me your work.';
  if(/^(?:i'?m |i am |doing )?(?:good|fine|great|okay|well|alright)(?: thanks| thank you)?$/.test(rest))return 'Glad to hear it! '+next;
  if(/^(?:thanks(?: a lot)?|thank you(?: so much)?|ty)$/.test(rest))return 'You’re welcome!';
  if(/^(?:bye|goodbye|see you(?: later)?)$/.test(rest))return 'See you next time. Good luck studying!';
  if(/\b(?:greeting|just (?:saying|said) (?:hi|hello)|just greeted you)\b/.test(short)&&/\b(?:not|was|didn'?t|just|meant|wrong)\b/.test(short))
    return 'Sorry I missed your greeting. Hi, it’s nice to meet you! How’s your day going?';
  return null;
}
