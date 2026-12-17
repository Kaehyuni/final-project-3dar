import {extractRawText} from 'mammoth/mammoth.browser';

export async function readDocx(bytes){
  return (await extractRawText({arrayBuffer:bytes})).value;
}
