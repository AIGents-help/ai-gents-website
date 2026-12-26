// Staff-only list of AI Check scans (aigents.help/ai-check, doesaipromoteme.com).
// Rows live in public.ai_visibility_scans (staff-only RLS). Prospects cannot resend their own report:
// they have to contact us, which is a chance to resell them. From here staff can copy the report link
// or email it again (edge function ai-check-resend, which checks ag_staff with the
// signed-in user's token). See OFFICE-AI-CHECK.md.
import {crmSetOpen} from '/js/office-crm.js';
const REPORT='https://aigents.help/ai-check?r=';
const day=d=>d?new Date(d).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'';
const scans=rows=>rows.ai_visibility_scans||[];
const gradePill=(s,h)=>s.grade?'<span class="pill" style="background:'+({A:'#5fcf86',B:'#9bd18a',C:'#c8a96e',D:'#e0a070',F:'#e07a6a'}[s.grade]||'#888')+';color:#0c0c0c">'+h(s.grade)+' · '+h(s.score)+'/100</span>':'<span class="pill" style="opacity:.6">'+h(s.status||'')+'</span>';

export function aiChecksOverviewCard({rows,escape}){
 const all=scans(rows),week=all.filter(s=>new Date(s.created_at)>new Date(Date.now()-7*864e5));
 return '<section class="card" style="margin-top:20px"><div class="section-head"><div><h2>AI Checks</h2><p>'+week.length+' scans this week · '+all.filter(s=>s.email).length+' with an email.</p></div><button class="btn alt small" type="button" data-view="aichecks">All scans →</button></div>'+
  (week.length?week.slice(0,4).map(s=>'<div class="item"><div><strong>'+escape(s.business_name)+'</strong><small>'+escape([s.city,s.email].filter(Boolean).join(' · '))+'</small></div>'+gradePill(s,escape)+'</div>').join(''):'<div class="empty">No scans this week. Share doesaipromoteme.com.</div>')+'</section>';
}

export function aiChecksPage({rows,escape}){
 const h=escape,all=scans(rows);
 return '<div class="section-head"><div><h2>AI Checks</h2><p>Every free AI scan from doesaipromoteme.com and aigents.help/ai-check. Each business is added to the CRM by itself, with its report under Documents. Prospects can’t resend their own report, so when one asks, copy the link or email it again from here.</p></div></div>'+
 '<div class="action-area" style="margin:0 0 14px"><input type="search" placeholder="Search business, town, email" data-aic-search style="flex:1;min-width:220px;padding:9px 12px"></div>'+
 '<section class="card">'+(all.length?all.map(s=>{
  const who=[s.first_name,s.email].filter(Boolean).join(' · ');
  return '<div class="item" data-aic-row data-q="'+h([s.business_name,s.city,s.category,s.email,s.first_name].join(' ').toLowerCase())+'"><div>'+
   '<div class="eyebrow">'+h(day(s.created_at))+(s.resend_count?' · resent '+h(s.resend_count)+'× (last '+h(day(s.last_resent_at))+')':'')+'</div>'+
   '<strong>'+h(s.business_name)+'</strong><small>'+h([s.category,[s.city,s.state].filter(Boolean).join(', ')].filter(Boolean).join(' · '))+(who?' · '+h(who):' · no email')+(s.phone?' · '+h(s.phone):'')+'</small></div>'+
   '<div class="action-area">'+gradePill(s,h)+'<button class="btn alt small" type="button" data-view="crm" data-aic-profile="'+h(s.id)+'">CRM profile</button>'+(s.status==='done'?
    '<a class="btn alt small" href="'+REPORT+h(s.id)+'" target="_blank" rel="noopener">Open</a>'+
    '<button class="btn alt small" type="button" data-aic-copy="'+h(s.id)+'">Copy link</button>'+
    '<button class="btn small" type="button" data-aic-resend="'+h(s.id)+'" data-email="'+h(s.email||'')+'">Resend email</button>':'')+
   '</div></div>';
 }).join(''):'<div class="empty">No scans yet.</div>')+'</section>';
}

export function aiChecksWire({root,supabase,reload,notify}){
 const search=root.querySelector('[data-aic-search]');
 if(search)search.oninput=()=>{const t=search.value.trim().toLowerCase();root.querySelectorAll('[data-aic-row]').forEach(r=>{r.hidden=Boolean(t)&&!r.dataset.q.includes(t);});};
 // Runs before the menu's own data-view click, so the CRM opens on this business.
 root.querySelectorAll('[data-aic-profile]').forEach(b=>b.addEventListener('click',()=>crmSetOpen('ai_visibility_scans:'+b.dataset.aicProfile),true));
 root.querySelectorAll('[data-aic-copy]').forEach(b=>b.onclick=async()=>{
  try{await navigator.clipboard.writeText(REPORT+b.dataset.aicCopy);notify('Report link copied.');}catch(e){window.prompt('Copy this link',REPORT+b.dataset.aicCopy);}
 });
 root.querySelectorAll('[data-aic-resend]').forEach(b=>b.onclick=async()=>{
  const email=window.prompt('Send the report to this email:',b.dataset.email||'');
  if(email===null)return;
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())){notify('Please enter a valid email address.');return;}
  b.disabled=true;
  const {data:out,error}=await supabase.functions.invoke('ai-check-resend',{body:{id:b.dataset.aicResend,email:email.trim()}});
  if(error||!out?.ok){let msg=out?.error;try{msg=msg||(await error?.context?.json())?.error;}catch(e){}notify(msg||'Could not resend.');b.disabled=false;return;}
  notify('Report emailed to '+out.email+'.');await reload();
 });
}
