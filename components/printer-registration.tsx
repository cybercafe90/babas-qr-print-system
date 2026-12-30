"use client";

import { FormEvent, useState } from "react";
import { getSupabase, PRINT_CONTROL_URL } from "@/lib/supabase";

export default function PrinterRegistration({shopId}:{shopId:string}) {
  const [deviceName,setDeviceName]=useState("BABA'S CYBER CAFE PC");
  const [printerName,setPrinterName]=useState("Brother DCP-T226");
  const [connection,setConnection]=useState("usb");
  const [supportsColor,setSupportsColor]=useState(true);
  const [duplexMode,setDuplexMode]=useState("manual");
  const [supportsA4,setSupportsA4]=useState(true);
  const [supportsA5,setSupportsA5]=useState(true);
  const [supportsA3,setSupportsA3]=useState(false);
  const [supportsPhoto,setSupportsPhoto]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [token,setToken]=useState("");

  async function register(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();setBusy(true);setError("");setToken("");
    try {
      if(!supportsA4&&!supportsA5&&!supportsA3&&!supportsPhoto) throw new Error("Select at least one paper size.");
      const {data:{session}}=await getSupabase().auth.getSession();
      if(!session?.access_token) throw new Error("Please sign in again.");
      const response=await fetch(PRINT_CONTROL_URL,{
        method:"POST",
        headers:{"Content-Type":"application/json","Authorization":`Bearer ${session.access_token}`},
        body:JSON.stringify({
          action:"register-printer",shop_id:shopId,device_name:deviceName,printer_name:printerName,connection_type:connection,
          capabilities:{
            pdf:true,jpeg:true,png:true,
            color:supportsColor,
            duplex_mode:duplexMode,
            paper_sizes:[supportsA4&&"A4",supportsA5&&"A5",supportsA3&&"A3",supportsPhoto&&"PHOTO"].filter(Boolean),
            fit_to_page:true,
            orientation:["portrait","landscape"],
            print_quality:["draft","normal","high"],
            verified_by_shop_owner:true
          }
        })
      });
      const data=await response.json();
      if(!response.ok||!data.agent_token) throw new Error(data.error||"Printer registration failed.");
      setToken(data.agent_token);
    } catch(err) {setError(err instanceof Error?err.message:"Printer registration failed.");}
    finally {setBusy(false);}
  }

  return <div className="panel" style={{marginBottom:18}}>
    <h2>Printer setup & capabilities</h2>
    <p className="muted">Enter the exact Windows printer name and select only features you have tested in Windows printer preferences. These settings prevent unsupported jobs from being sent silently.</p>
    <form onSubmit={register}>
      <div className="row-fields">
        <div className="field"><label htmlFor="device-name">Windows PC name</label><input id="device-name" value={deviceName} maxLength={100} onChange={e=>setDeviceName(e.target.value)} required /></div>
        <div className="field"><label htmlFor="printer-name">Installed printer name</label><input id="printer-name" value={printerName} maxLength={160} onChange={e=>setPrinterName(e.target.value)} required /></div>
      </div>
      <div className="field"><label htmlFor="connection-type">Printer connection</label><select id="connection-type" value={connection} onChange={e=>setConnection(e.target.value)}><option value="usb">USB cable</option><option value="wifi">Wi-Fi</option><option value="lan">LAN cable</option><option value="shared">Windows shared printer</option><option value="other">Other</option></select></div>
      <h3>Features verified in Windows</h3>
      <div className="field"><label><input type="checkbox" checked={supportsColor} onChange={e=>setSupportsColor(e.target.checked)} /> Colour printing is supported</label></div>
      <div className="field"><label htmlFor="duplex-mode">Two-sided printing</label><select id="duplex-mode" value={duplexMode} onChange={e=>setDuplexMode(e.target.value)}><option value="none">Not available</option><option value="manual">Manual duplex · driver prompts for paper reload (Brother DCP-T226)</option><option value="automatic">Automatic duplex · printer turns paper itself</option></select><span className="small">Brother DCP-T226 supports manual two-sided printing, not automatic duplex. Confirm the Brother full printer driver and manual 2-sided option before accepting duplex jobs.</span></div>
      <p className="small">Print quality and media type are controlled by the installed Windows printer driver. For normal documents, set Brother Printing Preferences to Plain Paper / Normal. For photo paper, select the matching photo media type in the driver.</p>\n      <h3>Paper sizes loaded / supported</h3>
      <div className="row-fields">
        <div className="field"><label><input type="checkbox" checked={supportsA4} onChange={e=>setSupportsA4(e.target.checked)} /> A4</label></div>
        <div className="field"><label><input type="checkbox" checked={supportsA5} onChange={e=>setSupportsA5(e.target.checked)} /> A5</label></div>
        <div className="field"><label><input type="checkbox" checked={supportsA3} onChange={e=>setSupportsA3(e.target.checked)} /> A3</label></div>
        <div className="field"><label><input type="checkbox" checked={supportsPhoto} onChange={e=>setSupportsPhoto(e.target.checked)} /> Photo paper</label></div>
      </div>
      {error&&<p role="alert" className="notice error">{error}</p>}
      <button className="button" disabled={busy}>{busy?"Registering printer…":"Save printer setup & register agent"}</button>
    </form>
    {token&&<div className="notice success" style={{marginTop:16}}>
      <strong>Printer registered. Copy this token now.</strong>
      <div className="field"><label htmlFor="agent-token">One-time agent token</label><input id="agent-token" value={token} readOnly onFocus={e=>e.currentTarget.select()} /></div>
      <button className="button secondary" onClick={()=>navigator.clipboard.writeText(token)}>Copy agent token</button>
      <p className="small">Save it only in the protected local agent configuration on the Windows PC. It will not be shown again.</p>
    </div>}
  </div>;
}