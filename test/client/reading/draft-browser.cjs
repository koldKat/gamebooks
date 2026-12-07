const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const checkBrowser = require('../battlesim/browser-harness.cjs');

const draftPath = path.resolve(process.argv[2]);
const root = path.dirname(draftPath);
const raw = fs.readFileSync(draftPath);
const draft = JSON.parse(raw);
const publicRoot = path.resolve('public');
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
const mobile = process.env.READER_MODE === 'mobile';
const preview = process.env.READER_PREVIEW;
const sampleImages = process.env.READER_SAMPLE_IMAGES === '1' || !!draft.referencePanels;
const paneClass = mobile ? 'm-top' : 'liveread-body';
const sources = [mobile ? 'css/mobile/app.css' : 'css/layouts/liveread.css', 'css/components/reading-access.css', 'js/reading/content.js', 'js/reading/map-entry.js'];
const hashes = Object.fromEntries(sources.map(file => [file, sha(fs.readFileSync(path.join(publicRoot, file)))]));
const scratch = fs.mkdtempSync(path.join(root, `${draft.bookId}-reader-`));
const payload = JSON.stringify(draft).replaceAll('<', '\\u003c');
const css = sources.slice(0, 2).map(file => fs.readFileSync(path.join(publicRoot, file), 'utf8')).join('\n');
const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>${css}body{margin:0;background:#111;color:#ddd}.${paneClass}{width:calc(100% - 24px);height:500px;margin:12px;box-sizing:border-box}</style>
<div class="${paneClass}" id="pane"></div>
<script>addEventListener('error',e=>document.body.dataset.failure=e.message);addEventListener('unhandledrejection',e=>document.body.dataset.failure=String(e.reason));</script>
<script type="module">
import {renderReadingMatter} from 'file://${publicRoot}/js/reading/content.js';
import {bindReadingMapEntry,isReadingMapSection} from 'file://${publicRoot}/js/reading/map-entry.js';
const draft=${payload},pane=document.getElementById('pane');
const imageFiles=new Map(draft.images.map(image=>[image.url,'file://'+image.path]));
const sectionIds=new Set(draft.rows.map(row=>row.section_id));
const imagesToLoad=${sampleImages}
  ? new Set([draft.images[1]?.url, draft.images[3]?.url, draft.images.at(-1)?.url])
  : null;
const check=(condition,label)=>{if(!condition)throw Error(label);};
const entries=[...Object.values(draft.matter).filter(Boolean).map(html=>({html,matter:true})),...draft.rows];
let checked=0,images=0,links=0,forms=0,scrollable=0;
const seenImages=new Set();
for(const entry of entries){
  pane.innerHTML='';pane.scrollTop=0;
  if(entry.matter){const content=document.createElement('div');content.className='reading-frontmatter';pane.append(content);check(renderReadingMatter(content,draft.bookId,entry.html,document),'matter render');}
  else pane.innerHTML=entry.html;
  for(const details of pane.querySelectorAll('details'))details.open=true;
  for(const image of pane.querySelectorAll('img')){
    const original=image.getAttribute('src');check(imageFiles.has(original),'untracked image '+original);
    images++;seenImages.add(original);
    if(imagesToLoad&&!imagesToLoad.has(original)) continue;
    await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('image decode '+original));image.loading='eager';image.src=imageFiles.get(original);});
    check(image.naturalWidth>0&&image.naturalHeight>0,'image dimensions');
  }
  check(!pane.querySelector('p>figure,p>form,p>table,p>ul,p>ol'),'invalid paragraph '+entry.section_id);
  check(![...pane.querySelectorAll('p')].some(p=>!p.textContent.trim()&&!p.children.length),'empty paragraph '+entry.section_id);
  if(!entry.matter){
    const destinations=[...pane.querySelectorAll('a[href^="#section-"]')].map(a=>a.getAttribute('href').slice(9));
    const supplement=entry.section_id.startsWith('reference-');
    const choices=draft.referencePanels ? entry.choices.filter(value=>value>0) : entry.choices;
    if(!supplement || !draft.referencePanels){
      const expected=new Set(choices.map(String));
      check(new Set(destinations).size===expected.size,'choice count '+entry.section_id);
      check(destinations.every(id=>expected.has(id)),'choice mismatch '+entry.section_id);
    }
    if(draft.referencePanels){
      const references=[...pane.querySelectorAll('a[href^="#reference-"]')].map(a=>a.getAttribute('href').slice(1));
      check([...destinations,...references].every(id=>sectionIds.has(id)),'missing destination '+entry.section_id);
      links+=destinations.length+references.length;
    }else links+=choices.length;
  }
  const mapForms=[...pane.querySelectorAll('form[data-reading-map-entry]')];forms+=mapForms.length;
  if(mapForms.length){
    check(isReadingMapSection(entry),'manual section detection');let allowed=false,selected=[];
    bindReadingMapEntry(pane,{canNavigate:()=>allowed,onNavigate:id=>selected.push(id)});
    for(const form of mapForms){
      const input=form.querySelector('input[name="marker"]'),button=form.querySelector('button[type="submit"]');
      const targets=form.dataset.readingMarkerTargets===undefined?null:JSON.parse(form.dataset.readingMarkerTargets);
      let unmapped=1;
      while(targets&&Object.hasOwn(targets,String(unmapped)))unmapped++;
      check(form.noValidate,'native validation must be suppressed');
      check(getComputedStyle(input).appearance==='textfield','native number spinner');
      check(getComputedStyle(button).appearance==='none','native submit button');
      check(getComputedStyle(input).backgroundColor==='rgb(17, 24, 39)','input theme');
      check(getComputedStyle(button).backgroundColor==='rgb(28, 42, 24)','button theme');
      check(input.disabled&&button.disabled,'manual control without run');
      input.value='12';form.dispatchEvent(new Event('submit',{cancelable:true}));check(!selected.length,'disabled navigation');
      allowed=true;input.disabled=button.disabled=false;
      input.value='';form.dispatchEvent(new Event('submit',{cancelable:true}));
      check(!selected.length&&input.getAttribute('aria-invalid')==='true','invalid input must not navigate');
      const error=form.querySelector('.reading-map-error');
      check(error?.textContent&&error.getAttribute('role')==='alert','themed inline validation');
      check(getComputedStyle(error).color==='rgb(248, 113, 113)','validation theme');
      input.value=targets?String(unmapped):'12';input.dispatchEvent(new Event('input'));
      check(!error.textContent&&!input.hasAttribute('aria-invalid'),'clear inline validation');
      if(targets){
        form.dispatchEvent(new Event('submit',{cancelable:true}));check(!selected.length,'unmapped source code');
        input.value=Object.keys(targets)[0];input.dispatchEvent(new Event('input'));
      }
      const expected=(form.dataset.readingMarkerPrefix||'')+(targets?targets[input.value]:'12');
      form.dispatchEvent(new Event('submit',{cancelable:true}));check(String(selected.pop())===expected,'manual return');
      if(targets)for(const [code,target] of Object.entries(targets)){
        input.value=code;input.dispatchEvent(new Event('input'));
        form.dispatchEvent(new Event('submit',{cancelable:true}));
        check(String(selected.pop())===(form.dataset.readingMarkerPrefix||'')+target,'source-code destination');
      }
      input.value=String(Number(input.max)+1);form.dispatchEvent(new Event('submit',{cancelable:true}));check(!selected.length,'manual upper bound');
    }
  }
  const max=Math.max(0,pane.scrollHeight-pane.clientHeight);pane.scrollTop=Number.MAX_SAFE_INTEGER;
  if(max){scrollable++;check(Math.abs(pane.scrollTop-max)<=1,'bottom inaccessible '+entry.section_id);}
  pane.scrollTop=0;check(pane.scrollTop===0,'top inaccessible');
  check(pane.scrollWidth<=pane.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth,'horizontal overflow '+entry.section_id);
  checked++;document.body.dataset.progress=String(checked);
}
check(checked===entries.length,'incomplete coverage');check(seenImages.size===draft.images.length,'image coverage');
check(forms===(draft.manualEntrySections?.length||0),'manual section coverage');
const previewEntry = ${JSON.stringify(preview ?? null)};
if(previewEntry){
  const entry=draft.rows.find(row=>row.section_id===previewEntry);
  check(entry,'preview section');
  pane.innerHTML=entry.html;pane.scrollTop=0;
  for(const image of pane.querySelectorAll('img')){
    await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.loading='eager';image.src=imageFiles.get(image.getAttribute('src'));});
  }
}
document.body.dataset.test=JSON.stringify({mode:'${mobile ? 'mobile' : 'desktop'}',width:innerWidth,checked,images,links,forms,scrollable,productionWrites:0});
</script>`;

(async () => {
  try {
    const file = path.join(scratch, 'reader.html');
    fs.writeFileSync(file, html);
    const results = [];
    const widths = draft.referencePanels ? [mobile ? 390 : 1100] : [320, 390, 1100];
    for (const width of widths) {
      const result = await checkBrowser({file, profile:path.join(scratch, 'profile-'+width), root, width,
        chromium:process.env.CHROMIUM, timeoutMs:120000,
        screenshotPath:preview ? path.join(root, `preview-${mobile ? 'mobile' : 'desktop'}-${width}.jpg`) : undefined});
      assert.equal(result.checked, draft.rows.length + Object.values(draft.matter).filter(Boolean).length);
      assert.equal(result.productionWrites, 0);
      results.push(result);
      console.log(JSON.stringify(result));
    }
    assert.deepEqual(fs.readFileSync(draftPath), raw, 'Draft changed during checks');
    fs.writeFileSync(path.join(root, `${draft.bookId}-${mobile ? 'mobile-' : ''}reader-verification.json`), JSON.stringify({bookId:draft.bookId,
      draftHash:sha(raw), runnerHash:sha(fs.readFileSync(__filename)), hashes, results,
      scope:mobile ? 'PRIVATE-SHARED-READING-MODULE-DEDICATED-MOBILE-PANE-CSS-ALL-ROWS-NOT-LIVE-API' : 'PRIVATE-REAL-READING-MODULE-ALL-ROWS-AND-MATTER-NOT-LIVE-API', productionWrites:0}, null, 2));
  } finally {
    fs.rmSync(scratch, {recursive:true, force:true});
  }
})().catch(error => {console.error(error);process.exitCode=1;});
