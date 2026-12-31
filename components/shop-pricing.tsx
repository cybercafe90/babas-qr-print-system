"use client";

import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase";

type PriceRow={id:string;paper_size:string;color_mode:"bw"|"color";sides:"single"|"duplex";price_paise:number;pricing_basis:"per_page"|"per_sheet"};
type PriceKey="bw-single"|"color-single"|"bw-duplex"|"color-duplex";
const definitions:{key:PriceKey;label:string;color_mode:"bw"|"color";sides:"single"|"duplex";basis:"per_page"|"per_sheet";unit:string}[]=[
 {key:"bw-single",label:"A4 black & white · single-sided",color_mode:"bw",sides:"single",basis:"per_page",unit:"per page"},
 {key:"color-single",label:"A4 colour · single-sided",color_mode:"color",sides:"single",basis:"per_page",unit:"per page"},
 {key:"bw-duplex",label:"A4 black & white · both sides",color_mode:"bw",sides:"duplex",basis:"per_sheet",unit:"per sheet"},
 {key:"color-duplex",label:"A4 colour · both sides",color_mode:"color",sides:"duplex",basis:"per_sheet",unit:"per sheet"}
];

export default function ShopPricing({shopId}:{shopId:string}) {
 const [values,setValues]=useState<Record<PriceKey,string>>({"bw-single":"","color-single":"","bw-duplex":"","color-duplex":""});
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [message,setMessage]=useState("");
 const [error,setError]=useState("");

 useEffect(()=>{
  let alive=true;
  async function load(){
   const {data,error}=await getSupabase().from("print_prices").select("id,paper_size,color_mode,sides,price_paise,pricing_basis").eq("shop_id",shopId).eq("paper_size","A4");
   if(!alive)return;
   if(error){setError("Could not load your saved rates: "+error.message);setLoading(false);return;}
   const next:Record<PriceKey,string>={"bw-single":"","color-single":"","bw-duplex":"","color-duplex":""};
   for(const row of (data??[]) as PriceRow[]){
    const def=definitions.find(d=>d.color_mode===row.color_mode&&d.sides===row.sides);
    if(def)next[def.key]=(row.price_paise/100).toFixed(2).replace(/\.00$/,"");
   }
   setValues(next);setLoading(false);
  }
  load();
  return()=>{alive=false;};
 },[shopId]);

 async function save(){
  setSaving(true);setError("");setMessage("");
  try{
   const rows=[];
   for(const def of definitions){
    const raw=values[def.key].trim();
    if(!raw)throw new Error("Enter a positive rate for all four A4 print options. Zero-priced jobs are not supported by the payment workflow.");
    if(!/^\d{1,5}(\.\d{1,2})?$/.test(raw))throw new Error("Enter valid rupee amounts with up to two decimal places.");
    const paise=Math.round(Number(raw)*100);
    if(!Number.isSafeInteger(paise)||paise<1||paise>10000000)throw new Error("Each rate must be greater than ₹0 and no more than ₹100,000.");
    rows.push({shop_id:shopId,paper_size:"A4",color_mode:def.color_mode,sides:def.sides,price_paise:paise,pricing_basis:def.basis});
   }
   const {error}=await getSupabase().from("print_prices").upsert(rows,{onConflict:"shop_id,paper_size,color_mode,sides"});
   if(error)throw new Error(error.message);
   setMessage("Your A4 rates have been saved. New print orders will use these server-side rates.");
  }catch(err){setError(err instanceof Error?err.message:"Could not save pricing.");}
  finally{setSaving(false);}
 }

 return <section className="panel" style={{marginBottom:18}}>
  <div className="eyebrow">Shop owner controls</div><h2>My print rates</h2>
  <p className="muted">Set and update your own prices. Rates are stored against your shop and calculated on the server. Existing orders keep the amount already calculated.</p>
  {loading?<p className="muted">Loading saved rates…</p>:<>
   <div className="grid">
    {definitions.map(def=><div className="field" key={def.key}>
     <label htmlFor={def.key}>{def.label}</label>
     <div className="row" style={{alignItems:"center",gap:8}}>
      <span aria-hidden="true">₹</span>
      <input id={def.key} type="number" min="0.01" max="100000" step="0.01" inputMode="decimal" placeholder="Enter your rate" value={values[def.key]} onChange={e=>setValues(v=>({...v,[def.key]:e.target.value}))}/>
     </div>
     <span className="small">Charged {def.unit}</span>
    </div>)}
   </div>
   {error&&<p role="alert" className="notice error">{error}</p>}
   {message&&<p role="status" className="notice success">{message}</p>}
   <button className="button" disabled={saving} onClick={save}>{saving?"Saving rates…":"Save my rates"}</button>
  </>}
 </section>;
}
