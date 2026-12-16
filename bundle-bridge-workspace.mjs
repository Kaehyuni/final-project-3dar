import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {join,posix,relative,resolve,sep} from 'node:path';
import {build} from 'esbuild';

const scripts=['js/assistant-workspace.js','js/bridge-reader.mjs'];
const styles=['styles.css','app.css','js/assistant-workspace.css','js/learning-preview.css',
  'js/assistant-chat.css','js/bridge-learning.css','js/bridge-calculator.css','js/bridge-scan.css'];
const jsBundle='js/bridge-workspace.mjs';
const styleId='bridge-workspace-style';
const webPath=(from,to)=>relative(from,to).split(sep).join('/');

async function compile(root,loader,entries){
  const js=join(root,'js');
  const contents=entries.map(file=>{
    const path=JSON.stringify('./'+webPath(js,join(root,file)));
    return loader==='css'?'@import '+path+';':'import '+path+';';
  }).join('\n');
  const result=await build({
    absWorkingDir:js,stdin:{contents,loader,resolveDir:js},preserveSymlinks:true,
    bundle:true,write:false,platform:'browser',format:'esm',target:'es2022',
    minify:true,charset:'utf8',legalComments:'inline',
    plugins:[{name:'workspace-urls',setup(builder){
      // Leave on-demand tools and libraries out of the initial download.
      builder.onResolve({filter:/.*/},({kind,path,resolveDir})=>{
        if(kind==='dynamic-import'){
          if(/^\.{1,2}\//.test(path))path='./'+webPath(js,resolve(resolveDir,path));
          return {path,external:true};
        }
        if(kind==='import-rule'&&path.startsWith('/'))return {path:join(root,posix.normalize(path))};
        // Keep font and image URLs relative to each original stylesheet
        // when the compiled rules move into the chat page.
        if(kind==='url-token'){
          if(!/^(?:[a-z]+:|\/|#)/i.test(path))path=posix.resolve('/',webPath(root,resolveDir),path);
          return {path,external:true};
        }
      });
    }}]
  });
  return result.outputFiles[0].text;
}

export async function bundleWorkspace(publish){
  const root=resolve(publish);
  const page=join(root,'assistant.html');
  const html=await readFile(page,'utf8');
  const head=html.match(/<head\b[^>]*>[\s\S]*?<\/head>/i)?.[0];
  if(!head)throw Error('Missing BridgeAssist workspace head.');
  const sources=[scripts,styles];
  const tags=[[],[]];
  for(const [tag] of head.matchAll(/<style\b[^>]*>[\s\S]*?<\/style>|<link\b[^>]*>|<script\b[^>]*>\s*<\/script>/gi)){
    if(/^<style/i.test(tag)){
      if(tag.startsWith('<style id="'+styleId+'">'))tags[1].push({tag,bundled:true});
      continue;
    }
    const i=/^<script/i.test(tag)?0:1;
    const path=tag.match(/\s(?:src|href)=["']\/([^"'?#]+)/i)?.[1];
    const bundled=path===(i===0?jsBundle:'js/bridge-workspace.css');
    if(sources[i].includes(path)||bundled)tags[i].push({tag,path,bundled});
  }
  // Rebuild a preview from its original inputs, never from the previous bundles.
  for(const [i,group] of tags.entries()){
    if(group.length===1&&group[0].bundled)continue;
    if(group.length!==sources[i].length||group.some(({path},n)=>path!==sources[i][n])){
      throw Error('BridgeAssist workspace assets changed. Review the startup order before bundling.');
    }
  }
  const [js,css]=await Promise.all([compile(root,'js',scripts),compile(root,'css',styles)]);
  const hash=createHash('sha256').update(js).digest('hex').slice(0,12);
  // A CSS string can contain a closing tag. Escape its slash for the HTML
  // parser while retaining the same string value in CSS.
  const inline=css.replace(/<\/(?=style|head)/gi,'<\\/');
  const replacements=[
    '<script type="module" src="/'+jsBundle+'?v='+hash+'"></script>',
    '<style id="'+styleId+'">'+inline+'</style>'
  ];
  let updated=head;
  for(const [i,group] of tags.entries()){
    for(const [n,item] of group.entries())updated=updated.replace(item.tag,()=>n===0?replacements[i]:'');
  }
  await writeFile(join(root,jsBundle),js);
  await writeFile(page,html.replace(head,()=>updated));
  return [jsBundle];
}
