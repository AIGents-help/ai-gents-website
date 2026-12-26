import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.80.0';
// Nav account link. Course students (app_metadata.account_type = 'student', set by the course-account function)
// get "My Course"; clients and the AI Gents team get "My Account" in The Office. On the course pages, signed-out
// visitors go to the course sign-in / sign-up page instead of The Office. A course account that also has an Office
// staff role goes to The Office. Anyone signed in also gets a "Sign out" button next to the link.
const client=window.agSb||(window.agSb=createClient('https://apcvfezfmegqqjuonrgl.supabase.co','sb_publishable_zV6w0DBZzfe4oX2OCSYZmg_dp1OvBn0',{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}}));
const links=document.querySelectorAll('.nav-account');
const onCourse=location.pathname.indexOf('/mastery')===0;
const signOut=async(e)=>{
 e.currentTarget.disabled=true;
 await client.auth.signOut({scope:'local'});
 try{localStorage.removeItem('obm_token');}catch{}
 if(location.pathname.startsWith('/mastery/'))location.href='/mastery/account';else location.reload();
};
const paintSignOut=(user)=>links.forEach(a=>{
 const existing=a.parentNode.querySelector('.nav-signout');
 if(!user){existing?.remove();return;}
 if(existing)return;
 const b=document.createElement('button');
 b.type='button';b.className='nav-signout';b.textContent='Sign out';b.onclick=signOut;
 a.after(b);
});
let latest=0;
const paint=async(user)=>{
 const turn=++latest;
 let student=user?.app_metadata?.account_type==='student';
 paintSignOut(user);
 if(student){
  const {data}=await client.from('ag_staff').select('role').eq('user_id',user.id).maybeSingle();
  if(turn!==latest)return;
  if(data)student=false;
 }
 const [text,href,label]=!user?(onCourse?['Sign in','/mastery/account','Sign in to your free course account']:['Account / Sign in','/office','Sign in to your AI Gents account'])
  :student?['My Course','/mastery/course','Open your free course']:['My Account','/office?view=profile','Open your AI Gents account profile'];
 links.forEach(a=>{a.textContent=text;a.href=href;a.setAttribute('aria-label',label);});
};
if(links.length){
 paint(null);
 client.auth.getUser().then(({data,error})=>paint(!error&&data?.user?data.user:null));
 // Deferred: Supabase calls made inside this callback can deadlock.
 client.auth.onAuthStateChange((_event,session)=>setTimeout(()=>paint(session?.user||null),0));
}
