// Staff-only email subscribers CRM (lead magnets such as the free Online Business Mastery course).
// Rows live in public.subscribers, written by the "subscribe" edge function. A trigger posts a
// Notifications entry for every new subscriber and every course completion. Progress is saved by the
// "course-progress" edge function (progress_pct, modules_completed, completed_at, certificate_id).
// Marketing email itself runs in Loops (events course_signup, module_completed, course_completed).
const STATUSES=['active','customer','unsubscribed','bounced'];
const label=s=>s.charAt(0).toUpperCase()+s.slice(1);
const day=d=>d?new Date(d).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'';
const subs=rows=>rows.subscribers||[];
const progress=(s,h)=>s.completed_at?'<span class="pill" style="background:#c8a96e;color:#0c0c0c">Completed '+h(day(s.completed_at))+'</span>'+(s.certificate_id?' <a class="tiny" href="/mastery/certificate?id='+h(s.certificate_id)+'" target="_blank" rel="noopener">Certificate</a>':'')
 :s.course_started_at?'<span class="pill">'+h(s.progress_pct||0)+'% · '+h((s.modules_completed||[]).length)+'/7 modules</span>':'<span class="pill" style="opacity:.6">Not started</span>';

export function subscribersOverviewCard({rows,escape}){
 const all=subs(rows),week=all.filter(s=>new Date(s.created_at)>new Date(Date.now()-7*864e5));
 return '<section class="card" style="margin-top:20px"><div class="section-head"><div><h2>Course sign-ups</h2><p>'+all.filter(s=>s.status==='active').length+' active subscribers · '+week.length+' new this week.</p></div><button class="btn alt small" type="button" data-view="subscribers">All subscribers →</button></div>'+
  (week.length?week.slice(0,4).map(s=>'<div class="item"><div><strong>'+escape(s.first_name||s.email)+'</strong><small>'+escape([s.company,s.trade,s.utm_source].filter(Boolean).join(' · ')||s.email)+'</small></div><span class="pill">'+escape(day(s.created_at))+'</span></div>').join(''):'<div class="empty">No new sign-ups this week. Share aigents.help/mastery.</div>')+'</section>';
}

