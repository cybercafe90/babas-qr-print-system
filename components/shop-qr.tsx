"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

export default function ShopQr({slug}:{slug:string}) {
  const [dataUrl,setDataUrl]=useState("");
  const [url,setUrl]=useState("");
  const [error,setError]=useState("");

  useEffect(()=>{
    const target=`${window.location.origin}/s/${encodeURIComponent(slug)}`;
    setUrl(target);
    QRCode.toDataURL(target,{width:320,margin:2,errorCorrectionLevel:"M",color:{dark:"#071a32",light:"#ffffff"}})
      .then(setDataUrl)
      .catch(()=>setError("QR code could not be generated."));
  },[slug]);

  return <div className="panel" style={{marginBottom:18}}>
    <h2>Customer QR code</h2>
    <p className="muted">Display this QR at your counter. Customers can scan it to upload print documents.</p>
    {error&&<p className="notice error">{error}</p>}
    {dataUrl&&<div style={{display:"flex",alignItems:"center",gap:18,flexWrap:"wrap"}}>
      <img src={dataUrl} alt={`QR code for shop ${slug}`} width="180" height="180" style={{border:"1px solid #e2e8f0",borderRadius:12}} />
      <div style={{minWidth:220,flex:1}}>
        <p style={{fontSize:13,wordBreak:"break-all"}}>{url}</p>
        <div className="actions">
          <button className="button secondary" onClick={()=>navigator.clipboard.writeText(url)}>Copy customer link</button>
          <a className="button" href={dataUrl} download={`${slug}-print-qr.png`}>Download QR PNG</a>
        </div>
      </div>
    </div>}
  </div>;
}