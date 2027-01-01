const fs = require('node:fs');
const path = require('node:path');
const browser = require('../battlesim/browser-harness.cjs');

const root = process.env.TMPDIR;
if (!root?.startsWith('/media/koldKat/MediaDrive/.tmp/')) throw Error('Use MediaDrive scratch');
const repo = process.cwd();
const scratch = fs.mkdtempSync(path.join(root, 'feed-filters-'));
const loader = fs.readFileSync('public/js/feed/loader.js', 'utf8').replace(/^import .*;$/gm, '').replace(/^export /gm, '');
const creationBindings = fs.readFileSync('public/js/feed/bindings.js', 'utf8').replace(/^import .*;$/gm, '').replace('export function bindFeedInteractions', 'function bindCreationInteractions');
const script = `
import {renderFeedContents} from 'file://${repo}/public/js/feed/render.js';
import {_makeEntryHtml} from 'file://${repo}/public/js/feed/entries.js';
import {updateFeedContents} from 'file://${repo}/public/js/feed/update.js';
import {updateFeedTimes} from 'file://${repo}/public/js/feed/timestamps.js';
import {formatDisplayDateTime} from 'file://${repo}/public/js/core/date-format.js';
import {initTooltip} from 'file://${repo}/public/js/ui-helpers/tooltip.js';
import {FEED_FILTERS,filterFeedEntries,feedHeaderHtml,bindFeedFilters} from 'file://${repo}/public/js/feed/filters.js';
import {t} from 'file://${repo}/public/js/i18n.js';
const check=(ok,label)=>{if(!ok)throw Error(label);};
let token='admin',admin=false,moderator=false,requests=0;
const savedPrefs=[];
const getToken=()=>token;
const _hooks={getIsAdmin:()=>admin,getIsModerator:()=>moderator,savePrefs:patch=>savedPrefs.push(patch)};
const replaceDayCoverLists=()=>{},scheduleDayCoverFrame=()=>{},_hideFeedPreview=()=>{};
const bindFeedInteractions=()=>{},bindFeedPreviews=()=>{};
const base={username:'Player',bookId:1,bookName:'Book',completedAt:Date.now()};
const payload={entries:[{...base,type:'book_created'},{...base,type:'run_started'},{...base,type:'level_up',level:2}],pinned:{title:'News',body:'Pinned announcement'}};
const apiFetch=async()=>{requests++;return{ok:true,json:async()=>payload};};
${loader}
${creationBindings}
try{
 initTooltip();
 const host=document.getElementById('feed-content'),expanded=new Set();
 host.innerHTML=_makeEntryHtml({...base,type:'book_created',bookIsPublic:true,bookLanguage:'bg',ageRating:7});
 const edition=host.querySelector('.feed-book + .book-language-flag');
 check(edition?.nextElementSibling?.classList.contains('book-age-tag'),'edition flag before age');
 check(edition.querySelector('img')?.alt==='Bulgarian'&&!edition.hasAttribute('title'),'named flag');
 edition.click();
 check(document.getElementById('app-tooltip')?.textContent==='Bulgarian','language only in themed tooltip');
 document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
 host.innerHTML=renderFeedContents([{...base,type:'announcement',title:'News',body:'First line\\nSecond line\\nThird line'}],null,'').html;
 updateFeedTimes(host,[host]);
 const announcementBody=host.querySelector('.feed-ann-body');
 const announcementTimestamp=host.querySelector('.feed-ann-heading > time');
 const announcementTime=announcementTimestamp.getBoundingClientRect();
 const announcementHeading=host.querySelector('.feed-ann-heading').getBoundingClientRect();
 const announcementWidth=announcementBody.getBoundingClientRect().width;
 announcementTimestamp.hidden=true;
 check(announcementBody.getBoundingClientRect().width===announcementWidth,'announcement text keeps its full width with a timestamp');
 announcementTimestamp.hidden=false;
 check(Math.abs((announcementHeading.top+announcementHeading.bottom-announcementTime.top-announcementTime.bottom)/2)<1,'announcement timestamp is centered in the header');
 check(announcementTime.bottom<=announcementBody.getBoundingClientRect().top+1,'announcement timestamp stays above the text');
 const tip=document.getElementById('app-tooltip');
 announcementTimestamp.dispatchEvent(new MouseEvent('mousemove',{bubbles:true}));
 announcementTimestamp.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));
 check(!announcementTimestamp.hasAttribute('title')&&tip.style.display==='block'&&tip.textContent===formatDisplayDateTime(announcementTimestamp.dateTime,{seconds:true}),'timestamp hover uses themed tooltip and full date');
 announcementTimestamp.focus();
 check(getComputedStyle(tip).position==='fixed'&&tip.style.display==='block','timestamp focus opens the themed tooltip');
 announcementTimestamp.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
 check(tip.style.display==='none','Escape dismisses the timestamp tooltip');
 host.innerHTML=renderFeedContents(Array.from({length:5},(_,i)=>({...base,username:'New player '+i,type:'user_joined'})),null,'').html;
 updateFeedTimes(host,[host]);
 const joinToggle=host.querySelector('.feed-user-group--joins > .feed-group-toggle');
 const groupedTime=joinToggle.querySelector('time');
 check(groupedTime&&!groupedTime.hasAttribute('tabindex'),'group timestamp leaves the toggle as the single tab stop');
 joinToggle.focus();
 check(tip.style.display==='block'&&tip.textContent===groupedTime.dataset.tooltip,'focusing the group toggle presents its timestamp');
 joinToggle.blur();
 check(tip.style.display==='none','blur dismisses the grouped timestamp tooltip');
 const recent={...base,type:'book_created',bookName:'New volume',bookIsPublic:true,userPublicProfile:true,seriesId:3,seriesName:'Older series',seriesIsPublic:true};
 const plain={...recent,seriesId:null,seriesName:null,bookName:'Book'};
 if(innerWidth>=1100){
  const rows=[plain,{...plain,bookId:2,ageRating:7,isFanTranslation:true},{...recent,bookId:3,seriesName:'Series'}];
  host.innerHTML=rows.map(entry=>_makeEntryHtml(entry)).join('');
  const heights=[...host.querySelectorAll('.feed-entry')].map(row=>row.getBoundingClientRect().height);
  check(heights.length===3&&host.querySelector('.book-age-tag')&&host.querySelector('.feed-series-tag'),'plain, rated and series activities rendered');
  check(Math.max(...heights)-Math.min(...heights)<1,'badges do not change single-line activity spacing');
  const runs=Array.from({length:6},(_,i)=>({...recent,type:'run_started',runIndex:i,bookId:i+10,bookLanguage:'en',ageRating:16}));
  const level={...base,type:'level_up',username:'Bob',level:5,levelTitle:'Rookie'};
  const series={...recent,username:'Ann',type:'series_created'};
  host.innerHTML=renderFeedContents([series,...runs,level,{...plain,username:'Alice',type:'book_added'}],null,'').html;
  const group=host.querySelector('.feed-user-group'),toggle=group.querySelector('.feed-group-toggle');
  const children=group.querySelector('.feed-group-body'),highlight=host.querySelector('.feed-entry--levelup');
  const normal=host.querySelector('.feed-day-content > .feed-entry:not(.feed-entry--levelup, .feed-entry--created)');
  const rect=element=>element.getBoundingClientRect();
  check(rect(normal).height>0&&rect(group.previousElementSibling).height>0,'plain activity and preceding series are visible');
  check(children.hidden&&Math.abs(rect(group).height+1-rect(normal).height)<0.25,'folded player group trims one pixel below the name');
  const usernameTop=row=>rect(row.querySelector('.feed-user')).top-rect(row).top;
  check(Math.abs(usernameTop(toggle)-usernameTop(normal))<1,'tightening a folded group preserves the username baseline');
  check(Math.abs(rect(highlight).top-rect(toggle).bottom)<0.25,'the next row starts directly under the collapsed player');
  check(Math.abs(rect(highlight).height-rect(normal).height)<0.25,'highlight does not enlarge an activity');
  const nameLeft=row=>rect(row.querySelector('.feed-user')).left;
  check(Math.abs(nameLeft(highlight)-nameLeft(group))<0.25,'highlight stays in the gutter');
  bindCreationInteractions(host,expanded);
  toggle.click();
  const first=children.firstElementChild;
  check(!children.hidden&&nameLeft(first)>nameLeft(toggle),'actions indent under their player');
  check(Math.abs(rect(first).top-rect(toggle).bottom)<0.25,'no gap before the first action');
  check(Math.abs(rect(group).height-rect(normal).height*(runs.length+1))<0.5,'expanded actions match the surrounding row spacing');
  expanded.clear();
 }
 const yesterday=Date.now()-86400000;
 const old={...recent,bookId:2,bookName:'Older volume',completedAt:yesterday};
 for(const anthology of [false,true]){
  const child=anthology?{...recent,parentBookId:9,parentBookName:'Older anthology',parentBookIsPublic:true}:recent;
  const parent=anthology?{...child,type:'book_created',isContainer:true,bookId:9,bookName:'Older anthology',completedAt:yesterday}:{...recent,type:'series_created',completedAt:yesterday};
  const olderChild=anthology?{...old,parentBookId:9,parentBookName:'Older anthology',parentBookIsPublic:true}:old;
  host.innerHTML=renderFeedContents([child,olderChild,parent],null,'').html;
  bindCreationInteractions(host,expanded);
  const cards=host.querySelectorAll('.feed-day-card');
  check(cards.length===2,'creation dates retain separate day cards');
  const toggle=cards[0].querySelector('.feed-group-toggle'),group=document.getElementById(toggle.dataset.target);
  check(group.hidden&&toggle.getAttribute('aria-expanded')==='false','today’s new book starts folded');
  check(group.querySelectorAll('.feed-book-btn').length===1&&group.querySelector('.feed-book-btn').dataset.bookId==='1','today contains only the new book');
  check(!cards[1].querySelector('[data-book-id="1"]'),'new book never moves to older day');
  toggle.click();check(!group.hidden&&toggle.getAttribute('aria-expanded')==='true','creation group expands');
  host.innerHTML=renderFeedContents([{...child,bookId:4,bookName:'Another new volume'},child,olderChild,parent],null,'').html;
  bindCreationInteractions(host,expanded);
  const fresh=host.querySelector('.feed-group-toggle');
  check(fresh.getAttribute('aria-expanded')==='true'&&!document.getElementById(fresh.dataset.target).hidden,'live addition retains expansion');
  check(document.documentElement.scrollWidth<=innerWidth,'container heading fits viewport');
  expanded.clear();
 }
 for(const anthology of [false,true]){
  const member=(container,index)=>({
   ...recent,bookId:100+container*10+index,bookName:'Volume '+container+'-'+index,
   ...(anthology
    ? {seriesId:null,seriesName:null,parentBookId:20+container,parentBookName:'Anthology '+container,parentBookIsPublic:true}
    : {seriesId:20+container,seriesName:'Series '+container})
  });
  const twoContainers=[...Array.from({length:4},(_,i)=>member(1,i)),...Array.from({length:2},(_,i)=>member(2,i))];
  host.innerHTML=renderFeedContents(twoContainers,null,'').html;
  bindCreationInteractions(host,expanded);
  check(!host.querySelector('.feed-user-group--created'),'four books plus two books in two existing containers do not form a daily group');
  const toggles=[...host.querySelectorAll('.feed-catalog-group .feed-group-toggle')];
  check(toggles.length===2,'each existing container has its own toggle');
  const bodies=toggles.map(toggle=>document.getElementById(toggle.dataset.target));
  check(bodies.every(body=>body.hidden),'both container rows start folded');
  toggles[0].click();
  check(!bodies[0].hidden&&bodies[1].hidden,'expanding a container leaves the other folded');
  toggles[1].click();
  check(bodies.map(body=>body.querySelectorAll('.feed-book-btn').length).sort().join(',')==='2,4','each container reveals only its own books');
  const sixContainers=[...twoContainers,...Array.from({length:4},(_,i)=>member(i+3,0))];
  expanded.clear();
  host.innerHTML=renderFeedContents(sixContainers,null,'').html;
  bindCreationInteractions(host,expanded);
  const outer=host.querySelector('.feed-user-group--created > .feed-group-toggle');
  check(outer?.querySelector('.feed-group-count').textContent===t(anthology?'feed.books_in_anthologies_created_today':'feed.books_in_series_created_today',{n:6}),'six distinct containers form a daily group counting containers');
  const body=document.getElementById(outer.dataset.target);
  check(body.hidden,'the daily group starts folded');
  outer.click();
  check(!body.hidden&&body.querySelectorAll('.feed-catalog-group .feed-group-toggle').length===6,'daily expansion retains six individual container toggles');
  const activity=getComputedStyle(body.querySelector('.feed-entry-content'));
  const labels=[outer,...host.querySelectorAll('.feed-user,.feed-group-count')];
  check(labels.some(label=>label.matches('button.feed-user-pub'))&&labels.some(label=>label.matches('span.feed-user-pub')),'both profile link layouts are present');
  check(labels.every(label=>{
   const style=getComputedStyle(label);
   return style.fontSize===activity.fontSize&&style.fontFamily===activity.fontFamily;
  }),'grouped and individual feed items share the same typeface and size');
  expanded.clear();
 }
 host.innerHTML='';
 await loadFeed();
 check(document.querySelectorAll('[data-feed-filter]').length===7,'ordinary players have filters');
 const times=[...host.querySelectorAll('.feed-entry > time')];
 check(times.length===3&&times.every(t=>t.dateTime&&t.textContent==='now'),'every activity shows its relative time');
 for(const time of times){
  const row=time.closest('.feed-entry');
  check(time.getBoundingClientRect().right<=row.getBoundingClientRect().right+1,'activity timestamp fits at right');
  check(time.getBoundingClientRect().left>=row.querySelector('.feed-entry-content').getBoundingClientRect().right,'activity timestamp stays beside the text');
 }
 admin=true;refreshFeedFilters();
 await document.fonts.ready;
 const buttons=()=>[...document.querySelectorAll('[data-feed-filter]')];
 check(buttons().length===7,'seven admin controls');
 check(buttons().every(b=>b.getAttribute('aria-pressed')==='true'),'all initially selected');
 const count=requests;
 const catalogFilter=document.querySelector('[data-feed-filter="catalog"]');
 catalogFilter.click();
 check(requests===count,'filtering performs no fetch');
 check(document.querySelector('[data-feed-filter="catalog"]').getAttribute('aria-pressed')==='false','catalog disabled');
 check(document.activeElement.dataset.feedFilter==='catalog','focus retained after header update');
 check(document.querySelector('[data-feed-filter="catalog"]')===catalogFilter,'filter keeps its original control');
 check(document.querySelectorAll('.feed-entry').length===2,'only runs and milestone remain');
 const survivingTimes=[...host.querySelectorAll('.feed-entry > time')];
 check(survivingTimes[0]===times[1]&&survivingTimes[1]===times[2],'filter keeps unchanged activities and their tooltips in place');
 await loadFeed();
 check(document.querySelector('[data-feed-filter="catalog"]').getAttribute('aria-pressed')==='false','SSE refresh preserves selection');
 for(const key of FEED_FILTERS.filter(key=>key!=='catalog'))document.querySelector('[data-feed-filter="'+key+'"]').click();
 check(buttons().every(b=>b.getAttribute('aria-pressed')==='true'),'turning off the last category selects all');
 check(document.querySelectorAll('.feed-entry').length===3,'all activity restored');
 check(document.querySelector('.feed-pinned-card'),'the pinned announcement remains visible');
 check(Object.keys(savedPrefs.at(-1).feedFilters).length===FEED_FILTERS.length &&
   FEED_FILTERS.every(key=>savedPrefs.at(-1).feedFilters[key]===true),'the full reset is saved');
 const header=document.getElementById('feed-header'),heading=header.querySelector('.feed-header-label'),group=header.querySelector('.feed-filters');
 check((getComputedStyle(heading).display==='none')===(innerWidth<=768),'activity heading hidden only on mobile');
 check(getComputedStyle(group).display!=='none','mobile retains feed filters');
 const fallback=document.createElement('div');fallback.id='feed-header';fallback.textContent='Activity (last 30 days)';document.body.append(fallback);
 check((getComputedStyle(fallback).display==='none')===(innerWidth<=768),'fallback activity heading hidden only on mobile');fallback.remove();
 check(header.scrollWidth<=header.clientWidth+1,'header does not overflow');
 check(document.documentElement.scrollWidth<=innerWidth+1,'page does not overflow');
 for(const b of buttons()){
  const r=b.getBoundingClientRect();
  check(r.left>=0&&r.right<=innerWidth,'filter remains within viewport');
  check(getComputedStyle(b).backgroundColor!=='rgba(0, 0, 0, 0)','themed filter background');
 }
 if(header.clientWidth>=650){
  const h=heading.getBoundingClientRect(),g=group.getBoundingClientRect();
  check(Math.abs((h.top+h.bottom)/2-(g.top+g.bottom)/2)<2,'desktop header shares one row');
  check(Math.abs(g.right-header.getBoundingClientRect().right)<2,'filters align right');
 }
 admin=false;refreshFeedFilters();check(buttons().length===7,'ordinary players retain controls');
 moderator=true;refreshFeedFilters();check(buttons().length===7,'lorekeeper controls available');
 document.querySelector('[data-feed-filter="runs"]').click();
 check(document.querySelectorAll('.feed-entry').length===2,'lorekeeper can filter runs');
 moderator=false;refreshFeedFilters();check(buttons().length===7,'role changes retain controls');
 token=null;_hooks.publicFetch=apiFetch;await loadFeed();
 check(buttons().every(b=>b.getAttribute('aria-pressed')==='true'),'guest filters reset after logout');
 document.querySelector('[data-feed-filter="runs"]').click();
 check(document.querySelectorAll('.feed-entry').length===2,'guest can filter runs');
 admin=true;token='other-admin';await loadFeed();
 check(buttons().every(b=>b.getAttribute('aria-pressed')==='true'),'account switch resets filters');
 document.body.dataset.test=JSON.stringify({width:innerWidth,checks:'all players and guests, local toggles, focus, live refresh, empty state, responsive header'});
}catch(error){document.body.dataset.failure=error.stack;}
`;

(async () => {
  try {
    const css = ['base/app', 'components/feed', 'components/public-profile', 'layouts/play', 'layouts/landing', 'layouts/responsive', 'components/tooltip'].map(name => `<link rel="stylesheet" href="file://${repo}/public/css/${name}.css">`).join('');
    const file = path.join(scratch, 'filters.html');
    fs.writeFileSync(file, `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}<body><div id="landing-wrapper"><div id="feed-panel"><div id="feed-content"></div></div></div><script>addEventListener('error',e=>document.body.dataset.failure=e.message)</script><script type="module">${script}</script>`);
    for (const width of [320, 390, 1100, 1920]) {
      console.log(JSON.stringify(await browser({ file, root, width, profile: path.join(scratch, 'profile-' + width), chromium: process.env.CHROMIUM })));
    }
  } finally { fs.rmSync(scratch, { recursive: true, force: true }); }
})().catch(error => { console.error(error); process.exitCode = 1; });
