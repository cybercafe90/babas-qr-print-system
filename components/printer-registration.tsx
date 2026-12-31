"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { getSupabase, PRINT_CONTROL_URL } from "@/lib/supabase";

type Printer = {
  id: string;
  device_name: string;
  printer_name: string;
  is_active: boolean;
  last_seen_at: string | null;
  paired_at: string | null;
  created_at: string;
};

export default function PrinterRegistration({shopId}:{shopId:string}) {
  const [deviceName,setDeviceName]=useState("BABA'S CYBER CAFE PC");
  const [printerName,setPrinterName]=useState("Brother DCP-T226");
  const [connection,setConnection]=useState("usb");
  const [supportsColor,setSupportsColor]=useState(true);
  const [duplexMode,setDuplexMode]=useState("manual");
  const [supportsA4,setSupportsA4]=useState(true);
  const [supportsA5,setSupportsA5]=useState(false);
  const [supportsA3,setSupportsA3]=useState(false);
  const [supportsPhoto,setSupportsPhoto]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [pairingCode,setPairingCode]=useState("");
  const [expiresAt,setExpiresAt]=useState("");
  const [printers,setPrinters]=useState<Printer[]>([]);
  const [refreshing,setRefreshing]=useState(false);

  const loadPrinters=useCallback(async()=>{
    setRefreshing(true);
    try {
      const {data,error}=await getSupabase().from("printer_devices")
        .select("id,device_name,printer_name,is_active,last_seen_at,paired_at,created_at")
        .eq("shop_id",shopId).order("created_at",{ascending:false}).limit(20);
      if(error) throw error;
      setPrinters((data??[]) as Printer[]);
    } catch(err) {
      setError(err instanceof Error?err.message:"Could not load printer status.");
    } finally {setRefreshing(false);}
  },[shopId]);

  useEffect(()=>{void loadPrinters();const timer=window.setInterval(()=>void loadPrinters(),15000);return()=>window.clearInterval(timer);},[loadPrinters]);

  async function register(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();setBusy(true);setError("");setPairingCode("");setExpiresAt("");
    try {
      if(!supportsA4&&!supportsA5&&!supportsA3&&!supportsPhoto) throw new Error("Select at least one paper size.");
      const {data:{session}}=await getSupabase().auth.getSession();
      if(!session?.access_token) throw new Error("Please sign in again.");
      const response=await fetch(PRINT_CONTROL_URL,{
        method:"POST",
        headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},
        body:JSON.stringify({
          action:"register-printer",shop_id:shopId,device_name:deviceName,printer_name:printerName,connection_type:connection,
          capabilities:{
            pdf:true,jpeg:true,png:true,color:supportsColor,duplex_mode:duplexMode,
            paper_sizes:[supportsA4&&"A4",supportsA5&&"A5",supportsA3&&"A3",supportsPhoto&&"PHOTO"].filter(Boolean),
            fit_to_page:true,orientation:["portrait","landscape"],print_quality:["draft","normal","high"],
            verified_by_shop_owner:true
          }
        })
      });
      const data=await response.json();
      if(!response.ok||!data.pairing_code) throw new Error(data.error||"Printer registration failed.");
      setPairingCode(String(data.pairing_code));
      setExpiresAt(String(data.expires_at||""));
      await loadPrinters();
    } catch(err) {setError(err instanceof Error?err.message:"Printer registration failed.");}
    finally {setBusy(false);}
  }

  const connected=(lastSeen:string|null)=>!!lastSeen&&Date.now()-new Date(lastSeen).getTime()>=0&&Date.now()-new Date(lastSeen).getTime()<90000;
  const agentStatus=(printer:Printer)=>!printer.paired_at?"Pairing required":connected(printer.last_seen_at)?"Agent connected":!printer.last_seen_at?"Paired · start the Windows agent":"Agent offline";

  return <div className="panel" style={{marginBottom:18}}>
    <h2>Printer setup & connection</h2>
    <p className="muted">Register your printer here. The website creates a one-time pairing code; the Windows agent receives its secure device credential automatically. No Supabase URL or permanent token is entered by staff. Customer uploads are accepted only while the paired Windows agent is online. If the pairing code expires, submit the same PC and printer details again to renew it without creating a duplicate printer.</p>
    <form onSubmit={register}>
      <div className="row-fields">
        <div className="field"><label htmlFor="device-name">Windows PC name</label><input id="device-name" value={deviceName} maxLength={100} onChange={e=>setDeviceName(e.target.value)} required /></div>
        <div className="field"><label htmlFor="printer-name">Installed printer name (must match Windows)</label><input id="printer-name" value={printerName} maxLength={160} onChange={e=>setPrinterName(e.target.value)} required /></div>
      </div>
      <div className="field"><label htmlFor="connection-type">Printer connection</label><select id="connection-type" value={connection} onChange={e=>setConnection(e.target.value)}><option value="usb">USB cable</option><option value="wifi">Wi-Fi</option><option value="lan">LAN cable</option><option value="shared">Windows shared printer</option><option value="other">Other</option></select></div>
      <h3>Features verified in Windows</h3>
      <div className="field"><label><input type="checkbox" checked={supportsColor} onChange={e=>setSupportsColor(e.target.checked)} /> Colour printing is supported</label></div>
      <div className="field"><label htmlFor="duplex-mode">Two-sided printing</label><select id="duplex-mode" value={duplexMode} onChange={e=>setDuplexMode(e.target.value)}><option value="none">Not available</option><option value="manual">Manual duplex · driver prompts for paper reload</option><option value="automatic">Automatic duplex · printer turns paper itself</option></select><span className="small">Brother DCP-T226 uses manual two-sided printing, not automatic duplex. Confirm the driver setting before enabling duplex jobs.</span></div>
      <p className="small">Print quality and media type are controlled by the installed Windows printer driver. For normal documents, set Brother Printing Preferences to Plain Paper / Normal.</p>
      <h3>Paper sizes loaded / supported</h3><p className="small">A4 is enabled by default for the pilot. Enable A5 or photo media only after testing those paper feeds on this printer.</p>
      <div className="row-fields">
        <div className="field"><label><input type="checkbox" checked={supportsA4} onChange={e=>setSupportsA4(e.target.checked)} /> A4</label></div>
        <div className="field"><label><input type="checkbox" checked={supportsA5} onChange={e=>setSupportsA5(e.target.checked)} /> A5</label></div>
        <div className="field"><label><input type="checkbox" checked={supportsA3} onChange={e=>setSupportsA3(e.target.checked)} /> A3</label></div>
        <div className="field"><label><input type="checkbox" checked={supportsPhoto} onChange={e=>setSupportsPhoto(e.target.checked)} /> Photo paper</label></div>
      </div>
      {error&&<p role="alert" className="notice error">{error}</p>}
      <button className="button" disabled={busy}>{busy?"Creating secure pairing…":"Register printer & generate pairing code"}</button>
    </form>
    {pairingCode&&<div className="notice success" style={{marginTop:16}}>
      <strong>One-time pairing code</strong>
      <p style={{fontSize:26,fontWeight:800,letterSpacing:4,margin:"10px 0"}}>{pairingCode.toUpperCase()}</p>
      <p className="small">Enter this code in the Windows installer on the shop PC and select the exact printer name shown above. The code expires {expiresAt?new Date(expiresAt).toLocaleTimeString("en-IN"):"in 10 minutes"} and can be used once.</p>
      <button type="button" className="button secondary" onClick={()=>navigator.clipboard.writeText(pairingCode)}>Copy pairing code</button>
    </div>}
    <div style={{marginTop:20}}>
      <div className="actions"><h3 style={{marginRight:"auto"}}>Registered printers</h3><button type="button" className="button secondary" disabled={refreshing} onClick={()=>void loadPrinters()}>{refreshing?"Refreshing…":"Refresh status"}</button></div>
      {printers.length===0?<p className="muted">No printers registered yet.</p>:printers.map(printer=><div key={printer.id} style={{padding:"12px 0",borderTop:"1px solid #e5ebf2"}}>
        <strong>{printer.printer_name}</strong><div className="small">{printer.device_name} · {printer.is_active?"Enabled":"Disabled"} · {agentStatus(printer)}</div>
        <div className="small">{printer.last_seen_at?"Last seen: "+new Date(printer.last_seen_at).toLocaleString("en-IN"):"Not connected yet"}</div>
      </div>)}
    </div>
  </div>;
}
