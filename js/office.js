import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.80.0';
import { studioPage, studioWire } from '/js/design-studio.js';
import { clientAccessPage, clientAccessWire } from '/js/office-client-access.js';
import { checklistWire } from '/js/office-client-checklist.js';
import {crmPage,crmWire,crmSetOpen,crmOpenKey} from '/js/office-crm.js';
import {keepPlace,keepPlaceWatch} from '/js/office-keep-place.js';
import {accessLevelsPanel,accessLevelsWire} from '/js/office-access-levels.js';
import {metricsPage,metricsOverviewCard,overviewCounts} from '/js/office-metrics.js';
import {servicesPage,servicesWire} from '/js/office-services.js';
import {promotionsPage,promotionsWire} from '/js/office-promotions.js';
import {leadSitesPage,offTheRackPage,rentalsWire} from '/js/office-rentals.js';
import { proposalPage,proposalWire,deliverablesPage,deliverablesWire } from '/js/office-delivery.js';
import {notificationPage,notificationWire,billingPage,billingWire} from '/js/office-finance-notifications.js';
import {progressPage,progressWire} from '/js/office-progress.js';
import {teamPage,teamWire,teamProjectAccess} from '/js/office-team.js';
import {clientFollowupPage,clientFollowupWire} from '/js/office-client-followup.js';
import {componentsPage,componentsWire,hasUnsavedOfficeQuote} from '/js/office-components.js';
import {scopePackagePage,scopePackageWire,hasUnsavedOfficeProposalDraft,cancelPendingOfficeProposalSave} from '/js/office-scope-package.js';
import {deliveryEvidencePanel,deliveryEvidenceWire} from '/js/office-delivery-evidence.js';
import {projectReadinessPage,projectReadinessWire} from '/js/office-project-readiness.js';
import {eventsPage,eventsWire,eventsOverviewCard} from '/js/office-events.js';
import {prospectsPage,prospectsWire,prospectsOverviewCard} from '/js/office-prospects.js';
import {marketingPage,marketingWire,marketingOverviewCard} from '/js/office-marketing.js';
import {moneyPage,moneyWire} from '/js/office-money.js';
import {merchPage,merchWire} from '/js/office-merch.js';
import {subscribersPage,subscribersWire,subscribersOverviewCard} from '/js/office-subscribers.js';
import {aiScanOverviewCard,aiScanOverviewWire} from '/js/office-ai-scan.js';
const supabase=createClient('https://apcvfezfmegqqjuonrgl.supabase.co','sb_publishable_zV6w0DBZzfe4oX2OCSYZmg_dp1OvBn0',{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const root=document.getElementById('office-app');
window.addEventListener('beforeunload',event=>{if(hasUnsavedOfficeQuote()||hasUnsavedOfficeProposalDraft()){event.preventDefault();event.returnValue='';}});
let pendingInviteClientId=null;
let pendingHandoffProjectId=null;
// Links saved while Customer Exploration was its own page open the same place in the CRM.
{const u=new URL(location.href);if(u.searchParams.get('view')==='explore'){u.searchParams.set('view','crm');history.replaceState(null,'',u);}}
let session=null,staff=false,officeRole=null,teamRole=null,view=['profile','crm','services','promotions'].includes(new URLSearchParams(location.search).get('view'))?new URLSearchParams(location.search).get('view'):'overview',activeProject=null,data={},loading=false,flash='',failure='',recoveryMode=false;
const keys=['ag_clients','ag_projects','ag_milestones','ag_messages','ag_tasks','ag_documents','ag_invoices','ag_review_items','ag_review_versions','ag_review_comments','ag_review_decisions','ag_client_approvers','ag_client_users','ag_client_invitations','ag_project_activity','ag_proposals','ag_proposal_decisions','ag_notifications','ag_stripe_invoice_preparations','ag_project_integrations','ag_project_progress_reports','ag_team_members','ag_team_assignments','ag_team_client_assignments','ag_client_member_access','ag_project_components','ag_component_pricing','ag_project_build_briefs','ag_scope_packages','ag_scope_delivery_tasks','ag_task_verifications','ag_scope_invoice_allocations','ag_project_proposal_drafts','ag_events','ag_prospects','ag_marketing_posts','subscribers','ai_visibility_scans','ag_client_checklist_items','inquiries','ag_crm_profile_settings','ag_crm_links','ag_people_photos','ag_crm_investigations','ag_crm_documents','ag_crm_value_items','ag_billable_items','ag_brand_summary','ag_crm_features','ag_crm_billing','ag_service_steps','ag_cost_settings','ag_lead_sites','ag_template_orders','ag_crm_accounts','ag_site_stats','ag_promotions','ag_payments','ag_expenses','ag_merch_moves','ag_billing_links'];
const titles={overview:'Overview',crm:'CRM',metrics:'Business metrics',services:'Service Menu',promotions:'Promotions',properties:'Digital Properties',offtherack:'Off the Rack',money:'Billing / Accounting',merch:'Merchandise',clients:'Clients',team:'Team Access',projects:'Projects',progress:'Progress Updates',studio:'Design Studio',proposals:'Proposals',tasks:'Tasks',messages:'Messages',documents:'Documents',invoices:'Billing',events:'Events',prospects:'Prospects',marketing:'Marketing',subscribers:'Subscribers',notifications:'Notifications',profile:'My Account'};
const pretty=s=>String(s||'—').replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=s=>s?new Date(s).toLocaleDateString():'Not set';
const num=v=>Number.isFinite(Number(v))?Number(v):0;
const cash=(n,c='usd')=>new Intl.NumberFormat('en-US',{style:'currency',currency:c||'usd'}).format(num(n)/100);
const list=key=>data[key]||[];
const clientName=id=>list('ag_clients').find(c=>c.id===id)?.company||'Client';
const projectName=id=>list('ag_projects').find(p=>p.id===id)?.title||'General';
const header=(title,description='',action='')=>'<div class="section-head"><div><h2>'+safe(title)+'</h2><p>'+safe(description)+'</p></div>'+action+'</div>';
const empty=label=>'<div class="empty">'+safe(label)+'</div>';
const button=(label,act,cls='')=>'<button type="button" class="btn '+cls+'" data-action="'+safe(act)+'">'+safe(label)+'</button>';
const unreadAlerts=()=>list('ag_notifications').filter(n=>!n.read_at).length;
const menuButton=id=>'<button data-view="'+id+'" class="'+(id===view?'active':'')+'">'+safe(titles[id])+(id==='notifications'&&unreadAlerts()?' ('+unreadAlerts()+')':'')+'</button>';
// The staff menu, in Tony's order (Dec 26, 2026), with a line between groups. A page not listed here has no
// menu entry but still opens from where it is used: people and work pages from CRM profiles, Notifications and
// Messages from the Overview, My Account from the bottom of the menu. Clients' own portal menu is separate.
const STAFF_MENU=[['overview','crm','services','promotions'],['metrics','money','team'],['merch','offtherack','properties'],['marketing','events']];
const staffMenu=()=>STAFF_MENU.map(group=>group.filter(id=>id!=='team'||isAdmin()).map(menuButton).join('')).join('<hr class="nav-line">');
const template=(content)=>'<div class="layout'+(sideCollapsed?' side-collapsed':'')+(mobileMenuOpen?' side-open':'')+'"><aside class="sidebar"><div class="side-head"><div class="wordmark"><img src="/images/logo-white.png" alt="">AI GENTS <span style="color:#eee;font-family:Playfair Display,serif;font-weight:400;letter-spacing:0;font-size:19px">The Office</span></div><button type="button" class="side-toggle" data-side-toggle aria-label="Show or hide the menu" aria-expanded="'+(isMobile()?mobileMenuOpen:!sideCollapsed)+'">☰<span class="side-toggle-label">Menu</span></button></div><div class="office-section-label">WORKSPACES <span class="office-nav-hint">Swipe for more →</span></div><div class="nav" role="navigation" aria-label="Office sections">'+(staff?staffMenu():Object.entries(titles).filter(([id])=>['events','prospects','marketing','subscribers','crm','metrics','services','promotions','properties','offtherack','money','merch'].includes(id)?false:teamRole?['overview','projects','tasks','messages','notifications','profile'].includes(id):!['clients','team','tasks','progress'].includes(id)).map(([id])=>menuButton(id)).join(''))+'</div><div class="side-bottom"><span class="tiny muted">'+safe(session.user.email)+'</span>'+(staff?'<button type="button" class="btn alt small" data-view="profile">My Account</button>':'')+button('Sign out','logout','alt small')+'</div></aside><main class="main"><div class="topline"><div><div class="eyebrow">'+(staff?'Operations / Management':teamRole?'Team Access / Assigned Projects':'Client Access / Project Delivery')+'</div><h1>'+(staff?'Unified Business Command Center':teamRole?'Your Assigned Workspace':'Your Private Client Portal')+'</h1></div><span class="role">'+(staff?safe(officeRole||'Staff')+' access':teamRole?safe(teamRole)+' access':'Client access')+'</span>'+button('Sign out','logout','alt small top-signout')+'</div>'+(failure?'<div class="error">'+safe(failure)+'</div>':'')+(flash?'<div class="notice">'+safe(flash)+'</div>':'')+content+'</main></div>';
const redirect=()=>location.href='/office';
// Full admins (owner or admin role) manage Team Access.
const isAdmin=()=>['owner','admin'].includes(officeRole);
// The two rental lines (js/office-rentals.js). Links can open them straight away with ?view=.
const RENTALS=['properties','offtherack'];
{const v=new URLSearchParams(location.search).get('view');if(RENTALS.includes(v))view=v;}
let projectReturn=null;
// Menu: collapsible sidebar on desktop (remembered), hamburger menu on phones.
let sideCollapsed=localStorage.getItem('office-side-collapsed')==='1',mobileMenuOpen=false;
// "Admin menu" on the public site links here with ?menu=open, so a phone lands with the menu showing.
{const q=new URLSearchParams(location.search);if(q.get('menu')==='open'){mobileMenuOpen=true;q.delete('menu');history.replaceState(null,'',location.pathname+(q.toString()?'?'+q:'')+location.hash);}}
const isMobile=()=>matchMedia('(max-width:850px)').matches;
root.addEventListener('crm:render',()=>render());
keepPlaceWatch(root);
{const p=new URLSearchParams(location.search);if(p.get('view')==='crm'&&p.get('p'))crmSetOpen(p.get('p'));}

function recoveryView(){
 root.innerHTML = '<div class="login-wrap"><div class="login-card"><div class="wordmark">AI GENTS · THE OFFICE</div><h1>Set your password</h1><p>Enter a new password to complete account recovery.</p><div id="recovery-error"></div><form id="recovery-form"><label class="form-field">New password<input type="password" name="password" autocomplete="new-password" minlength="12" required></label><label class="form-field">Confirm password<input type="password" name="confirm" autocomplete="new-password" minlength="12" required></label><button type="submit" class="btn">Save password and enter</button></form></div></div>';
 root.querySelector('#recovery-form').onsubmit=async event=>{
  event.preventDefault();
  const form=event.target,values=new FormData(form),pass=String(values.get('password')||''),confirmPass=String(values.get('confirm')||'');
  const box=root.querySelector('#recovery-error');
  if(pass.length<12||pass!==confirmPass){box.textContent='Passwords must match and contain at least 12 characters.';box.className='error';return;}
  const button=form.querySelector('[type=submit]');button.disabled=true;
  const {error}=await supabase.auth.updateUser({password:pass});
  if(error){box.textContent=error.message;box.className='error';button.disabled=false;return;}
  recoveryMode=false;history.replaceState(null,'',location.pathname);await initialize();
 };
}
function showRedirectError(){
 const params=new URLSearchParams(location.hash.replace(/^#/,''));
 const q=new URLSearchParams(location.search);
 const message=params.get('error_description')||q.get('error_description');
 if(message){const box=root.querySelector('#login-error');if(box){box.textContent=message;box.className='error';}}
}

// Messages float at the bottom of the screen, so they show wherever you are and never push the page down.
function notifyOffice(message){flash='';document.querySelector('.office-toast')?.remove();const n=document.createElement('div');n.className='notice office-toast';n.setAttribute('role','status');n.textContent=message;document.body.appendChild(n);setTimeout(()=>n.remove(),7000);}
function loginView(){root.innerHTML='<div class="login-wrap"><div class="login-card"><div class="wordmark"><img src="/images/logo-white.png" alt=""> AI GENTS · THE OFFICE</div><h1>Business, in command.</h1><p>Secure access for AI Gents and invited client organizations.</p><div id="login-error"></div><form id="login-form"><label class="form-field">Email<input name="email" type="email" autocomplete="email" required></label><label class="form-field">Password<input name="password" type="password" autocomplete="current-password" required></label><button type="submit" class="btn">Enter The Office</button></form><p class="logo-note">Invitation-only access · Protected by Supabase Auth</p><p class="logo-note">Taking the free course? <a href="/mastery/account" style="color:#c8a96e">Sign in or create your course account here</a>.</p><button type="button" class="btn alt" id="recover">Reset password</button></div></div>';
 showRedirectError();
 document.getElementById('login-form').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('[type=submit]'),fields=new FormData(e.target);b.disabled=true;b.textContent='Signing in…';const {error}=await supabase.auth.signInWithPassword({email:String(fields.get('email')),password:String(fields.get('password'))});if(error){document.getElementById('login-error').innerHTML='<div class="error">'+safe(error.message)+'</div>';b.disabled=false;b.textContent='Enter The Office';}else await initialize();};
 document.getElementById('recover').onclick=async()=>{const email=root.querySelector('input[name=email]').value.trim();if(!email){document.getElementById('login-error').innerHTML='<div class="notice">Enter your email address first.</div>';return;}const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:location.origin+'/office'});document.getElementById('login-error').innerHTML=error?'<div class="error">'+safe(error.message)+'</div>':'<div class="notice">If this email has an account, a recovery email will be sent.</div>';};
}
async function initialize(){const r=await supabase.auth.getSession();session=r.data.session;if(recoveryMode&&session){recoveryView();return;}if(!session){loginView();return;}const auth=await supabase.from('ag_staff').select('role').eq('user_id',session.user.id).maybeSingle();if(auth.error){failure=auth.error.message;staff=false;officeRole=null;}else{staff=!!auth.data;officeRole=auth.data?.role||null;}teamRole=null;if(!staff){const team=await supabase.from('ag_team_members').select('role,active').eq('user_id',session.user.id).maybeSingle();if(team.data?.active)teamRole=team.data.role;}if(!staff&&!teamRole&&session.user.app_metadata?.account_type==='student'){const member=await supabase.from('ag_client_users').select('client_id').eq('user_id',session.user.id).limit(1);if(!member.data?.length){studentView();return;}}await reload();}
// Free-course students (account_type 'student') have no Office access; send them to their course instead of an empty client portal.
function studentView(){root.innerHTML='<div class="login-wrap"><div class="login-card"><div class="wordmark"><img src="/images/logo-white.png" alt=""> AI GENTS · THE OFFICE</div><h1>Your course is waiting.</h1><p>The Office is the workspace for AI Gents clients and team. Your free account is for the Online Business Mastery course.</p><p class="tiny muted">Signed in as '+safe(session.user.email||'')+'</p><a class="btn" href="/mastery/course" style="display:inline-block;text-decoration:none;margin-bottom:12px">Open my course</a><button type="button" class="btn alt" id="student-out">Sign out</button></div></div>';document.getElementById('student-out').onclick=async()=>{await supabase.auth.signOut();};}
async function reload(){if(!session)return;loading=true;failure='';const tables=keys.filter(k=>staff|| (teamRole?['ag_clients','ag_projects','ag_milestones','ag_tasks','ag_messages','ag_documents','ag_notifications','ag_team_members','ag_team_assignments','ag_team_client_assignments','ag_project_components','ag_scope_delivery_tasks','ag_task_verifications'].includes(k):!['ag_tasks','ag_client_invitations','ag_stripe_invoice_preparations','ag_project_integrations','ag_project_progress_reports','ag_team_members','ag_team_assignments','ag_team_client_assignments','ag_project_components','ag_component_pricing','ag_project_build_briefs','ag_scope_packages','ag_scope_delivery_tasks','ag_task_verifications','ag_project_proposal_drafts','ag_events','ag_prospects','ag_marketing_posts','subscribers','ai_visibility_scans','ag_client_checklist_items','inquiries','ag_crm_profile_settings','ag_crm_links','ag_people_photos','ag_crm_investigations','ag_crm_documents','ag_crm_value_items','ag_billable_items','ag_brand_summary','ag_crm_features','ag_crm_billing','ag_service_steps','ag_cost_settings','ag_lead_sites','ag_template_orders','ag_crm_accounts','ag_site_stats','ag_promotions','ag_payments','ag_expenses','ag_merch_moves','ag_billing_links'].includes(k)));const result=await Promise.all(tables.map(key=>supabase.from(key).select(key==='ag_crm_documents'?'id,profile_key,file_name,content_type,size_bytes,notes,uploaded_by,created_at':key==='ai_visibility_scans'?'id,created_at,updated_at,business_name,city,state,category,website,status,grade,score,email,first_name,phone,unlocked_at,consent_marketing,resend_count,last_resent_at,contacted_at,paid_at,paid_amount_cents':'*').order(key==='ag_client_approvers'?'assigned_at':key==='ag_task_verifications'?'submitted_at':key==='ag_stripe_invoice_preparations'?'attempt_started_at':['ag_component_pricing','ag_project_build_briefs','ag_project_proposal_drafts','ag_crm_profile_settings','ag_crm_billing'].includes(key)?'updated_at':'created_at',{ascending:false}).limit(500)));data={__missing:[]};result.forEach((r,i)=>{data[tables[i]]=r.data||[];if(r.error&&['ag_lead_sites','ag_template_orders','ag_crm_accounts','ag_site_stats','ag_promotions','ag_payments','ag_expenses','ag_merch_moves','ag_billing_links'].includes(tables[i]))data.__missing.push(tables[i]);else if(r.error)failure=r.error.message;});loading=false;render();}
function render(){if(!session)return loginView();if((view==='crm'||view==='metrics'||view==='services'||view==='promotions'||view==='money'||view==='merch'||RENTALS.includes(view))&&!staff)view='overview';const count=(a)=>list(a).length;let content='';
 if(view==='overview'){const active=count('ag_projects')-list('ag_projects').filter(p=>['completed','on_hold'].includes(p.status)).length;
 // Staff see real clients only (the CRM's own rule, so our brands and test records are never counted). Clients and contractors keep their project view.
 const now=staff?overviewCounts({rows:data,staffEmail:session.user.email}):null;
 const stats=staff?[['Clients',now.clients],['Open tasks',now.openTasks]]:[['Organizations',count('ag_clients')],['Projects',count('ag_projects')],['Active projects',active],['Milestones',count('ag_milestones')]];
 content=header(staff?'Business at a glance':'Your engagements','One connected view of delivery and communication.',staff?'<div class="action-area"><button type="button" class="btn alt small" data-view="notifications">Notifications'+(unreadAlerts()?' ('+unreadAlerts()+' new)':'')+'</button><button type="button" class="btn alt small" data-view="messages">Messages</button></div>':'')+'<div class="grid" style="margin-bottom:22px">'+stats.map(([n,v])=>'<div class="card"><p class="eyebrow">'+safe(n)+'</p><div class="stat">'+v+'</div></div>').join('')+'</div>'+(staff?metricsOverviewCard({rows:data,escape:safe,staffEmail:session.user.email})+marketingOverviewCard({rows:data,escape:safe})+subscribersOverviewCard({rows:data,escape:safe})+aiScanOverviewCard({rows:data,escape:safe})+eventsOverviewCard({rows:data,escape:safe})+prospectsOverviewCard({rows:data,escape:safe}):'<section class="card">'+header('Current projects','')+projectRows()+'</section><section class="card" style="margin-top:20px">'+header('Recent activity','Messages, client decisions and delivery updates.')+activityRows()+'</section>')+(!staff&&teamRole?clientFollowupPage({rows:data,escape:safe,staff,userId:session.user.id,teamRole,projectName}):'');}
 if(view==='properties'&&staff)content=leadSitesPage({rows:data,escape:safe,staffEmail:session.user.email});
 if(view==='offtherack'&&staff)content=offTheRackPage({rows:data,escape:safe,staffEmail:session.user.email});
 if(view==='metrics'&&staff)content=metricsPage({rows:data,escape:safe,staffEmail:session.user.email});  if(view==='services'&&staff)content=servicesPage({rows:data,escape:safe});
 if(view==='money'&&staff)content=moneyPage({rows:data,escape:safe,staffEmail:session.user.email});
 if(view==='merch'&&staff)content=merchPage({rows:data,escape:safe,staffEmail:session.user.email});
 if(view==='promotions'&&staff)content=promotionsPage({rows:data,escape:safe});
 if(view==='crm'&&staff)content=crmPage({rows:data,escape:safe,staffEmail:session.user.email,pretty,owner:isAdmin(),userId:session.user.id});
 if(view==='clients'&&staff)content=clientAccessPage({rows:data,escape:safe,pretty,owner:isAdmin(),userId:session.user.id});
 if(view==='team'&&staff&&isAdmin())content=accessLevelsPanel()+teamPage({rows:data,escape:safe,owner:true,me:{id:session.user.id,email:session.user.email}});
 if(view==='projects'){const p=list('ag_projects').find(x=>x.id===activeProject);content=p?projectDetail(p):header('Project portfolio','Project status, milestones and conversations.',staff?button('+ New project','new-project'):'')+'<section class="card">'+projectRows()+'</section>';}
 if(view==='progress')content=progressPage({rows:data,staff,escape:safe,projectName});
 if(view==='studio')content=studioPage({rows:data,staff,userId:session.user.id,escape:safe,projectName,clientName});
 if(view==='proposals')content=proposalPage({rows:data,staff,userId:session.user.id,escape:safe,projectName,clientName});
 if(view==='tasks'&&(staff||teamRole))content=header('Delivery tasks','Tasks for assigned projects.',staff?button('+ New task','new-task'):'')+'<section class="card">'+(count('ag_tasks')?list('ag_tasks').map(t=>{
 const editable=staff||!!teamRole&&teamProjectAccess(data,session.user.id,t.project_id)==='write';
 return '<div class="item" data-task-project="'+safe(t.project_id)+'"><div><strong>'+safe(t.title)+'</strong><small>'+safe(projectName(t.project_id))+' · Due '+date(t.due_date)+'</small></div>'+(editable?'<select class="small-status" data-task="'+safe(t.id)+'" aria-label="Task status">'+['todo','in_progress','blocked','done'].map(st=>'<option value="'+st+'" '+(st===t.status?'selected':'')+'>'+pretty(st)+'</option>').join('')+'</select>':'<span class="pill">'+pretty(t.status)+'</span>')+'</div>'+deliveryEvidencePanel({task:t,rows:data,staff,canWrite:editable,userId:session.user.id,escape:safe});
 }).join(''):empty('No tasks yet.'))+'</section>';
  if(view==='messages')content=header('Project conversations','Your messages remain connected to the right engagement.')+'<section class="card">'+(count('ag_projects')?list('ag_projects').map(p=>'<div class="item"><div><strong>'+safe(p.title)+'</strong><small>'+list('ag_messages').filter(m=>m.project_id===p.id&&!m.internal_only).length+' messages</small></div><button class="link" data-project="'+safe(p.id)+'">Open conversation →</button></div>').join(''):empty('No project conversations yet.'))+'</section>';
 if(view==='documents')content=deliverablesPage({rows:data,staff,escape:safe,projectName,clientName});
 if(view==='invoices')content=billingPage({rows:data,staff,escape:safe,clientName,projectName});
 if(view==='events'&&staff)content=eventsPage({rows:data,escape:safe});
 if(view==='prospects'&&staff)content=prospectsPage({rows:data,escape:safe});
 if(view==='marketing'&&staff)content=marketingPage({rows:data,escape:safe});
 if(view==='subscribers'&&staff)content=subscribersPage({rows:data,escape:safe});
 if(view==='notifications')content=notificationPage({rows:data,escape:safe,projectName});
 if(view==='profile')content=header('My Account','Your identity, role and security settings.')+'<section class="card"><h3>Account details</h3><p><strong>Email:</strong> '+safe(session.user.email||'')+'</p><p><strong>Role:</strong> '+safe(officeRole||teamRole||'Customer')+'</p><p class="tiny muted">Your access is granted by the AI Gents owner. Contact your administrator to change permissions.</p><h3 style="margin-top:24px">Personal details</h3><form id="profile-details-form"><label class="form-field">Display name<input name="display_name" maxlength="100" value="'+safe(session.user.user_metadata?.display_name||'')+'" autocomplete="name"></label><label class="form-field">Phone (optional)<input name="phone" type="tel" maxlength="30" value="'+safe(session.user.user_metadata?.phone||'')+'" autocomplete="tel"></label><button class="btn alt" type="submit">Save my profile</button></form><h3 style="margin-top:24px">Password & security</h3><form id="password-form"><label class="form-field">New password<input type="password" name="password" minlength="12" autocomplete="new-password" required></label><label class="form-field">Confirm password<input type="password" name="confirm" minlength="12" autocomplete="new-password" required></label><button class="btn alt" type="submit">Update password</button></form><p class="tiny muted" style="margin-top:18px">Your account is protected by Supabase authentication. Never share passwords or recovery links.</p></section>';
 const place=keepPlace(root,[view,activeProject,view==='crm'?crmOpenKey():''].join('|'),{rememberFolds:view==='crm'});
 root.innerHTML=template(content);place();queueMicrotask(place);{const v=new URLSearchParams(location.search).get('view');if(RENTALS.includes(v)&&v!==view)history.replaceState(null,'',location.pathname);}if(view==='overview')collapseOverview();wire();root.querySelector('[data-side-toggle]')?.addEventListener('click',e=>{const layout=root.querySelector('.layout');if(isMobile()){mobileMenuOpen=!mobileMenuOpen;layout.classList.toggle('side-open',mobileMenuOpen);e.currentTarget.setAttribute('aria-expanded',mobileMenuOpen);}else{sideCollapsed=!sideCollapsed;localStorage.setItem('office-side-collapsed',sideCollapsed?'1':'0');layout.classList.toggle('side-collapsed',sideCollapsed);e.currentTarget.setAttribute('aria-expanded',!sideCollapsed);}});if(view!=='crm'&&new URLSearchParams(location.search).get('view')==='crm')history.replaceState(null,'',location.pathname);if(RENTALS.includes(view)&&staff)rentalsWire({root,supabase,rows:data,escape:safe,notify:notifyOffice,reload,staffEmail:session.user.email});if(view==='money'&&staff)moneyWire({root,supabase,rows:data,escape:safe,notify:notifyOffice,reload,staffEmail:session.user.email,render});if(view==='merch'&&staff)merchWire({root,supabase,rows:data,escape:safe,notify:notifyOffice,reload,staffEmail:session.user.email});if(view==='promotions'&&staff)promotionsWire({root,supabase,rows:data,escape:safe,notify:notifyOffice,reload});if(view==='services'&&staff)servicesWire({root,supabase,rows:data,escape:safe,notify:notifyOffice,reload});if(view==='crm'&&staff)crmWire({root,supabase,rows:data,escape:safe,notify:notifyOffice,reload,userId:session.user.id,staffEmail:session.user.email,owner:isAdmin()});if(view==='overview'&&!staff&&teamRole)clientFollowupWire({root,onProject:id=>{if(!list('ag_projects').some(p=>p.id===id))return;activeProject=id;view='projects';render();},onTasks:()=>{view='tasks';render();},onTeam:()=>{if(!isAdmin()){notifyOffice('Only the owner can manage team assignments.');return;}view='team';render();},onMessages:()=>{view='messages';render();}});if(view==='team'&&staff&&isAdmin())teamWire({root,supabase,reload,notify:notifyOffice,owner:true});if(view==='team'&&staff&&isAdmin())accessLevelsWire({root,supabase,escape:safe,notify:notifyOffice,userId:session.user.id,onChanged:reload});if(view==='progress')progressWire({root,supabase,rows:data,staff,userId:session.user.id,escape:safe,reload,notify:notifyOffice});if(view==='studio')studioWire({root,supabase,rows:data,staff,userId:session.user.id,escape:safe,reload,notify:notifyOffice});if(view==='clients'&&staff)clientAccessWire({root,supabase,rows:data,userId:session.user.id,escape:safe,reload,notify:notifyOffice,owner:isAdmin(),focusClientId:pendingInviteClientId});if(view==='clients'&&staff)checklistWire({root,supabase,rows:data,escape:safe,notify:notifyOffice,userId:session.user.id,reload});pendingInviteClientId=null;if(view==='proposals')proposalWire({root,supabase,rows:data,staff,userId:session.user.id,escape:safe,reload,notify:notifyOffice,openClients:()=>{view='clients';activeProject=null;flash='';render();},openProject:id=>{if(!staff||!list('ag_projects').some(p=>p.id===id))return;activeProject=id;view='projects';flash='';render();}});if(view==='documents')deliverablesWire({root,supabase,staff,userId:session.user.id,escape:safe,reload,notify:notifyOffice,focusProjectId:pendingHandoffProjectId});pendingHandoffProjectId=null;if(view==='invoices')billingWire({root,supabase,staff,reload,notify:notifyOffice});if(view==='events'&&staff)eventsWire({root,supabase,rows:data,reload,notify:notifyOffice});if(view==='prospects'&&staff)prospectsWire({root,supabase,reload,notify:notifyOffice});if(view==='marketing'&&staff)marketingWire({root,supabase,rows:data,reload,notify:notifyOffice});if(view==='subscribers'&&staff)subscribersWire({root,supabase,rows:data,reload,notify:notifyOffice});if(view==='overview'&&staff)aiScanOverviewWire({root,openProfile:crmSetOpen});if(view==='notifications')notificationWire({root,supabase,reload,notify:notifyOffice,rows:data,navigateProject:(id)=>{if(!list('ag_projects').some(p=>p.id===id)){notifyOffice('This project is no longer available.');return;}activeProject=id;view='projects';render();}});}
// Every Overview card can be folded away; the open/closed choice is remembered per card.
function collapseOverview(){
 root.querySelectorAll('.main > section.card, .main > .card').forEach((card,i)=>{
  const hd=card.querySelector('h2,h3'),title=hd?.textContent?.trim()||('Section '+(i+1));if(hd)hd.classList.add('ov-dup-title');
  const key='office-ov-'+title.toLowerCase().replace(/[^a-z0-9]+/g,'-');
  const d=document.createElement('details');d.className='ov-collapse';d.open=localStorage.getItem(key)!=='0';
  const sum=document.createElement('summary');sum.textContent=title;d.appendChild(sum);
  while(card.firstChild)d.appendChild(card.firstChild);
  card.appendChild(d);
  d.addEventListener('toggle',()=>localStorage.setItem(key,d.open?'1':'0'));
 });
}
function activityRows(){return list('ag_project_activity').length?list('ag_project_activity').slice(0,16).map(a=>'<div class="item"><div><strong>'+safe(a.summary)+'</strong><small>'+safe(projectName(a.project_id))+' · '+new Date(a.created_at).toLocaleString()+'</small></div><button class="link" data-project="'+safe(a.project_id)+'">View →</button></div>').join(''):empty('No recorded project activity yet. New conversations, reviews and status changes will appear here.');}
function projectRows(){return list('ag_projects').length?list('ag_projects').map(p=>'<div class="item"><div><strong>'+safe(p.title)+'</strong><small>'+safe(clientName(p.client_id))+' · '+pretty(p.status)+'</small></div><div class="action-area"><div class="progress"><span style="width:'+Math.min(100,Math.max(0,num(p.progress)))+'%"></span></div><small>'+num(p.progress)+'%</small><button class="link" data-project="'+safe(p.id)+'">Open →</button></div></div>').join(''):(staff?'<div class="empty">No projects yet. Create a client, then open their first project.<div style="margin-top:12px"><button class="btn alt small" data-action="go-clients">Add your first client →</button></div></div>':empty('No projects have been assigned yet.'));}
function canWriteProject(p){if(staff)return true;if(teamRole)return teamProjectAccess(data,session.user.id,p.id)==='write';const member=list('ag_client_users').some(m=>m.client_id===p.client_id&&m.user_id===session.user.id);if(!member)return false;const rule=list('ag_client_member_access').find(a=>a.client_id===p.client_id&&a.user_id===session.user.id);return !rule||rule.access_level==='write';}
// Progress reports saved for this project, newest first (read only).
function savedReports(p){const reports=list('ag_project_progress_reports').filter(r=>r.project_id===p.id).sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));return reports.length?'<section class="card" style="margin-top:20px">'+header('Progress reports','Saved reports for this project, newest first.')+reports.map(r=>'<details class="progress-report"><summary><strong>'+safe(r.platform)+'</strong> · '+new Date(r.created_at).toLocaleString()+'</summary><pre class="progress-report-content">'+safe(r.report_text)+'</pre></details>').join('')+'</section>':'';}
function projectDetail(p){const ms=list('ag_milestones').filter(m=>m.project_id===p.id).sort((a,b)=>num(a.sort_order)-num(b.sort_order));const msgs=list('ag_messages').filter(m=>m.project_id===p.id&&!m.internal_only).sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));
return '<button class="btn alt small" data-action="back-projects" style="margin-bottom:20px">'+(projectReturn?'← Back to profile':'← All projects')+'</button>'+header(p.title,p.summary||'Project workspace',staff?button('+ Milestone','new-milestone','small')+' '+button('Edit project','edit-project','alt small'):'')+(staff?projectReadinessPage({rows:data,project:p,escape:safe,staff}):'')+'<div class="grid" style="margin-bottom:20px"><section class="card"><p class="eyebrow">Current phase</p>'+(staff?'<select id="phase-select">'+['discovery','planning','in_progress','client_review','on_hold','completed'].map(s=>'<option '+(p.status===s?'selected':'')+' value="'+s+'">'+pretty(s)+'</option>').join('')+'</select>':'<strong>'+pretty(p.status)+'</strong>')+'</section><section class="card"><p class="eyebrow">Delivery progress <span class="tiny muted">(manually maintained)</span></p>'+(staff?'<input type="range" id="progress-range" min="0" max="100" value="'+num(p.progress)+'">':'')+'<div class="stat" id="progress-value">'+num(p.progress)+'%</div></section><section class="card"><p class="eyebrow">Target date</p><strong>'+date(p.target_date)+'</strong></section></div><div class="two"><section class="card">'+header('Milestones','Delivery checkpoints.')+(ms.length?ms.map(m=>'<div class="item"><div><strong>'+safe(m.title)+'</strong><small>'+pretty(m.status)+' · '+date(m.due_date)+'</small></div>'+(staff?'<select aria-label="Milestone status" data-milestone="'+safe(m.id)+'">'+['planned','in_progress','blocked','done'].map(s=>'<option '+(s===m.status?'selected':'')+' value="'+s+'">'+pretty(s)+'</option>').join('')+'</select>':'<span class="pill">'+pretty(m.status)+'</span>')+'</div>').join(''):empty('Milestones will appear here as planning progresses.'))+'</section><section class="card">'+header('Project conversation','Updates and questions.')+'<div class="messages">'+(msgs.length?msgs.map(m=>'<div class="message '+(m.sender_id===session.user.id?'mine':'')+'"><div>'+safe(m.body)+'</div><small>'+(m.sender_id===session.user.id?'You':'AI Gents / Client')+' · '+new Date(m.created_at).toLocaleString()+'</small></div>').join(''):empty('Start a conversation about this project.'))+'</div>'+(canWriteProject(p)?'<form id="message-form" class="compose"><input name="body" aria-label="Write a message" maxlength="10000" required placeholder="Write your message…"><button class="btn" type="submit">Send</button></form>':'<p class="tiny muted">Read-only access. Contact the owner to request permission to respond.</p>')+'</section></div>'+(staff||teamRole?componentsPage({rows:data,project:p,escape:safe,staff,teamRole,userId:session.user.id})+(staff?scopePackagePage({rows:data,project:p,escape:safe,staff})+savedReports(p):''):'');}
async function update(table,id,changes){if(hasUnsavedOfficeQuote()){notifyOffice('Save or discard the pending estimate before updating another field.');return;}failure='';const r=await supabase.from(table).update(changes).eq('id',id);if(r.error){failure=r.error.message;render();}else await reload();}
async function handleSubmit(kind,values){failure='';const table={client:'ag_clients',project:'ag_projects',task:'ag_tasks',milestone:'ag_milestones'}[kind];let record={};if(kind==='client')record={company:values.company,contact_email:values.contact_email||null,contact_name:values.contact_name||null,phone:values.phone||null,status:values.status||'active'};if(kind==='project')record={title:values.title,client_id:values.client_id,summary:values.summary||null,priority:values.priority||'normal',start_date:values.start_date||null,target_date:values.target_date||null};if(kind==='task')record={title:values.title,project_id:values.project_id||null,due_date:values.due_date||null};if(kind==='milestone')record={title:values.title,project_id:activeProject,due_date:values.due_date||null,description:values.description||null};if(kind==='project'&&record.start_date&&record.target_date&&record.target_date<record.start_date){failure='Target date cannot precede start date.';return false;}const r=await supabase.from(table).insert(record);if(r.error){failure=r.error.message;render();return false;}flash=pretty(kind)+' created.';await reload();return true;}
function openDialog(kind){if(!staff)return;if(kind==='project'&&!list('ag_clients').length){view='clients';render();notifyOffice('Add your first client organization before creating a project.');return;}const clientOptions=list('ag_clients').map(c=>'<option value="'+safe(c.id)+'">'+safe(c.company)+'</option>').join('');const projectOptions=list('ag_projects').map(p=>'<option value="'+safe(p.id)+'">'+safe(p.title)+'</option>').join('');const fields=kind==='client'?'<label class="form-field">Company<input name="company" required></label><label class="form-field">Contact name<input name="contact_name"></label><label class="form-field">Contact email<input name="contact_email" type="email"></label><label class="form-field">Phone<input name="phone" type="tel"></label><label class="form-field">Relationship<select name="status"><option value="lead">Lead</option><option value="active" selected>Active</option><option value="paused">Paused</option></select></label>':kind==='project'?'<label class="form-field">Client<select name="client_id" required><option value="">Select organization</option>'+clientOptions+'</select></label><label class="form-field">Project name<input name="title" required></label><label class="form-field">Scope / summary<textarea name="summary"></textarea></label><label class="form-field">Priority<select name="priority"><option value="normal">Normal</option><option value="high">High</option><option value="low">Low</option></select></label><label class="form-field">Start date<input name="start_date" type="date"></label><label class="form-field">Target date<input name="target_date" type="date"></label>':kind==='task'?'<label class="form-field">Project<select name="project_id"><option value="">General</option>'+projectOptions+'</select></label><label class="form-field">Task<input name="title" required></label><label class="form-field">Due date<input name="due_date" type="date"></label>':'<label class="form-field">Milestone<input name="title" required></label><label class="form-field">Description<textarea name="description"></textarea></label><label class="form-field">Due date<input name="due_date" type="date"></label>';
 const overlay=document.createElement('div');overlay.className='dialog';overlay.innerHTML='<div class="dialog-card" role="dialog" aria-modal="true" aria-labelledby="modal-title"><h2 id="modal-title">New '+safe(kind)+'</h2><div id="modal-error"></div><form id="modal-form">'+fields+'<div class="dialog-buttons"><button class="btn alt" id="modal-cancel" type="button">Cancel</button><button type="submit" class="btn">Create</button></div></form></div>';document.body.appendChild(overlay);overlay.querySelector('#modal-cancel').onclick=()=>overlay.remove();overlay.addEventListener('click',e=>{if(e.target===overlay)overlay.remove();});overlay.querySelector('#modal-form').onsubmit=async e=>{e.preventDefault();const submit=e.target.querySelector('[type=submit]');submit.disabled=true;let v=Object.fromEntries(new FormData(e.target));const ok=await handleSubmit(kind,v);if(ok)overlay.remove();else{overlay.querySelector('#modal-error').innerHTML='<div class="error">'+safe(failure)+'</div>';submit.disabled=false;}};}

