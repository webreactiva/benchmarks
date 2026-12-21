import * as esbuild from 'esbuild'; import fs from 'fs';
const r = await esbuild.build({ entryPoints:['main.js'], bundle:true, minify:true, format:'iife', write:false, legalComments:'inline' });
const js = r.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
const html = fs.readFileSync('template.html','utf8').replace('/*__BUNDLE__*/', () => js);
fs.writeFileSync('../alhambra-3d.html', html);
console.log((html.length/1024|0)+' KB');
