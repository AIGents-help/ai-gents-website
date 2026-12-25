// Staff-only networking events feed: local business rapport (Enterprise) and plant/process-safety (Industrial).
// Rows live in ag_events; a database trigger drops a Notifications entry for every staff user when a new event is added.
const STATUSES=['suggested','maybe','going','attended','skipped'];
const SIDES={enterprise:'Enterprise',industrial:'Industrial',both:'Both'};
const when=e=>{const s=new Date(e.starts_at);return s.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:s.getFullYear()!==new Date().getFullYear()?'numeric':undefined})+' · '+s.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});};
const upcoming=rows=>(rows.ag_events||[]).filter(e=>new Date(e.ends_at||e.starts_at)>=new Date(Date.now()-864e5)).sort((a,b)=>new Date(a.starts_at)-new Date(b.starts_at));
const label=s=>s.charAt(0).toUpperCase()+s.slice(1);

function eventRow(e,h,compact){
 const where=[e.organizer,e.venue,e.city].filter(Boolean).join(' · ');
 return '<div class="item event-row" data-event-row data-side="'+h(e.audience)+'" data-status="'+h(e.status)+'"><div class="event-main">'+
  '<div class="eyebrow">'+h(when(e))+' <span class="pill event-side event-side-'+h(e.audience)+'">'+h(SIDES[e.audience]||e.audience)+'</span></div>'+
  '<strong>'+h(e.title)+'</strong><small>'+h(where)+(e.cost?' · '+h(e.cost):'')+'</small>'+
  (e.fit_reason&&!compact?'<small class="event-fit">Why go: '+h(e.fit_reason)+'</small>':'')+'</div>'+
  '<div class="action-area">'+(e.url?'<a class="btn alt small" href="'+h(e.url)+'" target="_blank" rel="noopener">Details ↗</a>':'')+
  (compact?'<span class="pill">'+h(label(e.status))+'</span>':
   '<button class="btn alt small" type="button" data-event-ics="'+h(e.id)+'">Add to calendar</button>'+
   '<select class="small-status" data-event-status="'+h(e.id)+'" aria-label="Event status">'+STATUSES.map(s=>'<option value="'+s+'"'+(s===e.status?' selected':'')+'>'+label(s)+'</option>').join('')+'</select>'+
   '<button class="btn alt small" type="button" data-event-delete="'+h(e.id)+'" aria-label="Remove event">Remove</button>')+
  '</div></div>';
}

export function eventsOverviewCard({rows,escape}){
 const soon=upcoming(rows).filter(e=>e.status!=='skipped'&&new Date(e.starts_at)<=new Date(Date.now()+21*864e5)).slice(0,4);
 return '<section class="card" style="margin-top:20px"><div class="section-head"><div><h2>Networking Events to Attend</h2><p>Networking and rapport-building in the next three weeks.</p></div><button class="btn alt small" type="button" data-view="events">All events →</button></div>'+
  (soon.length?soon.map(e=>eventRow(e,escape,true)).join(''):'<div class="empty">Nothing in the next three weeks. The scan adds new events on the 1st and 15th of each month.</div>')+'</section>';
}

export function eventsPage({rows,escape}){
 const h=escape,list=upcoming(rows),past=(rows.ag_events||[]).filter(e=>!list.includes(e)).sort((a,b)=>new Date(b.starts_at)-new Date(a.starts_at));
 const filters=[['all','All'],['enterprise','Enterprise'],['industrial','Industrial'],['going','Going']];
 return '<div class="section-head"><div><h2>Events</h2><p>Where to sell AI Gents and build rapport: Delaware County business groups on the Enterprise side, plant, process-safety and automation groups on the Industrial side.</p></div><button class="btn" type="button" data-event-new>+ Add event</button></div>'+
 '<p class="tiny muted">A scan adds new events here on the 1st and 15th of each month and posts each one to Notifications. Mark the ones you will attend as Going.</p>'+
 '<div class="action-area" style="margin:14px 0">'+filters.map(([id,n],i)=>'<button class="btn alt small" type="button" data-event-filter="'+id+'" aria-pressed="'+(i===0)+'">'+n+'</button>').join('')+'</div>'+
 '<section class="card">'+(list.length?list.map(e=>eventRow(e,h,false)).join(''):'<div class="empty">No upcoming events yet.</div>')+'</section>'+
 (past.length?'<details class="card" style="margin-top:20px"><summary>Past events ('+past.length+')</summary>'+past.map(e=>eventRow(e,h,false)).join('')+'</details>':'')+
 '<dialog class="event-dialog" id="event-dialog"><form method="dialog" id="event-form" class="dialog-card"><h3>Add an event</h3>'+
 '<label class="form-field">Title<input name="title" required maxlength="200"></label>'+
 '<div class="two"><label class="form-field">Starts<input name="starts_at" type="datetime-local" required></label><label class="form-field">Side<select name="audience"><option value="enterprise">Enterprise</option><option value="industrial">Industrial</option><option value="both">Both</option></select></label></div>'+
 '<div class="two"><label class="form-field">Organizer<input name="organizer" maxlength="120"></label><label class="form-field">City<input name="city" maxlength="80"></label></div>'+
 '<label class="form-field">Venue<input name="venue" maxlength="160"></label><label class="form-field">Link<input name="url" type="url"></label>'+
 '<div class="two"><label class="form-field">Cost<input name="cost" maxlength="60"></label><label class="form-field">Why go<input name="fit_reason" maxlength="200"></label></div>'+
 '<div class="dialog-buttons"><button class="btn alt" type="button" data-event-cancel>Cancel</button><button class="btn" type="submit">Save event</button></div></form></dialog>';
}