function editProject(){
 if(!staff||!activeProject)return;
 const p=list('ag_projects').find(x=>x.id===activeProject);if(!p)return;
 const overlay=document.createElement('div');overlay.className='dialog';
 overlay.innerHTML='<div class="dialog-card" role="dialog" aria-modal="true"><h2>Edit project</h2><form id="project-edit-form"><label class="form-field">Title<input name="title" maxlength="180" required value="'+safe(p.title)+'"></label><label class="form-field">Summary<textarea name="summary">'+safe(p.summary||'')+'</textarea></label><label class="form-field">Priority<select name="priority">'+['low','normal','high'].map(x=>'<option value="'+x+'" '+(p.priority===x?'selected':'')+'>'+pretty(x)+'</option>').join('')+'</select></label><label class="form-field">Start date<input type="date" name="start_date" value="'+safe(p.start_date||'')+'"></label><label class="form-field">Target date<input type="date" name="target_date" value="'+safe(p.target_date||'')+'"></label><div class="dialog-buttons"><button type="button" class="btn alt" id="edit-cancel">Cancel</button><button class="btn" type="submit">Save changes</button></div></form></div>';
 document.body.appendChild(overlay);
 overlay.querySelector('#edit-cancel').onclick=()=>overlay.remove();
 overlay.addEventListener('click',e=>{if(e.target===overlay)overlay.remove();});
 overlay.querySelector('form').onsubmit=async event=>{
  event.preventDefault();const form=event.target,v=Object.fromEntries(new FormData(form)),btn=form.querySelector('[type=submit]');btn.disabled=true;
  if(v.start_date&&v.target_date&&v.target_date<v.start_date){notifyOffice('Target date must not precede start date.');btn.disabled=false;return;}
  const {data:result,error}=await supabase.from('ag_projects').update({title:v.title.trim(),summary:v.summary||null,priority:v.priority,start_date:v.start_date||null,target_date:v.target_date||null,updated_at:new Date().toISOString()}).eq('id',p.id).select('id').single();
  if(error||!result){notifyOffice(error?.message||'Project was not updated.');btn.disabled=false;return;}
  overlay.remove();notifyOffice('Project details updated.');await reload();
 };
}
function wire(){
 const canLeaveQuote=()=>{
  if(!hasUnsavedOfficeQuote()&&!hasUnsavedOfficeProposalDraft())return true;
  if(!confirm('You have unsaved proposal or pricing changes. Leave this project and discard those edits?'))return false;
  cancelPendingOfficeProposalSave();
  return true;
 };
 root.querySelectorAll('[data-view]').forEach(x=>x.onclick=()=>{if(!canLeaveQuote())return;mobileMenuOpen=false;view=x.dataset.view;activeProject=null;flash='';failure='';render();});
 root.querySelectorAll('[data-project]').forEach(x=>x.onclick=()=>{if(x.dataset.project!==activeProject&&!canLeaveQuote())return;if(view==='crm')projectReturn=view;else if(view!=='projects')projectReturn=null;activeProject=x.dataset.project;view='projects';flash='';render();});
 root.querySelectorAll('[data-task]').forEach(x=>x.onchange=e=>update('ag_tasks',x.dataset.task,{status:e.target.value}));
 if(view==='tasks'&&(staff||teamRole))deliveryEvidenceWire({root,rows:data,staff,userId:session.user.id,supabase,reload,notify:notifyOffice});
 const personal=root.querySelector('#profile-details-form');
 if(personal)personal.onsubmit=async e=>{
  e.preventDefault();const button=personal.querySelector('[type=submit]'),v=Object.fromEntries(new FormData(personal));
  button.disabled=true;
  const {data:updated,error}=await supabase.auth.updateUser({data:{display_name:String(v.display_name||'').trim(),phone:String(v.phone||'').trim()}});
  if(error){notifyOffice(error.message);button.disabled=false;return;}
  if(updated.user)session.user=updated.user;
  flash='Your profile was updated.';render();
 };
 const pf=root.querySelector('#password-form');if(pf)pf.onsubmit=async e=>{e.preventDefault();const form=new FormData(pf),password=String(form.get('password')||''),confirm=String(form.get('confirm')||'');if(password.length<12||password!==confirm){notifyOffice('Passwords must match and contain at least 12 characters.');return;}const btn=pf.querySelector('[type=submit]');btn.disabled=true;const {error}=await supabase.auth.updateUser({password});btn.disabled=false;if(error)notifyOffice(error.message);else{pf.reset();notifyOffice('Password updated successfully.');}};
 root.querySelectorAll('[data-action]').forEach(x=>x.onclick=async()=>{const act=x.dataset.action;if(!canLeaveQuote())return;if(act==='logout'){await supabase.auth.signOut();session=null;loginView();return;}if(act==='back-projects'){activeProject=null;if(projectReturn==='crm'){view=projectReturn;projectReturn=null;}render();return;}if(act==='go-clients'){view='clients';activeProject=null;render();return;}if(act==='edit-project'){editProject();return;}if(act.startsWith('new-'))openDialog(act.slice(4));});
 const p=list('ag_projects').find(x=>x.id===activeProject);
 if(p&&(staff||teamRole))componentsWire({root,supabase,rows:data,project:p,staff,teamRole,userId:session.user.id,reload,notify:notifyOffice});
 if(p&&staff){
  scopePackageWire({root,supabase,rows:data,project:p,staff,userId:session.user.id,reload,notify:notifyOffice});
  projectReadinessWire({root,project:p,onAction:(action,chosen)=>{
   const goToElement=(el,opening)=>{
    if(!el){notifyOffice('That action is not available yet. Review the project settings first.');return;}
    if(opening&&el.tagName==='DETAILS')el.open=true;
    el.scrollIntoView({behavior:'smooth',block:'center'});
    if(el.matches('input,textarea,select'))el.focus();
   };
   const navigate=(target,selector)=>{
    if(!canLeaveQuote())return;
    view=target;activeProject=null;flash='';render();
    const el=root.querySelector(selector);
    if(el)goToElement(el);else notifyOffice('No matching record is available yet for this project.');
   };
   if(action==='brief'){
    const el=root.querySelector('#command-center-generator');
    goToElement(el,true);
    el?.querySelector('[name="business_description"]')?.focus();return;
   }
   if(action==='components'){
    const el=root.querySelector('#project-component-scope');
    goToElement(el);
    const estimate=root.querySelector('#component-live-estimate');
    if(estimate&&list('ag_project_components').some(c=>c.project_id===chosen.id))estimate.open=true;
    return;
   }
   if(action==='scope'){
    const el=root.querySelector('#scope-packages .scope-package-create');
    goToElement(el,true);return;
   }
   if(action==='tasks'){
    const button=root.querySelector('#scope-packages [data-package-tasks]');
    if(button){button.click();return;}
    notifyOffice('An accepted scope is required before creating approved tasks.');return;
   }
   if(action==='billing'){
    const latest=list('ag_scope_packages').filter(x=>x.project_id===chosen.id).sort((a,b)=>b.version-a.version)[0];
    const section=[...root.querySelectorAll('#scope-packages .scope-version')].find(x=>x.querySelector('[data-package-tasks="'+latest?.id+'"]'));
    const billingForm=section?.querySelector('.scope-invoice-drafts');
    if(billingForm){goToElement(billingForm,true);return;}
    goToElement(root.querySelector('#scope-packages'));return;
   }
   if(action==='invite'){
    if(!canLeaveQuote())return;
    pendingInviteClientId=chosen.client_id;
    view='clients';activeProject=null;render();return;
   }
   if(action==='pending-invite'){
    navigate('clients','[data-client-invitation="'+chosen.client_id+'"]');
    return;
   }
   if(action==='approver'){
    navigate('clients','[data-client-organization="'+chosen.client_id+'"] .office-client-approvers');
    return;
   }
   if(action==='publish'||action==='review'){
    const latest=list('ag_scope_packages').filter(x=>x.project_id===chosen.id).sort((a,b)=>b.version-a.version)[0];
    navigate('proposals','[data-proposal-card="'+latest?.proposal_id+'"]');
    return;
   }
   if(action==='work'){
    navigate('tasks','[data-task-project="'+chosen.id+'"]');
    return;
   }
   if(action==='handoff'){
    if(!canLeaveQuote())return;
    pendingHandoffProjectId=chosen.id;
    view='documents';activeProject=null;flash='';render();return;
   }
  }});
 }
 if(p){const phase=root.querySelector('#phase-select');if(phase)phase.onchange=e=>update('ag_projects',p.id,{status:e.target.value,updated_at:new Date().toISOString()});const progress=root.querySelector('#progress-range');if(progress){progress.oninput=e=>{root.querySelector('#progress-value').textContent=e.target.value+'%';};progress.onchange=e=>update('ag_projects',p.id,{progress:num(e.target.value),updated_at:new Date().toISOString()});}root.querySelectorAll('[data-milestone]').forEach(x=>x.onchange=e=>update('ag_milestones',x.dataset.milestone,{status:e.target.value}));const mf=root.querySelector('#message-form');if(mf)mf.onsubmit=async e=>{e.preventDefault();const body=String(new FormData(mf).get('body')||'').trim();if(!body)return;const send=mf.querySelector('button');send.disabled=true;const {error}=await supabase.from('ag_messages').insert({project_id:activeProject,sender_id:session.user.id,body,internal_only:false});if(error){failure=error.message;render();}else await reload();};}
}
supabase.auth.onAuthStateChange((event,newSession)=>{if(event==='PASSWORD_RECOVERY'){recoveryMode=true;session=newSession;recoveryView();}if(event==='SIGNED_OUT'){recoveryMode=false;session=null;loginView();}});
await initialize();
