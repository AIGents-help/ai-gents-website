import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.80.0';
// The "My Account" item in the main menu. Signed out, it is a plain link to sign in: The Office, or the course
// sign-in on the course pages (the href in each page's HTML). Signed in, it becomes a small menu that names the
// account, opens it, and signs out. Course students (app_metadata.account_type = 'student', set by the
// course-account function) get "My Course"; a course account that also has an Office staff role gets The Office.
// Office staff also get "Admin menu", which opens The Office with its menu showing on a phone.
const client=window.agSb||(window.agSb=createClient('https://apcvfezfmegqqjuonrgl.supabase.co','sb_publishable_zV6w0DBZzfe4oX2OCSYZmg_dp1OvBn0',{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}}));
const links=document.querySelectorAll('.nav-account');
// doesaipromoteme.com serves the AI scan; accounts live on aigents.help.
const home=/(^|\.)doesaipromoteme\.com$/.test(location.hostname)?'https://aigents.help':'';
const signOut=async(e)=>{
 e.currentTarget.disabled=true;
 await client.auth.signOut({scope:'local'});
 try{localStorage.removeItem('obm_token');}catch{}
 if(location.pathname.startsWith('/mastery/'))location.href='/mastery/account';else location.reload();
};
const menu=(user,student,staff)=>{
 const box=document.createElement('details');box.className='nav-acct';
 const top=document.createElement('summary');top.textContent='My Account';
 const panel=document.createElement('div');panel.className='nav-acct-menu';
 const who=document.createElement('p');who.textContent='Signed in as '+(user.email||'your account');
 const open=document.createElement('a');open.href=home+(student?'/mastery/course':'/office?view=profile');open.textContent=student?'My Course':'Open my account';
 const out=document.createElement('button');out.type='button';out.textContent='Sign out';out.onclick=signOut;
 panel.append(who);
 if(staff){const admin=document.createElement('a');admin.href=home+'/office?menu=open';admin.textContent='Admin menu';panel.append(admin);}
 panel.append(open,out);box.append(top,panel);
 return box;
};
let latest=0;
const paint=async(user)=>{
 const turn=++latest;
 let student=user?.app_metadata?.account_type==='student',staff=false;
 if(user){
  const {data}=await client.from('ag_staff').select('role').eq('user_id',user.id).maybeSingle();
  if(turn!==latest)return;
  staff=!!data;
  if(staff)student=false;
 }
 links.forEach(a=>{
  a.parentNode.querySelector('.nav-acct')?.remove();
  a.hidden=!!user;
  if(user)a.after(menu(user,student,staff));
 });
};
// Only the server's answer counts as signed in: a session saved in the browser can be expired or already ended elsewhere.
let shown;
const check=async()=>{
 const {data,error}=await client.auth.getUser();
 const user=!error&&data?.user?data.user:null;
 if((user?.id||null)===shown)return;
 shown=user?.id||null;
 paint(user);
};
if(links.length){
 if(home)links.forEach(a=>{a.href=home+a.getAttribute('href').replace(/^https:\/\/aigents\.help/,'');});
 check();
 // Deferred: Supabase calls made inside this callback can deadlock.
 client.auth.onAuthStateChange((event)=>{if(event==='SIGNED_IN'||event==='SIGNED_OUT')setTimeout(check,0);});
 // Coming back with the browser's Back button restores the old page as it was, so ask again.
 addEventListener('pageshow',e=>{if(e.persisted)check();});
 const close=(except)=>document.querySelectorAll('.nav-acct[open]').forEach(d=>{if(!d.contains(except))d.open=false;});
 document.addEventListener('click',e=>close(e.target));
 document.addEventListener('keydown',e=>{if(e.key==='Escape')close(null);});
}
