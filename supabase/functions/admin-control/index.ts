import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
const ORIGIN="https://print.babacybercafe.in";
const cors={"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async(req:Request)=>{
 if(req.headers.get("origin")&&req.headers.get("origin")!==ORIGIN)return json({error:"Origin not allowed"},403);
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 const h=req.headers.get("Authorization")||"",token=h.startsWith("Bearer ")?h.slice(7):"";
 if(!token||token.length>8192)return json({error:"Authentication required"},401);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!anon||!key)return json({error:"Admin service is not configured"},503);
 const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:a,error:ae}=await auth.auth.getUser(token),user=a.user;
 if(ae||!user)return json({error:"Session invalid or expired"},401);
 if(user.app_metadata?.platform_admin!==true)return json({error:"Platform administrator access required"},403);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 let b:Record<string,unknown>;try{const raw=await req.text();if(raw.length>12000)return json({error:"Request too large"},413);b=JSON.parse(raw);if(!b||typeof b!=="object"||Array.isArray(b))return json({error:"Invalid request"},400);}catch{return json({error:"Invalid JSON"},400);}
 const audit=async(action:string,type:string,id:string|null,details:Record<string,unknown>={})=>{const {error}=await db.from("platform_admin_audit_log").insert({actor_user_id:user.id,action,entity_type:type,entity_id:id,details});if(error)throw new Error("Action audit failed; contact support.");};
 try{
 switch(b.action){
 case "overview":{
  const names=["shops","print_jobs","print_payments","printer_devices","shop_subscriptions"];
  const rs=await Promise.all(names.map(n=>db.from(n).select("id",{count:"exact",head:true})));
  if(rs.some(r=>r.error))return json({error:"Could not load platform metrics"},503);
  const [active,open,verified,subActive]=await Promise.all([
   db.from("shops").select("id",{count:"exact",head:true}).eq("is_active",true),
   db.from("print_jobs").select("id",{count:"exact",head:true}).in("status",["uploaded","awaiting_payment","paid","queued","printing"]),
   db.from("print_payments").select("id",{count:"exact",head:true}).eq("status","verified"),
   db.from("shop_subscriptions").select("id",{count:"exact",head:true}).eq("status","active")]);
  if([active,open,verified,subActive].some(r=>r.error))return json({error:"Metrics unavailable"},503);
  return json({metrics:{shops:rs[0].count||0,printJobs:rs[1].count||0,printPayments:rs[2].count||0,printers:rs[3].count||0,subscriptions:rs[4].count||0,activeShops:active.count||0,openJobs:open.count||0,verifiedPrintPayments:verified.count||0,activeSubscriptions:subActive.count||0}});
 }
 case "shops":{const {data,error}=await db.from("shops").select("id,name,slug,owner_user_id,is_active,print_mode,document_retention_hours,created_at").order("created_at",{ascending:false}).limit(250);if(error)return json({error:"Could not load shops"},503);return json({shops:data||[]});}
 case "jobs":{const {data,error}=await db.from("print_jobs").select("id,shop_id,customer_name,original_filename,page_count,copies,paper_size,color_mode,sides,total_paise,status,created_at,document_deleted_at").order("created_at",{ascending:false}).limit(150);if(error)return json({error:"Could not load print jobs"},503);return json({jobs:data||[]});}
 case "printers":{const {data,error}=await db.from("printer_devices").select("id,shop_id,device_name,printer_name,connection_type,is_active,is_default,last_seen_at,agent_version").order("created_at",{ascending:false}).limit(250);if(error)return json({error:"Could not load printers"},503);return json({printers:data||[]});}
 case "subscriptions":{const {data,error}=await db.from("shop_subscriptions").select("id,shop_id,plan_code,status,amount_paise,billing_interval,razorpay_subscription_id,current_period_end,shops(name,slug)").order("created_at",{ascending:false}).limit(250);if(error)return json({error:"Could not load subscriptions"},503);return json({subscriptions:data||[]});}
 case "audit":{const {data,error}=await db.from("platform_admin_audit_log").select("id,actor_user_id,action,entity_type,entity_id,details,created_at").order("created_at",{ascending:false}).limit(100);if(error)return json({error:"Could not load audit log"},503);return json({events:data||[]});}
 case "set-shop-active":{
  const id=String(b.shop_id||"");if(!/^[0-9a-f-]{36}$/i.test(id)||typeof b.is_active!=="boolean")return json({error:"Invalid shop status request"},400);
  const {data,error}=await db.from("shops").update({is_active:b.is_active}).eq("id",id).select("id,name,is_active").single();if(error)return json({error:"Shop status update failed"},400);
  await audit(b.is_active?"shop_activated":"shop_suspended","shop",id,{is_active:b.is_active});return json({shop:data});
 }
 case "set-printer-active":{
  const id=String(b.printer_id||"");if(!/^[0-9a-f-]{36}$/i.test(id)||typeof b.is_active!=="boolean")return json({error:"Invalid printer status request"},400);
  const {data,error}=await db.from("printer_devices").update({is_active:b.is_active}).eq("id",id).select("id,printer_name,is_active").single();if(error)return json({error:"Printer update failed"},400);
  await audit(b.is_active?"printer_enabled":"printer_disabled","printer",id,{is_active:b.is_active});return json({printer:data});
 }
 case "set-retention":{
  const id=String(b.shop_id||""),hours=Number(b.hours);if(!/^[0-9a-f-]{36}$/i.test(id)||!Number.isInteger(hours)||hours<1||hours>168)return json({error:"Retention must be 1–168 hours"},400);
  const {data,error}=await db.from("shops").update({document_retention_hours:hours}).eq("id",id).select("id,name,document_retention_hours").single();if(error)return json({error:"Retention update failed"},400);
  await audit("shop_retention_updated","shop",id,{hours});return json({shop:data});
 }
 case "invite-shop-owner":{
  const email=String(b.email||"").trim().toLowerCase();if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return json({error:"Enter a valid email"},400);
  const {data,error}=await db.auth.admin.inviteUserByEmail(email,{redirectTo:ORIGIN+"/auth/set-password",data:{invited_for:"shop_owner"}});
  if(error||!data.user)return json({error:error?.message||"Invitation failed"},400);
  const {error:updateError}=await db.auth.admin.updateUserById(data.user.id,{app_metadata:{...(data.user.app_metadata||{}),shop_owner_invited:true}});
  if(updateError)return json({error:"Invitation created but owner permission assignment failed"},500);
  await audit("shop_owner_invited","auth_user",data.user.id,{email});return json({invited:true,email},201);
 }
 default:return json({error:"Unknown admin action"},400);
 }
 }catch(e){return json({error:e instanceof Error?e.message:"Unexpected admin error"},500);}
});