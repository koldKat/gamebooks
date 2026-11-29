const fs = require('node:fs');
const path = require('node:path');
const checkBrowser = require('../battlesim/browser-harness.cjs');

const root = process.env.TMPDIR;
if (!root?.startsWith('/media/koldKat/MediaDrive/.tmp/')) throw Error('Use MediaDrive scratch');
const repo = process.cwd();
const source = fs.readFileSync('public/index.html', 'utf8');
const start = source.indexOf('<div id="app-banner">');
const end = source.indexOf('<div id="books-tip-bar"', start);
if (start < 0 || end < 0) throw Error('Banner markup not found');
const markup = source.slice(start, end);
const booksStart = source.indexOf('<div class="books-header">');
const booksMarkup = source.slice(booksStart, source.indexOf('<div id="party-invites-section">', booksStart));
const inboxMarkup = source.slice(source.indexOf('<div id="inbox-modal-overlay"'), source.indexOf('<div id="confirm-overlay"'));
const scratch = fs.mkdtempSync(path.join(root, 'mobile-banner-'));

(async () => {
  try {
    const css = ['base/app', 'layouts/landing', 'base/reduce-motion', 'components/feedback', 'components/profile', 'layouts/responsive', 'components/collectibles', 'components/shop'].map(name =>
      `<link rel="stylesheet" href="file://${repo}/public/css/${name}.css">`).join('');
    const script = `
      const check=(ok,label)=>{if(!ok)throw Error(label);};
      document.getElementById('app-version').textContent='v. 1.0.13.0';
      for(const node of document.querySelectorAll('#app-banner-btns [style]'))node.style.display='';
      document.fonts.ready.then(async()=>{
        const profile=await import('file://${repo}/public/js/account/profile.js');
        profile.initProfile();
        const banner=document.getElementById('app-banner');
        const title=document.getElementById('app-banner-title');
        const brand=document.getElementById('app-banner-brand');
        const buttons=document.getElementById('app-banner-btns');
        const t=title.getBoundingClientRect(),b=brand.getBoundingClientRect();
        const mobile=innerWidth<=768;
        check(title.scrollWidth<=title.clientWidth+1,'title overflow');
        check(banner.scrollWidth<=banner.clientWidth+1,'banner overflow '+JSON.stringify({width:innerWidth,banner:banner.clientWidth,scroll:banner.scrollWidth,buttons:[...buttons.querySelectorAll('button')].filter(b=>b.getBoundingClientRect().width).map(b=>({id:b.id,w:b.getBoundingClientRect().width}))}));
        if(mobile){
          check(Math.abs((t.top+t.bottom)/2-(b.top+b.bottom)/2)<2,'brand and title must share row');
          check(t.right<=b.left+1,'brand overlaps title');
          check(buttons.getBoundingClientRect().top>=Math.max(t.bottom,b.bottom),'buttons below heading');
          const tools=[...document.querySelectorAll('#app-banner-tools button,#app-banner-tools a')];
          const dock=document.getElementById('app-banner-community');
          const dockBounds=dock.getBoundingClientRect();
          check(getComputedStyle(dock).position==='fixed'&&Math.abs(dockBounds.right-(innerWidth-10))<1&&Math.abs(dockBounds.bottom-(innerHeight-10))<1,'bottom-right mobile dock');
          check(getComputedStyle(buttons).justifyContent==='flex-start','top buttons left-aligned');
          const first=tools[0].getBoundingClientRect();
          for(const tool of tools){
            const bounds=tool.getBoundingClientRect();
            const docked=dock.contains(tool);
            check(bounds.height===(docked?36:30)&&bounds.width>=30,'consistent utility target');
            if(docked){
              check(Math.abs(bounds.top-first.top)<1,'single dock row');
              check(bounds.left>=dockBounds.left&&bounds.right<=dockBounds.right,'dock encloses every button');
            }
            check(tool.textContent.trim()||tool.getAttribute('aria-label'),'accessible utility name');
            if(!['notif-btn','collectibles-btn','display-settings-btn','profile-btn'].includes(tool.id)){
              const icon=getComputedStyle(tool,'::before');
              check(icon.width==='18px'&&icon.maskImage.includes('svg'),'SVG utility icon');
            }
          }
          for(const id of ['mobile-books-btn','mobile-addbook-btn']){
            const style=getComputedStyle(document.getElementById(id));
            check(Math.abs(parseFloat(style.height)-27.2)<.1&&parseFloat(style.fontSize)>13,'primary button styling retained');
            check(style.animationName!=='none','primary navigation pulse retained');
          }
          const topIds=['mobile-addbook-btn','mobile-books-btn','bonus-gc-btn','notif-btn','collectibles-btn','display-settings-btn','profile-btn'];
          const centers=topIds.map(id=>{const r=document.getElementById(id).getBoundingClientRect();return (r.top+r.bottom)/2;});
          check(Math.max(...centers)-Math.min(...centers)<1,'single top button row');
          const iconIds=['bonus-gc-btn','notif-btn','collectibles-btn','display-settings-btn','profile-btn'];
          const bounds=iconIds.map(id=>document.getElementById(id).getBoundingClientRect());
          check(bounds.every(r=>r.width===30&&r.height===30),'matching utility buttons');
          check(bounds.every((r,i)=>!i||r.left>bounds[i-1].right),'utility button order');
          check(Math.abs(bounds.at(-1).right-buttons.getBoundingClientRect().right)<1,'utilities aligned right '+JSON.stringify({width:innerWidth,last:bounds.at(-1).right,row:buttons.getBoundingClientRect().right}));
          check(document.getElementById('profile-btn').previousElementSibling.id==='display-settings-btn','profile follows settings');
          document.body.classList.add('guest-browsing');
          check(getComputedStyle(document.getElementById('profile-btn')).display==='none','guest profile hidden');
          document.body.classList.remove('guest-browsing');
        }else{
          check(document.getElementById('profile-btn').parentElement.classList.contains('books-header-right'),'desktop profile location retained');
          check(getComputedStyle(banner).display==='flex','desktop layout unchanged');
        }
        const state=await import('file://${repo}/public/js/core/state.js');
        const profileControl=document.getElementById(mobile?'mobile-books-profile-btn':'profile-btn');
        const accountName=profileControl.querySelector('.profile-button-username');
        const avatar=profileControl.querySelector('.avatar-circle');
        state.setToken('isolated-banner-test');
        state.setUsername('Trailkeeper');
        check(accountName.textContent==='Trailkeeper','signed-in username shown beside the avatar');
        if(mobile)document.body.classList.add('mobile-books-open');
        const nameBounds=accountName.getBoundingClientRect();
        const avatarBounds=avatar.getBoundingClientRect();
        check(nameBounds.width>24&&nameBounds.right<avatarBounds.left,'readable username fits left of the avatar');
        check(document.querySelector('.books-currencies').getBoundingClientRect().bottom<=avatarBounds.top,'currency row stays above the username');
        state.setUsername('Trailkeeper with a very long username');
        const booksHeader=document.querySelector('.books-header');
        check(booksHeader.scrollWidth<=booksHeader.clientWidth+1,'long username remains inside the My Books header');
        const {initLibraryCurrencyLayout}=await import('file://${repo}/public/js/boot/library-currencies.js');
        initLibraryCurrencyLayout();
        for(const id of ['bronze-display','silver-display','coins-display','diamonds-display','rubies-display']){
          const balance=document.getElementById(id);
          balance.hidden=false;
          balance.textContent='1,234';
        }
        const currencyRow=document.querySelector('.books-currencies').getBoundingClientRect();
        const crystals=document.querySelector('.books-crystals').getBoundingClientRect();
        const coins=document.querySelector('.books-coins').getBoundingClientRect();
        check(Math.abs(crystals.left-currencyRow.left)<1&&Math.abs(coins.right-currencyRow.right)<1,'crystals align left and coins align right');
        check(crystals.right<=coins.left&&booksHeader.scrollWidth<=booksHeader.clientWidth+1,'currency groups fit without overlapping');
        document.body.classList.add('books-searching');
        const currencies=document.querySelector('.books-currencies').getBoundingClientRect();
        const search=document.getElementById('books-search-inline').getBoundingClientRect();
        check(currencies.height>0&&search.height>0&&currencies.bottom<=search.top,'search keeps currencies visible above the field');
        document.body.classList.remove('books-searching');
        if(mobile){
          check(getComputedStyle(document.querySelector('#app-banner #profile-btn .profile-button-username')).display==='none','mobile feed retains its icon-only profile button');
          document.body.classList.remove('mobile-books-open');
        }else check(getComputedStyle(document.getElementById('mobile-books-profile-btn')).display==='none','desktop shows only one profile button');
        state.clearToken();
        check(accountName.textContent==='','signed-out banner clears the username');
        const notif=await import('file://${repo}/public/js/community/notif.js');
        const notificationButton=document.getElementById('notif-btn');
        notif._openNotifDropdown(notificationButton,{unseen:0,items:[]});
        const notificationBounds=document.getElementById('notif-dropdown').getBoundingClientRect();
        check(notificationBounds.left>=7.9&&notificationBounds.right<=innerWidth-7.9,'notification dropdown contained horizontally');
        notif._closeNotifDropdown();
        const inboxModule=await import('file://${repo}/public/js/community/inbox.js');
        inboxModule.initInbox(()=>null);
        state.setToken('isolated-banner-test');
        let unread=12;
        window.fetch=async()=>new Response(JSON.stringify([{user_unread:unread}]),{headers:{'Content-Type':'application/json'}});
        await notif.refreshInboxBadge();
        const inbox=document.getElementById('inbox-btn');
        check(inbox.dataset.unread==='12'&&inbox.textContent.includes('(12)'),'live unread count retained');
        if(mobile)check(getComputedStyle(inbox,'::after').content==='"12"','visible mobile unread badge');
        const bounds=inbox.getBoundingClientRect();
        check(document.elementFromPoint(bounds.x+bounds.width/2,bounds.y+bounds.height/2)?.closest('#inbox-btn')===inbox,'inbox tap target unobstructed');
        const normalFetch=window.fetch;
        let finishLoad;
        window.fetch=()=>new Promise(resolve=>{finishLoad=resolve;});
        inbox.click();
        const overlay=document.getElementById('inbox-modal-overlay');
        check(overlay.classList.contains('active')&&document.querySelector('#inbox-list [role="status"]'),'inbox opens immediately while loading');
        finishLoad(new Response('[]',{headers:{'Content-Type':'application/json'}}));
        await new Promise(resolve=>setTimeout(resolve,30));
        check(overlay.classList.contains('active')&&getComputedStyle(overlay).display==='flex','inbox opens from navigation');
        document.getElementById('inbox-close-btn').click();
        check(!overlay.classList.contains('active'),'inbox closes');
        window.fetch=async()=>{throw Error('Offline test');};
        inbox.click();await new Promise(resolve=>setTimeout(resolve,30));
        check(document.querySelector('#inbox-list [role="alert"]')&&document.querySelector('.inbox-retry-btn'),'failed inbox has visible retry');
        window.fetch=normalFetch;
        document.querySelector('.inbox-retry-btn').click();await new Promise(resolve=>setTimeout(resolve,30));
        check(!document.querySelector('.inbox-retry-btn')&&document.querySelector('.inbox-item'),'inbox retry recovers');
        document.getElementById('inbox-close-btn').click();
        window.fetch=()=>new Promise(resolve=>{finishLoad=resolve;});
        inbox.click();document.getElementById('inbox-close-btn').click();
        finishLoad(new Response('[]',{headers:{'Content-Type':'application/json'}}));
        await new Promise(resolve=>setTimeout(resolve,30));
        check(!overlay.classList.contains('active'),'late inbox response cannot reopen closed dialog');
        window.fetch=normalFetch;
        unread=0;await notif.refreshInboxBadge();
        check(inbox.dataset.unread===''&&!inbox.classList.contains('inbox-btn--active'),'read count clears');
        unread=2;await notif.refreshInboxBadge();
        notif.resetNotifBadgesForLogout();state.clearToken();
        check(!inbox.hasAttribute('data-unread'),'logout clears mobile badge');
        document.body.dataset.test=JSON.stringify({width:innerWidth,mobile,sameRow:Math.abs(t.top-b.top)<10});
      }).catch(error=>{document.body.dataset.failure=error.message;});`;
    const file = path.join(scratch, 'banner.html');
    fs.writeFileSync(file, `<!doctype html><meta charset="utf-8">${css}<body style="padding:0 12px"><script>addEventListener('error',e=>document.body.dataset.failure=e.message)</script>${markup}<div style="max-width:24rem">${booksMarkup}</div><div id="notif-dropdown" style="display:none"><div id="notif-list"></div><div id="notif-empty"></div></div>${inboxMarkup}<script>${script}</script>`);
    for (const width of [320, 360, 390, 768, 1100, 1366, 1920]) {
      console.log(JSON.stringify(await checkBrowser({ file, root, width,
        profile: path.join(scratch, 'profile-' + width), chromium: process.env.CHROMIUM })));
    }
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
