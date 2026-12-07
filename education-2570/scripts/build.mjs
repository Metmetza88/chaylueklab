import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { buildSchoolDemos } from './build-school-demos.mjs';
import { home, demos, quotePage } from '../src/views.mjs';
import { schoolProducts, schoolDetailHref, schoolDemoHref } from '../src/school-products.mjs';
import { schoolOverview, schoolDetails, schoolDemo, schoolGuide, schoolCompare, schoolContact } from '../src/school-pages.mjs';
import { schoolProcurement } from '../src/school-procurement.mjs';
import { platformHome, platformService, platformServices, services } from '../src/unified-home.mjs';
import { unifiedStore, unifiedStoreProduct, unifiedStoreBudget, storeProductSlugs } from '../src/unified-store.mjs';
import { showcasePage, cardPage } from '../src/unified-profile.mjs';
const root=new URL('../',import.meta.url);
/** แพ็กเฉพาะหน้าร้านและโมดูลสาธิต ไม่คัดลอก SQL, tests หรือ secret สู่ public */
await rm(new URL('dist/',root),{recursive:true,force:true});
await mkdir(new URL('dist/',root),{recursive:true});
for(const dir of ['src','modules'])await cp(new URL(dir,root),new URL('dist/'+dir,root),{recursive:true,filter:source=>basename(source)!=='school-demos'});
await cp(new URL('public/',root),new URL('dist/',root),{recursive:true,filter:source=>!basename(source).startsWith('.')});
for(const subset of ['thai','latin']) for(const weight of [400,600,700]) await cp(new URL(`node_modules/@fontsource/noto-sans-thai/files/noto-sans-thai-${subset}-${weight}-normal.woff2`,root),new URL(`dist/assets/${subset}-${weight}.woff2`,root));
await cp(new URL('node_modules/@fontsource/noto-sans-thai/LICENSE',root),new URL('dist/assets/FONT-LICENSE.txt',root));
for(const subset of ['thai','latin']) for(const weight of [600,700]) await cp(new URL(`node_modules/@fontsource/prompt/files/prompt-${subset}-${weight}-normal.woff2`,root),new URL(`dist/assets/prompt-${subset}-${weight}.woff2`,root));
await cp(new URL('node_modules/@fontsource/prompt/LICENSE',root),new URL('dist/assets/PROMPT-LICENSE.txt',root));
await buildSchoolDemos(root);
const html=await readFile(new URL('index.html',root),'utf8');
await writeFile(new URL('dist/index.html',root),html.replace('<!--APP-->',platformHome()));
const pages = [
  ['/education', home()],
  ['/systems', schoolOverview()],
  ['/store', unifiedStore()],
  ['/store/budget', unifiedStoreBudget()],
  ['/services', platformServices()],
  ['/card', cardPage()],
  ['/showcase', showcasePage()],
  ['/quote', quotePage(new URLSearchParams(),[])],
  ...storeProductSlugs.map(slug => ['/store/'+slug, unifiedStoreProduct(slug)]),
  ...services.map(service => ['/'+service.slug, platformService(service)]),
  ['/demo', demos([])],
  ['/compare', schoolCompare()],
  ['/guide', schoolGuide()],
  ['/procurement', schoolProcurement()],
  ['/contact', schoolContact(new URLSearchParams())],
  ...schoolProducts.flatMap(product => [
    [schoolDetailHref(product.slug), schoolDetails(product)],
    [schoolDemoHref(product.slug), schoolDemo(product)]
  ])
];
for (const [path, content] of pages) {
  const directory = new URL('dist'+path+'/',root);
  const title = content.match(/<h1>(.*?)<\/h1>/)?.[1];
  await mkdir(directory,{recursive:true});
  await writeFile(new URL('index.html',directory),html
    .replace(/<title>.*?<\/title>/,`<title>${title} | CHAYLUEKLAB Education</title>`)
    .replace('<!--APP-->',content));
}
console.log('Built CHAYLUEKLAB Education, including the four interactive MET demos.');
