import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.80.0';
// Nav account link. Course students (app_metadata.account_type = 'student', set by the course-account function)
// get "My Course"; clients and the AI Gents team get "My Account" in The Office. On the course pages, signed-out
// visitors go to the course sign-in / sign-up page instead of The Office.
const client=window.agSb||(window.agSb=createClient('https://apcvfezfmegqqjuonrgl.supabase.co','sb_publishable_zV6w0DBZzfe4oX2OCSYZmg_dp1OvBn0',{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}}));
const links=document.querySelectorAll('.nav-account');
const onCourse=location.pathname.indexOf('/mastery')===0;
const paint=(user)=>{
 const student=user&&user.app_metadata&&user.app_metadata.account_type==='student';
 const [text,href,label]=!user?(onCourse?['Sign in','/mastery/account','Sign in to your free course account']:['Account / Sign in','/office','Sign in to your AI Gents account'])
  :student?['My Course','/mastery/course','Open your free course']:['My Account','/office?view=profile','Open your AI Gents account profile'];
 links.forEach(a=>{a.textContent=text;a.href=href;a.setAttribute('aria-label',label);});
};
if(links.length){
 paint(null);
 client.auth.getUser().then(({data,error})=>paint(!error&&data?.user?data.user:null));
 client.auth.onAuthStateChange((_event,session)=>paint(session?.user||null));
}