export function subscribersPage({rows,escape}){
 const h=escape,all=subs(rows);
 const by=k=>all.filter(s=>s.status===k).length,optIn=all.filter(s=>s.consent_marketing&&s.status==='active').length;
 const week=all.filter(s=>new Date(s.created_at)>new Date(Date.now()-7*864e5)).length;
 const started=all.filter(s=>s.course_started_at).length,finished=all.filter(s=>s.completed_at).length;
 const sources={};all.forEach(s=>{const k=s.utm_source||(s.referrer?'referral':'direct');sources[k]=(sources[k]||0)+1;});
 const top=Object.entries(sources).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([k,v])=>h(k)+' '+v).join(' · ')||'—';
 return '<div class="section-head"><div><h2>Subscribers</h2><p>Everyone who signed up for the free Online Business Mastery course at aigents.help/mastery. This is the list the email campaign sends to.</p></div><button class="btn" type="button" data-sub-export>Export CSV</button></div>'+
 '<div class="grid" style="margin-bottom:18px">'+[['Total',all.length],['Can email (opted in)',optIn],['New this week',week],['Started course',started],['Completed',finished],['Customers',by('customer')]].map(([n,v])=>'<div class="card"><p class="eyebrow">'+n+'</p><div class="stat">'+v+'</div></div>').join('')+'</div>'+
 '<p class="tiny muted">Top sources: '+top+'. Opted-in people are sent to Loops with the events <code>course_signup</code>, <code>module_completed</code> and <code>course_completed</code>, so the email series can react to progress. Progress saves when someone opens the course from their welcome-email link. Mark someone Customer once they hire us.</p>'+
 '<div class="action-area" style="margin:14px 0"><input type="search" placeholder="Search name, email, business, trade" data-sub-search style="flex:1;min-width:220px;padding:9px 12px">'+
 ['all','active','in progress','completed','customer','unsubscribed'].map((f,i)=>'<button class="btn alt small" type="button" data-sub-filter="'+f+'" aria-pressed="'+(i===0)+'">'+label(f)+'</button>').join('')+'</div>'+
 '<section class="card">'+(all.length?all.map(s=>{
  const who=[s.first_name,s.last_name].filter(Boolean).join(' ');
  const meta=[s.company,s.trade,s.town].filter(Boolean).join(' · ');
  const src=[s.utm_source,s.utm_campaign].filter(Boolean).join(' / ')||(s.referrer?'Referral':'Direct');
  return '<div class="item" data-sub-row data-status="'+h(s.status)+'" data-course="'+(s.completed_at?'completed':s.course_started_at?'in progress':'')+'" data-q="'+h([who,s.email,s.company,s.trade,s.town].join(' ').toLowerCase())+'"><div>'+
   '<div class="eyebrow">'+h(day(s.created_at))+(s.signup_count>1?' · signed up '+h(s.signup_count)+'×':'')+(s.consent_marketing?' · opted in':' · <span style="color:#e0a0a0">no email consent</span>')+'</div>'+
   '<strong>'+h(who||s.email)+'</strong><small><a href="mailto:'+h(s.email)+'">'+h(s.email)+'</a>'+(meta?' · '+h(meta):'')+' · '+h(src)+'</small></div>'+
   '<div class="action-area">'+progress(s,h)+'<select class="small-status" data-sub-status="'+h(s.id)+'" aria-label="Subscriber status">'+STATUSES.map(x=>'<option value="'+x+'"'+(x===s.status?' selected':'')+'>'+label(x)+'</option>').join('')+'</select></div></div>';
 }).join(''):'<div class="empty">No subscribers yet. The sign-up lives at aigents.help/mastery and on the homepage.</div>')+'</section>';
}

function csv(rows){
 const cols=['created_at','email','first_name','last_name','company','trade','town','status','consent_marketing','consented_at','lead_magnet','utm_source','utm_medium','utm_campaign','referrer','signup_count','unsubscribed_at','progress_pct','modules_completed','course_started_at','last_active_at','completed_at','certificate_id','certificate_name'];
 const q=v=>{let s=v==null?'':Array.isArray(v)?v.join(';'):String(v);if(/^[=+\-@]/.test(s))s="'"+s;return /[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
 return [cols.join(',')].concat(rows.map(r=>cols.map(c=>q(r[c])).join(','))).join('\n');
}

export function subscribersWire({root,supabase,rows,reload,notify}){
 const all=subs(rows);let filter='all',term='';
 const apply=()=>root.querySelectorAll('[data-sub-row]').forEach(r=>{const f=filter==='all'||(['in progress','completed'].includes(filter)?r.dataset.course===filter:r.dataset.status===filter);r.hidden=!f||(term&&!r.dataset.q.includes(term));});
 root.querySelectorAll('[data-sub-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.subFilter;root.querySelectorAll('[data-sub-filter]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));apply();});
 const search=root.querySelector('[data-sub-search]');if(search)search.oninput=()=>{term=search.value.trim().toLowerCase();apply();};
 root.querySelectorAll('[data-sub-status]').forEach(sel=>sel.onchange=async()=>{
  sel.disabled=true;const v=sel.value;
  const {error}=await supabase.from('subscribers').update({status:v,unsubscribed_at:v==='unsubscribed'?new Date().toISOString():null}).eq('id',sel.dataset.subStatus);
  if(error){notify(error.message);sel.disabled=false;}else await reload();
 });
 root.querySelector('[data-sub-export]')?.addEventListener('click',()=>{
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv(all)],{type:'text/csv'}));
  a.download='ai-gents-subscribers-'+new Date().toISOString().slice(0,10)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 });
}
