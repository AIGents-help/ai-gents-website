// Staff-only prospect list: local businesses (Enterprise) and plants (Industrial) worth reaching out to.
// Rows live in ag_prospects. A scan every two weeks adds new ones; a database trigger posts one Notifications entry per scan.
const STATUSES=[['new','New'],['contacted','Contacted'],['talking','Talking'],['won','Won'],['not_a_fit','Not a fit']];
const SIDES={enterprise:'Enterprise',industrial:'Industrial'};
const label=s=>(STATUSES.find(x=>x[0]===s)||[s,s])[1];
const open=p=>!['won','not_a_fit'].includes(p.status);
const sorted=rows=>(rows.ag_prospects||[]).slice().sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));

function prospectRow(p,h,compact){
 const where=[p.category,p.city].filter(Boolean).join(' · ');
 const who=[p.contact_name,p.contact_role].filter(Boolean).join(', ');
 return '<div class="item event-row" data-prospect-row data-side="'+h(p.side)+'" data-status="'+h(p.status)+'"><div class="event-main">'+
  '<div class="eyebrow">Added '+h(new Date(p.created_at).toLocaleDateString('en-US',{month:'short',day:'numeric'}))+' <span class="pill event-side event-side-'+h(p.side)+'">'+h(SIDES[p.side]||p.side)+'</span></div>'+
  '<strong>'+h(p.business_name)+'</strong><small>'+h(where)+(who?' · '+h(who):'')+(p.phone?' · '+h(p.phone):'')+'</small>'+
  (p.signal&&!compact?'<small class="event-fit">Why now: '+h(p.signal)+'</small>':'')+
  (p.pitch&&!compact?'<small class="event-fit">Pitch: '+h(p.pitch)+'</small>':'')+'</div>'+
  '<div class="action-area">'+(p.website?'<a class="btn alt small" href="'+h(p.website)+'" target="_blank" rel="noopener">Website ↗</a>':'')+
  (p.source_url&&!compact?'<a class="btn alt small" href="'+h(p.source_url)+'" target="_blank" rel="noopener">Source ↗</a>':'')+
  (compact?'<span class="pill">'+h(label(p.status))+'</span>':
   '<select class="small-status" data-prospect-status="'+h(p.id)+'" aria-label="Prospect status">'+STATUSES.map(([v,n])=>'<option value="'+v+'"'+(v===p.status?' selected':'')+'>'+n+'</option>').join('')+'</select>'+
   '<button class="btn alt small" type="button" data-prospect-delete="'+h(p.id)+'" aria-label="Remove prospect">Remove</button>')+
  '</div></div>';
}

export function prospectsOverviewCard({rows,escape}){
 const fresh=sorted(rows).filter(p=>p.status==='new').slice(0,4);
 return '<section class="card" style="margin-top:20px"><div class="section-head"><div><h2>Prospects to contact</h2><p>Newest businesses worth reaching out to.</p></div><button class="btn alt small" type="button" data-view="prospects">All prospects →</button></div>'+
  (fresh.length?fresh.map(p=>prospectRow(p,escape,true)).join(''):'<div class="empty">No new prospects. The scan adds more on the 1st and 15th of each month.</div>')+'</section>';
}