function ics(e){
 const f=d=>new Date(d).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
 const esc=s=>String(s||'').replace(/[\\;,]/g,m=>'\\'+m).replace(/\n/g,'\\n');
 const end=e.ends_at||new Date(new Date(e.starts_at).getTime()+36e5).toISOString();
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//AI Gents//The Office//EN','BEGIN:VEVENT','UID:'+e.id+'@aigents.help','DTSTAMP:'+f(new Date()),'DTSTART:'+f(e.starts_at),'DTEND:'+f(end),'SUMMARY:'+esc(e.title),'LOCATION:'+esc([e.venue,e.city].filter(Boolean).join(', ')),'DESCRIPTION:'+esc([e.fit_reason,e.url].filter(Boolean).join('\n')),'END:VEVENT','END:VCALENDAR'].join('\r\n');
}

export function eventsWire({root,supabase,rows,reload,notify}){
 const events=rows.ag_events||[];
 root.querySelectorAll('[data-event-filter]').forEach(btn=>btn.onclick=()=>{
  const f=btn.dataset.eventFilter;
  root.querySelectorAll('[data-event-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
  root.querySelectorAll('[data-event-row]').forEach(r=>{r.hidden=f==='all'?false:f==='going'?r.dataset.status!=='going':!(r.dataset.side===f||r.dataset.side==='both');});
 });
 root.querySelectorAll('[data-event-status]').forEach(sel=>sel.onchange=async()=>{
  sel.disabled=true;const {error}=await supabase.from('ag_events').update({status:sel.value}).eq('id',sel.dataset.eventStatus);
  if(error){notify(error.message);sel.disabled=false;}else await reload();
 });
 root.querySelectorAll('[data-event-delete]').forEach(b=>b.onclick=async()=>{
  if(!confirm('Remove this event from The Office?'))return;
  b.disabled=true;const {error}=await supabase.from('ag_events').delete().eq('id',b.dataset.eventDelete);
  if(error){notify(error.message);b.disabled=false;}else await reload();
 });
 root.querySelectorAll('[data-event-ics]').forEach(b=>b.onclick=()=>{
  const e=events.find(x=>x.id===b.dataset.eventIcs);if(!e)return;
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([ics(e)],{type:'text/calendar'}));
  a.download=e.title.replace(/[^\w]+/g,'-').slice(0,60)+'.ics';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 });
 const dialog=root.querySelector('#event-dialog'),form=root.querySelector('#event-form');
 root.querySelector('[data-event-new]')?.addEventListener('click',()=>dialog?.showModal());
 root.querySelector('[data-event-cancel]')?.addEventListener('click',()=>dialog?.close());
 if(form)form.onsubmit=async ev=>{
  ev.preventDefault();const v=Object.fromEntries(new FormData(form));const btn=form.querySelector('[type=submit]');btn.disabled=true;
  const record={title:v.title,starts_at:new Date(v.starts_at).toISOString(),audience:v.audience,organizer:v.organizer||null,city:v.city||null,venue:v.venue||null,url:v.url||null,cost:v.cost||null,fit_reason:v.fit_reason||null,status:'going',source:'manual'};
  const {error}=await supabase.from('ag_events').insert(record);
  if(error){notify(error.message);btn.disabled=false;}else{dialog.close();await reload();}
 };
}
