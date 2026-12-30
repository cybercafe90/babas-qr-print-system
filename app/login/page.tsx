"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  async function submit(e:FormEvent) {
    e.preventDefault();setBusy(true);setError("");
    try {
      const {error}=await getSupabase().auth.signInWithPassword({email:email.trim(),password});
      if(error) throw error;
      router.replace("/shop");router.refresh();
    } catch(err) {setError(err instanceof Error?err.message:"Sign in failed.");}
    finally {setBusy(false);}
  }
  return <section className="panel" style={{maxWidth:480,margin:"0 auto"}}>
    <div className="eyebrow">Authorized shop staff</div><h1 className="page-title">Shop sign in</h1>
    <p className="muted">Sign in with the account invited by your shop administrator. Public registration is disabled.</p>
    <form onSubmit={submit}>
      <div className="field"><label htmlFor="email">Email</label><input id="email" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} /></div>
      <div className="field"><label htmlFor="password">Password</label><input id="password" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} /></div>
      {error&&<p className="notice error" role="alert">{error}</p>}
      <button className="button" disabled={busy}>{busy?"Signing in…":"Sign in securely"}</button>
    </form>
  </section>;
}