import { avatarHtml, uploadAvatar, pickImage } from '/js/office-avatars.js';
// Owner-controlled, scoped team access. Service endpoint authorizes all mutations.
// Effective access of a team member to a project: a direct project grant or a grant on the project's client account.
// Mirrors private.ag_team_can_project; database RLS stays authoritative.
export function teamProjectAccess(rows,userId,projectId){
 const project=(rows.ag_projects||[]).find(p=>p.id===projectId);
 const levels=[...(rows.ag_team_assignments||[]).filter(a=>a.user_id===userId&&a.project_id===projectId),
  ...(project?(rows.ag_team_client_assignments||[]).filter(a=>a.user_id===userId&&a.client_id===project.client_id):[])].map(a=>a.access_level);
 return levels.includes('write')?'write':levels.length?'read':null;
}
// Team members who can see a project, directly or through its client account.
export function teamProjectMembers(rows,projectId){
 const ids=new Set((rows.ag_team_members||[]).filter(m=>m.active).map(m=>m.user_id));
 return [...new Set([...(rows.ag_team_assignments||[]).map(a=>a.user_id),...(rows.ag_team_client_assignments||[]).map(a=>a.user_id)])].filter(id=>ids.has(id)&&teamProjectAccess(rows,id,projectId));
}
export function teamPage({rows,escape,owner,me=null}){
 const h=escape,people=rows.ag_team_members||[],assignments=rows.ag_team_assignments||[],projects=rows.ag_projects||[],clients=rows.ag_clients||[],accounts=rows.ag_team_client_assignments||[];
 const clientName=id=>clients.find(c=>c.id===id)?.company||'Client account';
 if(!owner)return '<section class="card"><h2>Access restricted</h2><p>Only the Office owner can grant or revoke roles.</p></section>';
 const opts=(clients.length?'<optgroup label="Client accounts (all current and future projects)">'+clients.map(c=>'<option value="client:'+h(c.id)+'">'+h(c.company)+' · whole account</option>').join('')+'</optgroup>':'')+(projects.length?'<optgroup label="Single project">'+projects.map(p=>'<option value="project:'+h(p.id)+'">'+h(p.title)+'</option>').join('')+'</optgroup>':'');
 return '<div class="section-head"><div><h2>Team & Access</h2><p>Delegate client work without granting access to every business or project.</p></div></div>'+
 '<section class="card" style="margin-bottom:18px"><h3>Invite an employee or contractor</h3><p class="tiny muted">An email invitation is sent only when you submit this form. Assign a whole client account to cover every project for that client, including ones you create later, or limit access to one project.</p>'+
 '<form id="team-invite-form"><div class="two"><label class="form-field">Email<input type="email" name="email" autocomplete="off" maxlength="254" required placeholder="person@company.com"></label><label class="form-field">Role<select name="role"><option value="employee">Employee</option><option value="contractor">Contractor</option></select></label><label class="form-field">Assign to<select name="scope" required><option value="">Choose client account or project</option>'+opts+'</select></label><label class="form-field">Access<select name="access_level"><option value="read">Read only</option><option value="write">Read & respond</option></select></label></div><button class="btn" type="submit">Send invitation / assign access</button></form></section>'+
 '<section class="card" style="margin-bottom:18px"><div class="team-id">'+avatarHtml({name:me?.email||'You',image:(rows.ag_people_photos||[]).find(x=>x.user_id===me?.id)?.photo_url,size:56,h,photo:true})+'<div><h3 style="margin:0">Your photo</h3><p class="tiny muted" style="margin:0">Shown next to your name around The Office. <button type="button" class="link" data-team-photo="'+h(me?.id||'')+'">Upload photo</button></p></div></div></section>'+'<section class="card"><div class="section-head"><div><h3>Team members</h3><p class="tiny muted">Client account assignments cover every project for that client. Disabling a member immediately blocks all their access.</p></div></div>'+
 (people.length?people.map(m=>{
 const granted=assignments.filter(a=>a.user_id===m.user_id),owned=accounts.filter(a=>a.user_id===m.user_id);
 const level=(a,attr)=>'<select aria-label="Access level" '+attr+'><option value="read" '+(a.access_level==='read'?'selected':'')+'>Read only</option><option value="write" '+(a.access_level==='write'?'selected':'')+'>Read & respond</option><option value="remove">Remove assignment</option></select>';
 const photo=(rows.ag_people_photos||[]).find(x=>x.user_id===m.user_id)?.photo_url;return '<article class="team-member"><div class="section-head"><div class="team-id">'+avatarHtml({name:m.email,image:photo,size:48,h,photo:true})+'<div><strong>'+h(m.email)+'</strong><p class="tiny">'+h(m.role)+' · '+(m.active?'Active':'Disabled')+' · <button type="button" class="link" data-team-photo="'+h(m.user_id)+'">'+(photo?'Change photo':'Add photo')+'</button></p></div></div><button class="btn alt small" type="button" data-team-toggle="'+h(m.user_id)+'" data-active="'+String(!!m.active)+'">'+(m.active?'Disable access':'Restore access')+'</button></div>'+
 '<p class="eyebrow" style="margin-top:10px">Client accounts</p>'+
 (owned.length?owned.map(a=>{const n=projects.filter(p=>p.client_id===a.client_id).length;return '<div class="item"><div><strong>'+h(clientName(a.client_id))+'</strong><small>Whole account · '+n+' project'+(n===1?'':'s')+' today, new ones included</small></div>'+level(a,'data-team-client="'+h(a.client_id)+'" data-team-user="'+h(m.user_id)+'"')+'</div>';}).join(''):'<p class="tiny muted">No client accounts assigned.</p>')+
 '<form class="team-add-project" data-team-add-client="'+h(m.user_id)+'"><label class="form-field">Assign a client account<select name="client_id" required><option value="">Select client account</option>'+clients.filter(c=>!owned.some(a=>a.client_id===c.id)).map(c=>'<option value="'+h(c.id)+'">'+h(c.company)+'</option>').join('')+'</select></label><label class="form-field">Access<select name="access_level"><option value="read">Read only</option><option value="write">Read & respond</option></select></label><button class="btn alt small" type="submit">Assign account</button></form>'+
 '<p class="eyebrow" style="margin-top:10px">Single projects</p>'+
 (granted.length?granted.map(a=>'<div class="item"><div><strong>'+h(projects.find(p=>p.id===a.project_id)?.title||'Project')+'</strong><small>Existing assignment</small></div><select aria-label="Project permission" data-team-project="'+h(a.project_id)+'" data-team-user="'+h(m.user_id)+'"><option value="read" '+(a.access_level==='read'?'selected':'')+'>Read only</option><option value="write" '+(a.access_level==='write'?'selected':'')+'>Read & respond</option><option value="remove">Remove assignment</option></select></div>').join(''):'<p class="tiny muted">No single projects assigned.</p>')+
 '<form class="team-add-project" data-team-add="'+h(m.user_id)+'"><label class="form-field">Grant another project<select name="project_id" required><option value="">Select project</option>'+projects.filter(p=>!granted.some(a=>a.project_id===p.id)).map(p=>'<option value="'+h(p.id)+'">'+h(p.title)+'</option>').join('')+'</select></label><label class="form-field">Access<select name="access_level"><option value="read">Read only</option><option value="write">Read & respond</option></select></label><button class="btn alt small" type="submit">Grant access</button></form></article>';
 }).join(''):'<p class="muted">No employees or contractors assigned yet.</p>')+'</section>'+
 '<p class="tiny muted" style="margin-top:15px">Customers are managed separately under Clients. Owner and privileged internal administrator roles are not created by this tool. Read & respond permits project conversation and review feedback, not billing, account management, or production deployments.</p>';
}
export function teamWire({root,supabase,reload,notify,owner}){
 if(!owner)return;
 root.querySelectorAll('[data-team-photo]').forEach(b=>b.onclick=async()=>{const id=b.dataset.teamPhoto;if(!id)return;const file=await pickImage();if(!file)return;b.disabled=true;try{const url=await uploadAvatar(supabase,'team',id,file);const {error}=await supabase.from('ag_people_photos').upsert({user_id:id,photo_url:url,updated_at:new Date().toISOString()},{onConflict:'user_id'});if(error)throw error;notify('Photo saved.');await reload();}catch(e){notify('Upload failed: '+(e.message||e));}b.disabled=false;});
 const endpoint=async data=>{
  const {data:result,error}=await supabase.functions.invoke('ag-manage-access',{body:data});
  if(error||result?.error)throw new Error(result?.error||'Account-management request failed');
  return result;
 };
 const form=root.querySelector('#team-invite-form');
 if(form)form.onsubmit=async e=>{
  e.preventDefault();const btn=form.querySelector('[type=submit]'),v=Object.fromEntries(new FormData(form));
  const [kind,id]=String(v.scope||'').split(':');if(!id||!['client','project'].includes(kind))return;
  const target=kind==='client'?'the whole client account (every current and future project)':'this single project';
  if(!confirm('Invite or assign '+v.email+' to '+target+' with '+(v.access_level==='write'?'Read & respond':'Read only')+' access?'))return;
  btn.disabled=true;
  try{const r=await endpoint({action:'invite_team',email:v.email,role:v.role,access_level:v.access_level,[kind==='client'?'client_id':'project_id']:id});notify(r.message||'Team access saved.');await reload();}
  catch(error){notify(error.message);btn.disabled=false;}
 };
 root.querySelectorAll('[data-team-toggle]').forEach(b=>b.onclick=async()=>{
  const active=b.dataset.active!=='true';
  if(!confirm(active?'Restore project access for this team member?':'Disable all project access for this team member?'))return;
  b.disabled=true;try{await endpoint({action:'set_team_active',user_id:b.dataset.teamToggle,active});notify(active?'Team access restored.':'Team access disabled.');await reload();}
  catch(error){notify(error.message);b.disabled=false;}
 });
 root.querySelectorAll('[data-team-project]').forEach(s=>s.onchange=async()=>{
  const newLevel=s.value;
  if(newLevel==='remove'&&!confirm('Remove this project assignment?')){await reload();return;}
  s.disabled=true;try{await endpoint({action:'set_team_access',user_id:s.dataset.teamUser,project_id:s.dataset.teamProject,access_level:newLevel});notify('Project permissions updated.');await reload();}
  catch(error){notify(error.message);s.disabled=false;}
 });
 root.querySelectorAll('[data-team-client]').forEach(s=>s.onchange=async()=>{
  const newLevel=s.value;
  if(newLevel==='remove'&&!confirm('Remove this client account assignment? Their access to that client\'s projects ends unless a single project is assigned separately.')){await reload();return;}
  s.disabled=true;try{await endpoint({action:'set_team_client_access',user_id:s.dataset.teamUser,client_id:s.dataset.teamClient,access_level:newLevel});notify('Client account assignment updated.');await reload();}
  catch(error){notify(error.message);s.disabled=false;}
 });
 root.querySelectorAll('form[data-team-add-client]').forEach(f=>f.onsubmit=async e=>{
  e.preventDefault();const v=Object.fromEntries(new FormData(f)),btn=f.querySelector('[type=submit]');if(!v.client_id)return;
  btn.disabled=true;try{await endpoint({action:'set_team_client_access',user_id:f.dataset.teamAddClient,client_id:v.client_id,access_level:v.access_level});notify('Client account assigned.');await reload();}
  catch(error){notify(error.message);btn.disabled=false;}
 });
 root.querySelectorAll('form[data-team-add]').forEach(f=>f.onsubmit=async e=>{
  e.preventDefault();const v=Object.fromEntries(new FormData(f)),btn=f.querySelector('[type=submit]');if(!v.project_id)return;
  btn.disabled=true;try{await endpoint({action:'set_team_access',user_id:f.dataset.teamAdd,project_id:v.project_id,access_level:v.access_level});notify('Additional project assigned.');await reload();}
  catch(error){notify(error.message);btn.disabled=false;}
 });
}
