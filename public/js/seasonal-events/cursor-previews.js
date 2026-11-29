// Run companion previews only while they are visible.
import {cursorDesigns} from './cursor-designs.js';
export function createCursorPreviews(holder,season){
 return createDesignPreviews(holder,cursorDesigns[season]||[]);
}
export function createDesignPreviews(holder,designs,onActivate,tooltipFor,onVisibility){
 const gallery=document.createElement('div');gallery.className='season-cursor-gallery';
 const previews=designs.map(design=>{
  const item=document.createElement(onActivate?'button':'figure'),host=document.createElement('div'),label=document.createElement(onActivate?'span':'figcaption');
  if(onActivate){item.type='button';item.className='collectible-item';item.addEventListener('click',()=>onActivate(design.id));}
  if(tooltipFor)item.dataset.tooltip=tooltipFor(design.id);
  host.className='season-cursor-preview seasonal-inline-preview';host.dataset.cursorPreview=design.id;host.setAttribute('aria-hidden','true');label.textContent=design.label;
  item.append(host,label);gallery.append(item);return{host,design,visible:false,stop:null};
 });
 holder.append(gallery);
 const byHost=new Map(previews.map(item=>[item.host,item]));
 let disposed=false;
 function sync(){
  const active=!disposed&&!document.hidden;
  for(const item of previews){
   if(active&&item.visible&&item.host.isConnected&&!item.stop){
    item.stop=item.design.create({host:item.host,preview:true});
    onVisibility?.(item.design.id,true);
   }else if(item.stop&&(!active||!item.visible||!item.host.isConnected)){
    if(!disposed)for(const animation of item.host.getAnimations({subtree:true}))animation.cancel();
    item.stop();item.stop=null;
    onVisibility?.(item.design.id,false);
   }
  }
 }
 const observer=new IntersectionObserver(entries=>{
  if(disposed)return;
  for(const entry of entries)byHost.get(entry.target).visible=entry.isIntersecting;
  sync();
 },{threshold:.05});
 for(const item of previews)observer.observe(item.host);
 document.addEventListener('visibilitychange',sync);
 return()=>{
  disposed=true;observer.disconnect();document.removeEventListener('visibilitychange',sync);
  for(const animation of gallery.getAnimations({subtree:true}))animation.cancel();
  sync();gallery.remove();
 };
}
