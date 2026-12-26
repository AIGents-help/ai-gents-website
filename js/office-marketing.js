// Staff-only AI Gents marketing queue. Rows live in ag_marketing_posts.
// Flow: Ready (in the queue, cleared to post) -> Posted, or removed. No approval step: Tony removes what he doesn't like.
// 'approved' is a legacy status, shown as Ready. A refill agent keeps TARGET posts Ready; each new one drops a Notifications entry.
const TARGET=5;
const STATUSES=['idea','ready','posted','skipped'];
const norm=s=>s==='approved'?'ready':s;
const LABEL={idea:'Idea',ready:'Ready to post',posted:'Posted',skipped:'Skipped'};
const CHANNELS={gbp:'Google Business',facebook:'Facebook',instagram:'Instagram',tiktok:'TikTok',linkedin:'LinkedIn',youtube:'YouTube Shorts'};
const SIDES={enterprise:'Enterprise',industrial:'Industrial',both:'Both'};
const when=p=>p.scheduled_for?new Date(p.scheduled_for).getTime():Infinity;
const posts=rows=>(rows.ag_marketing_posts||[]).map(p=>({...p,status:norm(p.status)})).sort((a,b)=>STATUSES.indexOf(a.status)-STATUSES.indexOf(b.status)||(a.status==='ready'?when(a)-when(b):0)||new Date(b.created_at)-new Date(a.created_at));
const dayKey=d=>new Date(d).toLocaleDateString('en-CA',{timeZone:'America/New_York'});
const slotLabel=p=>p.scheduled_for?new Date(p.scheduled_for).toLocaleString('en-US',{timeZone:'America/New_York',weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'';
const SLOT={review:'Review Kick-Start',other:'Other'};
function adCopy(p,h){
 const a=p.ad_copy;if(!a)return '';
 const m=a.meta||{},g=a.google||{};
 const text=['META','Primary text: '+(m.primary_text||''),'Headline: '+(m.headline||''),'Description: '+(m.description||''),'Button: '+(m.cta_button||''),'','GOOGLE','Headlines: '+(g.headlines||[]).join(' | '),'Long headline: '+(g.long_headline||''),'Descriptions: '+(g.descriptions||[]).join(' | '),'','Link: '+(a.url||'')].join('\n');
 return '<details><summary>Ad copy (Meta + Google)</summary><pre class="mk-adcopy">'+h(text)+'</pre><button class="btn alt small" type="button" data-mk-copyad="'+h(p.id)+'">Copy ad copy</button></details>';
}

function postCard(p,h){
 const isVideo=/\.(mp4|webm|mov)(\?|$)/i.test(p.asset_url||'');
 const media=p.asset_url?(isVideo?'<video src="'+h(p.asset_url)+'#t=0.1" controls playsinline preload="metadata"></video>':'<img src="'+h(p.asset_url)+'" alt="'+h(p.title)+'" loading="lazy">'):'<div class="mk-noasset">No asset yet</div>';
 const next=p.status==='idea'?['ready','Move to Ready']:p.status==='ready'?['posted','Mark posted']:null;
 return '<article class="card mk-card" data-mk-row data-status="'+h(p.status)+'" data-day="'+h(p.scheduled_for?dayKey(p.scheduled_for):'')+'" data-side="'+h(p.side)+'">'+
  '<div class="mk-media">'+media+'</div><div class="mk-body">'+
  '<div class="eyebrow"><span class="pill mk-status mk-'+h(p.status)+'">'+h(LABEL[p.status]||p.status)+'</span> <span class="pill">'+h(p.format)+'</span> <span class="pill event-side event-side-'+h(p.side)+'">'+h(SIDES[p.side]||p.side)+'</span>'+(p.episode?' <span class="tiny muted">'+h(p.episode)+'</span>':'')+'</div>'+
  (p.status==='ready'&&p.scheduled_for?'<div class="mk-when">Post '+h(slotLabel(p))+(p.slot?' · '+h(SLOT[p.slot]||p.slot):'')+'</div>':'')+'<h3>'+h(p.title)+'</h3>'+(p.hook?'<p class="mk-hook">“'+h(p.hook)+'”</p>':'')+
  (p.caption?'<details><summary>Caption</summary><p class="mk-caption">'+h(p.caption).replace(/\n/g,'<br>')+'</p><button class="btn alt small" type="button" data-mk-copy="'+h(p.id)+'">Copy caption</button></details>':'')+
  adCopy(p,h)+'<small class="muted">Channels: '+(p.channels||[]).map(c=>h(CHANNELS[c]||c)).join(', ')+'</small>'+
  (p.posted_url?'<small><a href="'+h(p.posted_url)+'" target="_blank" rel="noopener">View live post ↗</a></small>':'')+
  (p.notes?'<small class="muted">Note: '+h(p.notes)+'</small>':'')+
  '<div class="action-area mk-actions">'+(next?'<button class="btn small" type="button" data-mk-advance="'+h(p.id)+'" data-to="'+next[0]+'">'+next[1]+'</button>':'')+
  (p.asset_url?'<button class="btn small" type="button" data-mk-save="'+h(p.id)+'">'+(isVideo?'Save video':'Save image')+'</button>':'')+
  (p.caption?'<button class="btn alt small" type="button" data-mk-copy="'+h(p.id)+'">Copy caption</button>':'')+
  '<select data-mk-status="'+h(p.id)+'" aria-label="Post status">'+STATUSES.map(s=>'<option value="'+s+'"'+(s===p.status?' selected':'')+'>'+LABEL[s]+'</option>').join('')+'</select>'+
  '<button class="btn alt small" type="button" data-mk-delete="'+h(p.id)+'">Remove</button></div></div></article>';
}

export function marketingOverviewCard({rows,escape}){
 const all=posts(rows),ready=all.filter(p=>p.status==='ready').length,posted=all.filter(p=>p.status==='posted').length;
 return '<section class="card" style="margin-top:20px"><div class="section-head"><div><h2>Marketing queue</h2><p>'+ready+' ready to post · '+posted+' posted · daily mix 2 Review + 1 other.</p></div><button class="btn alt small" type="button" data-view="marketing">Open queue →</button></div></section>';
}

export function marketingPage({rows,escape}){
 const h=escape,all=posts(rows),count=s=>all.filter(p=>p.status===s).length;
 const filters=[['ready','Ready to post'],['today','Today'],['posted','Posted'],['all','All']];
 return '<div class="section-head"><div><h2>Marketing queue</h2><p>Daily mix: <strong>2 Review Kick-Start posts + 1 other</strong>, each with a suggested time and ad-ready copy for Meta and Google.</p></div><button class="btn" type="button" data-mk-new>+ Add post</button></div>'+
 '<div class="grid mk-stats" style="margin-bottom:18px">'+[['Today',all.filter(p=>p.status==='ready'&&p.scheduled_for&&dayKey(p.scheduled_for)===dayKey(Date.now())).length],['Ready to post',count('ready')],['Posted',count('posted')],['Skipped',count('skipped')],['Ideas',count('idea')]].map(([n,v])=>'<div class="card"><p class="eyebrow">'+n+'</p><div class="stat">'+v+'</div></div>').join('')+'</div>'+
 '<p class="tiny muted">Everything here is ready to post. No approval step: post what you like, Remove what you don\'t, then tap Mark posted. On your phone, Save image (or Save video) opens the share sheet: pick Save Image or Save Video to put it in Photos. The caption is copied at the same time, so you can paste it into Instagram, Facebook or TikTok. A refill agent adds each day\'s 3 posts at 6:11 AM and each new one shows up in Notifications. Nothing is published automatically.</p>'+
 '<div class="action-area" style="margin:14px 0">'+filters.map(([id,n],i)=>'<button class="btn alt small" type="button" data-mk-filter="'+id+'" aria-pressed="'+(i===0)+'">'+n+'</button>').join('')+'</div>'+
 '<div class="mk-grid">'+(all.length?all.map(p=>postCard(p,h)).join(''):'<div class="empty">The queue is empty. Add a post or wait for the refill agent.</div>')+'</div>'+
 '<dialog class="event-dialog" id="mk-dialog"><form method="dialog" id="mk-form" class="dialog-card"><h3>Add a post</h3>'+
 '<label class="form-field">Title<input name="title" required maxlength="160"></label>'+
 '<label class="form-field">Hook (on-image line)<input name="hook" maxlength="160"></label>'+
 '<label class="form-field">Caption<textarea name="caption" rows="4" maxlength="2200"></textarea></label>'+
 '<div class="two"><label class="form-field">Format<select name="format"><option value="still">Still</option><option value="reel">Reel</option><option value="carousel">Carousel</option><option value="text">Text only</option></select></label><label class="form-field">Side<select name="side"><option value="enterprise">Enterprise</option><option value="industrial">Industrial</option><option value="both">Both</option></select></label></div>'+
 '<label class="form-field">Asset URL (image or video)<input name="asset_url" type="url"></label>'+
 '<div class="dialog-buttons"><button class="btn alt" type="button" data-mk-cancel>Cancel</button><button class="btn" type="submit">Add to queue</button></div></form></dialog>';
}

export function marketingWire({root,supabase,rows,reload,notify}){
 const all=rows.ag_marketing_posts||[];
 const applyFilter=f=>root.querySelectorAll('[data-mk-row]').forEach(r=>{const s=r.dataset.status;r.hidden=f==='all'?false:f==='today'?!(s==='ready'&&r.dataset.day===dayKey(Date.now())):f==='ready'?!['ready','idea'].includes(s):s!==f;});
 applyFilter('ready');
 root.querySelectorAll('[data-mk-filter]').forEach(btn=>btn.onclick=()=>{root.querySelectorAll('[data-mk-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));applyFilter(btn.dataset.mkFilter);});
 const setStatus=async(id,status,el)=>{
  const patch={status};
  if(status==='posted'){const url=prompt('Link to the live post (optional):','');if(url===null)return false;if(url.trim())patch.posted_url=url.trim();}
  if(el)el.disabled=true;const {error}=await supabase.from('ag_marketing_posts').update(patch).eq('id',id);
  if(error){notify(error.message);if(el)el.disabled=false;return false;}await reload();return true;
 };
 root.querySelectorAll('[data-mk-advance]').forEach(b=>b.onclick=()=>setStatus(b.dataset.mkAdvance,b.dataset.to,b));
 root.querySelectorAll('[data-mk-status]').forEach(sel=>sel.onchange=async()=>{const before=norm(all.find(p=>p.id===sel.dataset.mkStatus)?.status);if(!(await setStatus(sel.dataset.mkStatus,sel.value,sel))&&before)sel.value=before;});
 root.querySelectorAll('[data-mk-copyad]').forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(b.previousElementSibling?.textContent||'');b.textContent='Copied';}catch{notify('Copy failed. Select the text instead.');}});
 root.querySelectorAll('[data-mk-copy]').forEach(b=>b.onclick=async()=>{const p=all.find(x=>x.id===b.dataset.mkCopy);try{await navigator.clipboard.writeText(p?.caption||'');b.textContent='Copied';}catch{notify('Copy failed. Select the caption text instead.');}});
 const fileCache=new Map();
 const fileFor=async p=>{if(fileCache.has(p.id))return fileCache.get(p.id);const url=new URL(p.asset_url,location.origin).href;const res=await fetch(url,{mode:'cors'});if(!res.ok)throw new Error('HTTP '+res.status);const blob=await res.blob();const ext=(blob.type.split('/')[1]||url.split('.').pop()||'bin').replace('jpeg','jpg').replace('quicktime','mov');const name=(p.title||'ai-gents-post').replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'').slice(0,50).toLowerCase()+'.'+ext;const file=new File([blob],name,{type:blob.type});fileCache.set(p.id,file);return file;};
 const save=async(b)=>{const p=all.find(x=>x.id===b.dataset.mkSave);if(!p?.asset_url)return;const label=b.dataset.label||b.textContent;b.dataset.label=label;
  try{
   if(p.caption&&navigator.clipboard)navigator.clipboard.writeText(p.caption).catch(()=>{});
   const cached=fileCache.has(p.id);if(!cached){b.textContent='Preparing…';b.disabled=true;}
   const file=await fileFor(p);b.disabled=false;
   if(navigator.canShare&&navigator.canShare({files:[file]})){
    try{await navigator.share({files:[file]});b.textContent='Saved ✓';return;}
    catch(e){if(e.name==='AbortError'){b.textContent=label;return;}if(e.name==='NotAllowedError'){b.textContent='Tap again to save';return;}throw e;}
   }
   const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);b.textContent='Downloaded ✓';
  }catch(e){b.disabled=false;b.textContent=label;window.open(new URL(p.asset_url,location.origin).href,'_blank','noopener');notify('Opened the file in a new tab. Press and hold it to save.');}
 };
 root.querySelectorAll('[data-mk-save]').forEach(b=>b.onclick=()=>save(b));
 root.querySelectorAll('[data-mk-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('Remove this post from the queue?'))return;b.disabled=true;const {error}=await supabase.from('ag_marketing_posts').delete().eq('id',b.dataset.mkDelete);if(error){notify(error.message);b.disabled=false;}else await reload();});
 const dlg=root.querySelector('#mk-dialog'),form=root.querySelector('#mk-form');
 root.querySelector('[data-mk-new]')?.addEventListener('click',()=>dlg?.showModal());
 root.querySelector('[data-mk-cancel]')?.addEventListener('click',()=>dlg?.close());
 form?.addEventListener('submit',async ev=>{ev.preventDefault();const f=new FormData(form),v=k=>String(f.get(k)||'').trim()||null;
  const {error}=await supabase.from('ag_marketing_posts').insert({title:v('title'),hook:v('hook'),caption:v('caption'),format:v('format')||'still',side:v('side')||'enterprise',asset_url:v('asset_url'),status:'ready',source:'manual'});
  if(error){notify(error.message);return;}dlg.close();await reload();});
}
