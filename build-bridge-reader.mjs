import {build} from 'esbuild';
import {copyFile,cp,mkdir,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('.',import.meta.url));

export async function buildBridgeReader(publish, assetDirs=true) {
  const dest=join(publish,'js/bridge-reader-assets');
  const dep=(...parts)=>join(root,'node_modules',...parts);
  await mkdir(dest,{recursive:true});
  const browser={bundle:true,platform:'browser',target:['es2022'],minify:true};
  // Word parsing is only needed for an actual DOCX attachment.
  await build({...browser,entryPoints:{
    'reader-deps':join(root,'learning-overlay/bridge-reader-assets.mjs'),
    docx:join(root,'learning-overlay/bridge-docx.mjs')
  },outdir:dest,outExtension:{'.js':'.mjs'},format:'esm',legalComments:'linked'});
  await build({...browser,entryPoints:[dep('tesseract.js/dist/worker.min.js')],
    inject:[join(root,'learning-overlay/bridge-worker-language.mjs')],
    outfile:join(dest,'worker.min.js'),format:'iife',legalComments:'inline'});
  const pairs=[
    ['pdfjs-dist/legacy/build/pdf.min.mjs','pdf.mjs'],
    ['pdfjs-dist/legacy/build/pdf.worker.min.mjs','pdf.worker.mjs'],
    ['pdfjs-dist/LICENSE','pdf-license.txt'],
    ['tesseract.js/dist/worker.min.js.LICENSE.txt','worker.min.js.LICENSE.txt'],
    ['tesseract.js-core/LICENSE','ocr-core-license.txt'],
    ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz','eng.traineddata.gz']
  ];
  for(const variant of ['', 'simd-', 'relaxedsimd-']){
    for(const suffix of ['wasm.js','wasm']){
      const filename='tesseract-core-'+variant+'lstm.'+suffix;
      pairs.push(['tesseract.js-core/'+filename,filename]);
    }
  }
  for(const [from,to] of pairs)await copyFile(dep(from),join(dest,to));
  if(assetDirs)for(const sub of ['cmaps','standard_fonts','iccs','image_decoders']){
    await cp(dep('pdfjs-dist',sub),join(dest,sub),{recursive:true});
  }
  const paths=(await readdir(dest,{recursive:true,withFileTypes:true})).filter(x=>x.isFile()).map(x=>{
    const dir=x.parentPath.slice(dest.length).replaceAll('\\','/');
    return 'js/bridge-reader-assets'+dir+'/'+x.name;
  });
  return paths;
}
