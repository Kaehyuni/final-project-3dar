import {build} from 'esbuild';
import {copyFile,cp,mkdir,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('.',import.meta.url));

export async function buildBridgeReader(publish, assetDirs=true) {
  const dest=join(publish,'js/bridge-reader-assets');
  const dep=(...parts)=>join(root,'node_modules',...parts);
  await mkdir(dest,{recursive:true});
  await build({entryPoints:[join(root,'learning-overlay/bridge-reader-assets.mjs')],outfile:join(dest,'reader-deps.mjs'),
    bundle:true,format:'esm',platform:'browser',target:['es2022'],minify:true,legalComments:'linked'});
  const pairs=[
    ['pdfjs-dist/legacy/build/pdf.min.mjs','pdf.mjs'],
    ['pdfjs-dist/legacy/build/pdf.worker.min.mjs','pdf.worker.mjs'],
    ['pdfjs-dist/LICENSE','pdf-license.txt'],
    ['tesseract.js/dist/worker.min.js','worker.min.js'],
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