export function prospectsPage({rows,escape}){
 const h=escape,all=sorted(rows),active=all.filter(open),closed=all.filter(p=>!open(p));
 const filters=[['all','All'],['enterprise','Enterprise'],['industrial','Industrial'],['new','New'],['contacted','Contacted'],['talking','Talking']];
 return '<div class="section-head"><div><h2>Prospects</h2><p>Businesses worth reaching out to: Delaware County small and medium businesses on the Enterprise side, refineries, chemical plants and process sites on the Industrial side.</p></div><button class="btn" type="button" data-prospect-new>+ Add prospect</button></div>'+
 '<p class="tiny muted">A scan adds new prospects on the 1st and 15th of each month and posts a summary to Notifications. Move each one along as you work it.</p>'+
 '<div class="action-area" style="margin:14px 0">'+filters.map(([id,n],i)=>'<button class="btn alt small" type="button" data-prospect-filter="'+id+'" aria-pressed="'+(i===0)+'">'+n+'</button>').join('')+'</div>'+
 '<section class="card">'+(active.length?active.map(p=>prospectRow(p,h,false)).join(''):'<div class="empty">No open prospects yet.</div>')+'</section>'+
 (closed.length?'<details class="card" style="margin-top:20px"><summary>Won or not a fit ('+closed.length+')</summary>'+closed.map(p=>prospectRow(p,h,false)).join('')+'</details>':'')+
 '<dialog class="event-dialog" id="prospect-dialog"><form method="dialog" id="prospect-form" class="dialog-card"><h3>Add a prospect</h3>'+
 '<label class="form-field">Business name<input name="business_name" required maxlength="160"></label>'+
 '<div class="two"><label class="form-field">Side<select name="side"><option value="enterprise">Enterprise</option><option value="industrial">Industrial</option></select></label><label class="form-field">Type of business<input name="category" maxlength="80"></label></div>'+
 '<div class="two"><label class="form-field">City<input name="city" maxlength="80"></label><label class="form-field">Phone<input name="phone" maxlength="40"></label></div>'+
 '<div class="two"><label class="form-field">Contact<input name="contact_name" maxlength="120"></label><label class="form-field">Role<input name="contact_role" maxlength="80"></label></div>'+
 '<label class="form-field">Website<input name="website" type="url"></label>'+
 '<label class="form-field">Why now<input name="signal" maxlength="240"></label><label class="form-field">Pitch<input name="pitch" maxlength="240"></label>'+
 '<div class="dialog-buttons"><button class="btn alt" type="button" data-prospect-cancel>Cancel</button><button class="btn" type="submit">Save prospect</button></div></form></dialog>';
}

export function prospectsWire({root,supabase,reload,notify}){
 root.querySelectorAll('[data-prospect-filter]').forEach(btn=>btn.onclick=()=>{
  const f=btn.dataset.prospectFilter;
  root.querySelectorAll('[data-prospect-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
  root.querySelectorAll('[data-prospect-row]').forEach(r=>{r.hidden=f==='all'?false:(f==='enterprise'||f==='industrial')?r.dataset.side!==f:r.dataset.status!==f;});
 });
 root.querySelectorAll('[data-prospect-status]').forEach(sel=>sel.onchange=async()=>{
  sel.disabled=true;const {error}=await supabase.from('ag_prospects').update({status:sel.value}).eq('id',sel.dataset.prospectStatus);
  if(error){notify(error.message);sel.disabled=false;}else await reload();
 });
 root.querySelectorAll('[data-prospect-delete]').forEach(b=>b.onclick=async()=>{
  if(!confirm('Remove this prospect from The Office?'))return;
  b.disabled=true;const {error}=await supabase.from('ag_prospects').delete().eq('id',b.dataset.prospectDelete);
  if(error){notify(error.message);b.disabled=false;}else await reload();
 });
 const dialog=root.querySelector('#prospect-dialog'),form=root.querySelector('#prospect-form');
 root.querySelector('[data-prospect-new]')?.addEventListener('click',()=>dialog?.showModal());
 root.querySelector('[data-prospect-cancel]')?.addEventListener('click',()=>dialog?.close());
 if(form)form.onsubmit=async ev=>{
  ev.preventDefault();const v=Object.fromEntries(new FormData(form));const btn=form.querySelector('[type=submit]');btn.disabled=true;
  const n=k=>v[k]?.trim()||null;
  const record={business_name:v.business_name.trim(),side:v.side,category:n('category'),city:n('city'),phone:n('phone'),contact_name:n('contact_name'),contact_role:n('contact_role'),website:n('website'),signal:n('signal'),pitch:n('pitch'),source:'manual'};
  const {error}=await supabase.from('ag_prospects').insert(record);
  if(error){notify(error.message);btn.disabled=false;}else{dialog.close();await reload();}
 };
}
