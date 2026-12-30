"use client";

import { FormEvent, useState } from "react";
import { getSupabase, PRINT_CONTROL_URL } from "@/lib/supabase";

export default function PrinterRegistration({shopId}:{shopId:string}) {
  const [deviceName,setDeviceName]=useState("BABA'S CYBER CAFE PC");
  const [printerName,setPrinterName]=useState("Brother DCP-T226");
  const [connection,setConnection]=useState("usb");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [token,setToken]=useState("");

  async function register(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();setBusy(true);setError("");setToken("");
    try {
      const {data:{session}}=await getSupabase().auth.getSession();
      if(!session?.access_token) throw new Error("Please sign in again.");
      const response=await fetch(PRINT_CONTROL_URL,{
        method:"POST",
        headers:{"Content-Type":"application/json","Authorization":`Bearer ${session.access_token}`},
        body:JSON.stringify({action:"register-printer",shop_id:shopId,device_name:deviceName,printer_name:printerName,connection_type:connection,capabilities:{pdf:true,jpeg:true,png:true,duplex:true}})
      });
      const data=await response.json();
      if(!response.ok||!data.agent_token) throw new Error(data.error||"Printer registration failed.");
      setToken(data.agent_token);
    } catch(err) {setError(err instanceof Error?err.message:"Printer registration failed.");}
    finally {setBusy(false);}
  }

  return <div className="panel" style={{marginBottom:18}}>
    <h2>Register Windows print agent</h2>
    <p className="muted">Register the Windows PC connected to your local printer. The agent token is displayed only once. Save it directly on the shop PC.</p>
    <form onSubmit={register}>
      <div className="row-fields">
        <div className="field"><label htmlFor="device-name">Device name</label><input id="device-name" value={deviceName} maxLength={100} onChange={e=>setDeviceName(e.target.value)} required /></div>
        <div className="field"><label htmlFor="printer-name">Windows printer name</label><input id="printer-name" value={printerName} maxLength={160} onChange={e=>setPrinterName(e.target.value)} required /></div>
      </div>
      <div className="field"><label htmlFor="connection-type">Connection type</label><select id="connection-type" value={connection} onChange={e=>setConnection(e.target.value)}><option value="usb">USB</option><option value="wifi">Wi-Fi</option><option value="lan">LAN</option><option value="shared">Windows shared printer</option><option value="other">Other</option></select></div>
      {error&&<p role="alert" className="notice error">{error}</p>}
      <button className="button" disabled={busy}>{busy?"Registering…":"Register printer"}</button>
    </form>
    {token&&<div className="notice success" style={{marginTop:16}}>
      <strong>Printer registered. Copy this token now.</strong>
      <div className="field"><label htmlFor="agent-token">One-time agent token</label><input id="agent-token" value={token} readOnly onFocus={e=>e.currentTarget.select()} /></div>
      <button className="button secondary" onClick={()=>navigator.clipboard.writeText(token)}>Copy agent token</button>
      <p className="small">Do not send this token in email or WhatsApp. Put it only in the protected local agent configuration file on the Windows PC.</p>
    </div>}
  </div>;
}