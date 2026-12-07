import { modules } from './catalog.mjs';
import { getSchoolProduct } from './school-products.mjs';
import * as school from './school-pages.mjs';
import { schoolProcurement } from './school-procurement.mjs';
import { platformHome, platformService, platformServices, services } from './unified-home.mjs';
import { unifiedStore, unifiedStoreProduct, unifiedStoreBudget, storeProductSlugs, storeProducts, getStoreProduct } from './unified-store.mjs';
import { showcasePage, cardPage, bindProfileActions } from './unified-profile.mjs';
import { lineMessage } from './marketplace.mjs';
import * as view from './views.mjs';
import { isMarketplaceSearching, syncMarketplace } from './marketplace-ui.mjs';
import { demoPage,generateQuestions,questionList,scoreAnswers,updateCertificate,quoteDraft } from '../modules/demos.mjs';
import { api,downloadCsv } from './api-client.mjs';
const main=document.getElementById('main');
bindProfileActions(main);
const schoolNavigation=document.querySelector('.school-subnav');
const schoolNavPaths=new Set(['/education','/systems','/demo','/demos','/compare','/guide','/quote','/procurement','/catalog','/workspace','/login','/account','/manual','/help']);

let compare=[];
try { compare=JSON.parse(localStorage.getItem('edu_compare')??'[]').filter(s=>modules.some(m=>m.slug===s)).slice(0,3); } catch { compare=[]; }
let user=null, schoolId='', draft=null, routeVersion=0, reportRows=[];
const draftLineText = draft => ['ขอใบเสนอราคา Education 2570', `หน่วยงาน: ${draft.schoolName}`, `โปรแกรม: ${draft.products.map(product=>product.name).join(', ')}`, draft.note].filter(Boolean).join('\n');
let config={authConfigured:false,platformEnabled:false};
let toastTimer, unmountSchoolDemo;
/** แสดงข้อความสถานะที่อ่านได้ด้วย Screen Reader */
function toast(message) {
 const target=document.getElementById('toast');target.textContent=message;target.hidden=false;
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>{target.hidden=true;},5000);
}
function setCompare() {
 try{localStorage.setItem('edu_compare',JSON.stringify(compare));}catch{/* ทำงานต่อเมื่อพื้นที่จัดเก็บถูกปิด */}
 document.getElementById('compare-count').textContent=compare.length;
}
function routeInfo() {
 const hash=location.hash.startsWith('#/')?location.hash.slice(1):'';
 const [path,search='']=(hash||location.pathname+location.search).split('?');
 return {path:path.replace(/\/$/,'')||'/',query:new URLSearchParams(search)};
}
/** อ่านบัญชีจากเซิร์ฟเวอร์ทุกครั้ง ไม่เชื่อสิทธิ์ที่อยู่ใน localStorage */
async function loadUser() {
 user=await api('me');
 if(!user.members.some(m=>m.school_id===schoolId)) schoolId=user.members[0]?.school_id??'';
 return user;
}
function renderError(error) {
 const login=error.status===401;
 return view.workspaceShell(`<div class="panel"><h2>${login?'กรุณาเข้าสู่ระบบ':'ยังไม่สามารถเปิดพื้นที่ทำงานได้'}</h2><div class="notice ${login?'':'error'}" role="alert">${view.esc(error.message)}</div><div class="stack-actions">${login?'<a class="button" href="#/login">เข้าสู่ระบบ</a>':'<button class="button" data-retry>ลองอีกครั้ง</button>'}<a class="button secondary" href="#/catalog">สำรวจโปรแกรม</a></div></div>`,user);
}
let statsObserver;
function animateHomeStats() {
 const stats=main.querySelector('[data-campus-stats]');
 if(!stats||!('IntersectionObserver' in window)||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 stats.dataset.counterState='waiting';
 statsObserver=new IntersectionObserver(([entry],observer)=>{
  if(!entry.isIntersecting)return;
  observer.disconnect();
  stats.dataset.counterState='running';
  const counters=[...stats.querySelectorAll('[data-count-to]')].map(el=>[el,Number(el.dataset.countTo)]);
  counters.forEach(([el])=>{el.textContent='0';});
  const start=performance.now();
  function tick(now) {
   if(!stats.isConnected)return;
   const progress=Math.min(1,(now-start)/750);
   const motion=1-Math.pow(1-progress,3);
   counters.forEach(([el,target])=>{el.textContent=String(Math.round(motion*target));});
   if(progress<1)requestAnimationFrame(tick);
   else stats.dataset.counterState='done';
  }
  requestAnimationFrame(tick);
 },{threshold:.15});
 statsObserver.observe(stats);
}
function selectCampusTab(tab) {
 const tabs=[...tab.parentElement.querySelectorAll('[role="tab"]')];
 tabs.forEach(item=>{
  const active=item===tab;
  item.setAttribute('aria-selected',String(active));
  item.tabIndex=active?0:-1;
  document.getElementById(item.getAttribute('aria-controls')).hidden=!active;
 });
}
main.addEventListener('keydown',event=>{
 const tab=event.target.closest('[data-campus-tabs] [role="tab"]');
 if(!tab)return;
 const tabs=[...tab.parentElement.querySelectorAll('[role="tab"]')], index=tabs.indexOf(tab);
 const next={ArrowLeft:tabs[(index+tabs.length-1)%tabs.length],ArrowRight:tabs[(index+1)%tabs.length],Home:tabs[0],End:tabs.at(-1)}[event.key];
 if(!next)return;
 event.preventDefault();selectCampusTab(next);next.focus();
});
/** Router แยกหน้าร้านสาธารณะจาก Workspace ที่ต้องยืนยันตัวตน */
async function renderRoute() {
 const version=++routeVersion;
 unmountSchoolDemo?.();
 unmountSchoolDemo=undefined;
 statsObserver?.disconnect();
 const {path,query}=routeInfo();
 const isCurrent=()=>version===routeVersion;
 document.getElementById('navigation').classList.remove('open');
 document.querySelector('.mobile-menu').setAttribute('aria-expanded','false');
 try {
  let html;
  if(path==='/'&&!location.hash.startsWith('#/')) html=platformHome();
  else if(path==='/'||path==='/education') html=view.home();
  else if(path==='/showcase') html=showcasePage();
  else if(path==='/card') html=cardPage();
  else if(path==='/services') html=platformServices();
  else if(path==='/store') html=unifiedStore(query);
  else if(path==='/store/budget') html=unifiedStoreBudget();
  else if(path.startsWith('/store/')&&storeProductSlugs.includes(path.split('/')[2])) html=unifiedStoreProduct(path.split('/')[2]);
  else if(services.some(service=>'/'+service.slug===path)) html=platformService(services.find(service=>'/'+service.slug===path));
  else if(path==='/systems') html=school.schoolOverview();
  else if(path.startsWith('/systems/')&&getSchoolProduct(path.split('/')[2])) html=school.schoolDetails(getSchoolProduct(path.split('/')[2]));
  else if(path==='/procurement') html=schoolProcurement();
  else if(path==='/contact') html=school.schoolContact(query);
  else if(path==='/guide') html=school.schoolGuide();
  else if(path==='/compare'&&!location.hash.startsWith('#/')) html=school.schoolCompare();
  else if(path==='/catalog') html=view.catalog(query,compare);
  else if(path.startsWith('/product/')) {
   const slug=path.split('/')[2], product=getSchoolProduct(slug);
   html=product?school.schoolDetails(product):view.product(modules.find(m=>m.slug===slug));
  }
  else if(path==='/compare') html=view.comparison(compare);
  else if(path==='/quote') html=view.quotePage(query,compare);
  else if(path==='/demos'||path==='/demo') html=view.demos(compare);
  else if(path.startsWith('/demo/')) {
   const slug=path.split('/')[2], module=modules.find(item=>item.slug===slug);
   const product=getSchoolProduct(slug);
   html=product?school.schoolDemo(product):module&&!module.demo?view.dashboardDemo(module):demoPage(slug);
  }
  else if(path==='/help') html=view.help();
  else if(path==='/manual') html=view.manual();
  else if(path==='/login') {
   main.innerHTML=view.loading();config=await api('config');html=view.login(config);
  } else if(['/workspace','/account','/admin','/reports'].includes(path)) {
   main.innerHTML=view.loading();
   await loadUser();
   if(!isCurrent())return;
   if(!user.platformEnabled) throw Object.assign(new Error('พื้นที่ทำงานยังไม่เปิดใช้งาน รอการตรวจฐานข้อมูลจริง'),{status:503});
   if(path==='/admin') html=view.admin(await api('admin',{query:{page:query.get('page')??1}}),user);
   else if(!schoolId) html=view.workspaceShell(view.empty('ยังไม่มีโรงเรียนที่ได้รับสิทธิ์','ผู้ดูแลต้องเพิ่มสมาชิกโรงเรียนให้บัญชีของคุณก่อนใช้งาน',null),user);
   else if(path==='/workspace') html=view.workspace(await api('workspace',{query:{school_id:schoolId}}),user,schoolId);
   else if(path==='/account') {
    const [quotes,services,profiles]=await Promise.all([api('quotations',{query:{school_id:schoolId}}),api('services',{query:{school_id:schoolId}}),api('profile',{query:{school_id:schoolId}})]);
    html=view.account({quotes,services,profile:profiles[0]},user,schoolId);
   } else {
    const [quotes,services]=await Promise.all([api('quotations',{query:{school_id:schoolId}}),api('services',{query:{school_id:schoolId}})]);
    reportRows=[['ประเภท','เลขอ้างอิง','สถานะ','วันที่'],...quotes.map(r=>['คำขอใบเสนอราคา',r.id,view.workflowLabel(r.status),view.dateThai(r.created_at)]),...services.map(r=>['งานบริการ',r.id,view.workflowLabel(r.status),view.dateThai(r.created_at)])];
    html=view.workspaceShell(`${view.schoolSelector(user,schoolId)}<section class="panel"><h2>รายงานคำขอและงานบริการ</h2><p>คำขอใบเสนอราคา ${quotes.length} รายการ · งานบริการ ${services.length} รายการ</p><p class="item-meta">สรุปรายการล่าสุดสูงสุด 25 รายการต่อประเภทในโรงเรียนที่เลือก</p><button data-export-report>ส่งออก CSV</button></section>`,user);
   }
  } else html=view.head('ไม่พบหน้า')+`<section class="section container">${view.empty('ไม่พบหน้าที่ร้องขอ','กลับไปสำรวจโปรแกรมที่มีในแพลตฟอร์ม')}</section>`;
  if(!isCurrent())return;
  main.innerHTML=html;
  const education=schoolNavPaths.has(path)||/^\/(?:demo|systems|product)\//.test(path)||location.hash==='#/';
  schoolNavigation.hidden=!education;
  if(path==='/'||path==='/education')animateHomeStats();
  document.title=`${main.querySelector('h1')?.textContent??'Education 2570'} | CHAYLUEKLAB`;
  setCompare();
  syncMarketplace(path);
  const demoRoot=main.querySelector('[data-school-demo]');
  if(demoRoot) {
   try {
    const {mountSchoolDemo}=await import('/assets/school-demos.mjs');
    if(isCurrent()) unmountSchoolDemo=mountSchoolDemo(demoRoot,demoRoot.dataset.schoolDemo);
   } catch {
    if(isCurrent()) demoRoot.innerHTML='<p role="alert">เปิดเดโมไม่สำเร็จ</p><button type="button" data-retry>ลองอีกครั้ง</button>';
   }
  }
  // การ์ดหน้าหลักใช้ข้อมูลการเลือกปัจจุบันหลัง render
  document.querySelectorAll('[data-compare]').forEach(input=>{input.checked=compare.includes(input.dataset.compare);});
 } catch(error) {if(isCurrent())main.innerHTML=renderError(error);}
}
/** ป้องกันการส่งซ้ำระหว่างรอ API และแสดง error ให้ผู้ใช้แก้ไขต่อได้ */
async function submitTask(form,task) {
 const button=form.querySelector('button[type="submit"]');
 const label=button.textContent;button.disabled=true;button.textContent='กำลังดำเนินการ…';
 try {await task();} catch(error) {
  const status=form.querySelector('[role="status"]')??document.getElementById('toast');
  status.textContent=error.message;status.className='notice error';status.hidden=false;
 } finally {if(button.isConnected){button.disabled=false;button.textContent=label;}}
}
main.addEventListener('submit',async event=>{
 const form=event.target;
 if(form.closest('[data-school-demo]')||form.hasAttribute('data-platform-get'))return;
 event.preventDefault();
 if(form.id==='exam-form') {generateQuestions(new FormData(form).get('count'));document.getElementById('questions').innerHTML=questionList();toast('สร้างข้อสอบแล้ว');}
 if(form.id==='quiz-form') {
  const fields=new FormData(form),answers=Array.from(form.querySelectorAll('input')).map(input=>fields.get(input.name));
  document.getElementById('score').textContent=`คะแนน ${scoreAnswers(answers)} / ${answers.length}`;
 }
 if(form.id==='certificate-form') {updateCertificate(form);toast('สร้างเกียรติบัตรตัวอย่างแล้ว');}
 if(form.id==='login-form') await submitTask(form,async()=>{
  const fields=new FormData(form);await api('login',{body:{email:fields.get('email'),password:fields.get('password')}});form.reset();location.hash='/workspace';
 });
 if(form.id==='quote-form') {
  const fields=new FormData(form),slugs=fields.getAll('module');
  const result=document.getElementById('quote-result');
  if(!slugs.length){result.textContent='กรุณาเลือกอย่างน้อย 1 โปรแกรม';return;}
  draft={schoolName:fields.get('school_name').trim(),note:fields.get('note').trim(),products:[...storeProducts,...modules].filter(m=>slugs.includes(m.slug))};
  const hasMetProduct=draft.products.some(product=>getStoreProduct(product.slug));
  const accountActions=hasMetProduct
   ? '<p class="item-meta">ใช้ LINE OA ร้านค้าสำหรับคำขอที่มีระบบ MET</p>'
   : '<button type="button" class="secondary" data-send-quote>เข้าสู่ระบบ / ส่งคำขอ</button>';
  result.innerHTML=quoteDraft(draft)+`<div class="no-print"><p>เปิด LINE พร้อมสรุป แล้วกดส่งให้ทีมงาน กรุณางดแนบข้อมูลนักเรียน</p><div class="stack-actions"><button type="button" class="secondary" data-copy-draft>คัดลอกสรุป</button><a class="button" href="${view.esc(lineMessage(draftLineText(draft)))}" data-line-draft target="_blank" rel="noopener noreferrer">เปิด LINE พร้อมคำขอ @125cbuuu</a><button type="button" class="secondary" data-print-draft>พิมพ์สรุปคำขอ</button></div>${accountActions}<div id="send-status" role="status"></div></div>`;
 }
 if(form.id==='profile-form') await submitTask(form,async()=>{
  await api('customer-profile',{body:{school_id:schoolId,contact_name:new FormData(form).get('contact_name')}});toast('บันทึกข้อมูลผู้ติดต่อแล้ว');
 });
 if(form.id==='provision-form') await submitTask(form,async()=>{
  const fields=new FormData(form);await api('provision',{body:Object.fromEntries(fields)});toast('ออกสิทธิ์เรียบร้อยแล้ว');await renderRoute();
 });
 if(form.id==='service-form') await submitTask(form,async()=>{
  const fields=new FormData(form);await api('service',{body:{school_id:schoolId,subject:fields.get('subject'),description:fields.get('description')}});toast('ส่งเรื่องแจ้งปัญหาแล้ว');await renderRoute();
 });
});
main.addEventListener('input',event=>{
 if(event.target.id==='search') updateCatalog();
});
function updateCatalog() {
 const {query}=routeInfo();
 document.getElementById('catalog-list').innerHTML=view.catalogList({category:query.get('category')??'',status:document.getElementById('status-filter').value,search:document.getElementById('search').value},compare);
}
main.addEventListener('change',event=>{
 const target=event.target;
 if(target.dataset.compare){
  const slug=target.dataset.compare;
  if(target.checked&&compare.length===3){target.checked=false;toast('เลือกเปรียบเทียบได้สูงสุด 3 โปรแกรม');return;}
  compare=target.checked?[...compare,slug]:compare.filter(s=>s!==slug);setCompare();
 }
 if(target.id==='status-filter')updateCatalog();
 if(target.id==='school-select'){schoolId=target.value;if(routeInfo().path!=='/quote')void renderRoute();}
});
main.addEventListener('click',async event=>{
 if(event.target.closest('[data-line-draft]')&&draft) {
  void navigator.clipboard?.writeText(draftLineText(draft)).catch(()=>{});
  return;
 }
 const target=event.target.closest('button');if(!target)return;
 if(target.matches('[data-campus-tabs] [role="tab"]')){selectCampusTab(target);return;}
 if(target.hasAttribute('data-retry'))void renderRoute();
 if(target.dataset.removeCompare){compare=compare.filter(s=>s!==target.dataset.removeCompare);setCompare();void renderRoute();}
 if(target.hasAttribute('data-print'))window.print();
 if(target.hasAttribute('data-print-draft')){
  const section=main.querySelector('section');section.classList.add('print-target');
  document.body.classList.add('printing');window.print();
 }
 if(target.hasAttribute('data-copy-draft')&&draft){
  const status=document.getElementById('send-status');
  const text=draftLineText(draft);
  try {
   await navigator.clipboard.writeText(text);
   status.textContent='คัดลอกแล้ว เปิด LINE แล้ววางข้อความเพื่อส่งคำขอ';
  } catch {
   const field=document.createElement('textarea');
   field.value=text;field.readOnly=true;field.rows=5;
   field.setAttribute('aria-label','สรุปคำขอสำหรับคัดลอก');
   status.replaceChildren('เลือกคัดลอกข้อความด้านล่าง แล้วส่งให้ทีมงานผ่าน LINE',field);
   field.focus();field.select();
  }
 }
 if(target.hasAttribute('data-export-report'))downloadCsv(reportRows,'education-2570-report.csv');
 if(target.hasAttribute('data-send-quote')) {
  target.disabled=true;
  try {
   if(!draft || draft.products.some(product=>getStoreProduct(product.slug)))return;
   await loadUser();
   const output=document.getElementById('send-status');
   if(!user.platformEnabled)throw new Error('การส่งคำขอยังไม่เปิดใช้งาน สรุปนี้ยังไม่ได้ส่งเข้าสู่ระบบ');
   if(!user.members.length)throw new Error('บัญชีนี้ยังไม่ได้รับสิทธิ์โรงเรียน กรุณาติดต่อผู้ดูแล');
   output.innerHTML=`${view.schoolSelector(user,schoolId)}<p class="notice">ส่งให้โรงเรียนที่เลือกด้านบน ตรวจสอบก่อนยืนยัน</p><button type="button" data-confirm-quote>ยืนยันส่งคำขอ</button>`;
  }catch(error){document.getElementById('send-status').innerHTML=`<p class="notice error">${view.esc(error.message)}</p>${error.status===401?'<a class="button" href="#/login">เข้าสู่ระบบ</a>':''}`;}
  finally{target.disabled=false;}
 }
 if(target.hasAttribute('data-confirm-quote')&&draft&&!draft.products.some(product=>getStoreProduct(product.slug))){
  target.disabled=true;
  try {
   const rows=await api('quotation',{body:{school_id:schoolId,modules:draft.products.map(m=>m.slug),note:draft.note}});
   document.getElementById('send-status').innerHTML=`<p class="notice success">บันทึกคำขอแล้ว เลขอ้างอิง ${view.esc(rows[0]?.id)} · ดูสถานะได้ในบัญชีลูกค้า</p>`;draft=null;
  }catch(error){toast(error.message);target.disabled=false;}
 }
 const actions=[['moduleFlag','module-flag',()=>({slug:target.dataset.moduleFlag,enabled:target.dataset.enabled==='true'})],['entitlement','entitlement',()=>({id:target.dataset.entitlement,status:target.dataset.status})],['serviceStatus','service-status',()=>({id:target.dataset.serviceStatus,status:target.dataset.status})],['readNotification','notification-read',()=>({id:target.dataset.readNotification})]];
 for(const [key,action,body] of actions) if(target.dataset[key]){
  target.disabled=true;try{const rows=await api(action,{body:body()});if(!rows.length)throw new Error('ไม่พบรายการหรือไม่มีสิทธิ์แก้ไข');toast('บันทึกการเปลี่ยนแปลงแล้ว');await renderRoute();}catch(error){toast(error.message);target.disabled=false;}
 }
 if(target.hasAttribute('data-logout')){target.disabled=true;try{await api('logout',{body:{}});user=null;schoolId='';location.hash='/login';}catch(error){toast(error.message);target.disabled=false;}}
});
document.querySelector('.skip').addEventListener('click',event=>{
 event.preventDefault();main.focus();main.scrollIntoView({block:'start'});
});
document.querySelector('.mobile-menu').addEventListener('click',event=>{
 const button=event.currentTarget;const open=button.getAttribute('aria-expanded')!=='true';
 button.setAttribute('aria-expanded',String(open));document.getElementById('navigation').classList.toggle('open',open);
});
window.addEventListener('afterprint',()=>{document.body.classList.remove('printing');document.querySelectorAll('.print-target').forEach(el=>el.classList.remove('print-target'));});
window.addEventListener('hashchange',event=>{
 if(!location.hash.startsWith('#/')&&!new URL(event.oldURL).hash.startsWith('#/'))return;
 void renderRoute();
 if(!isMarketplaceSearching())main.focus({preventScroll:true});
 window.scrollTo(0,0);
});
setCompare();void renderRoute();

main.addEventListener('change',event=>{
 const filter=event.target.closest('[data-edu-demo-filter]');
 if(!filter)return;
 const panel=filter.closest('[data-edu-dashboard]');
 const active=filter.value;
 panel.querySelectorAll('[data-sample-status]').forEach(row=>{row.hidden=!!active&&row.dataset.sampleStatus!==active;});
 const count=panel.querySelectorAll('tr[data-sample-status]:not([hidden])').length;
 panel.querySelector('[data-edu-count]').textContent=String(count);
 panel.querySelector('[data-edu-demo-result]').textContent=`แสดง ${count} รายการ`;
});
