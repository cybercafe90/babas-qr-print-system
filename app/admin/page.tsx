export default function AdminPage() {
  return <section className="panel" style={{maxWidth:700,margin:"0 auto"}}>
    <div className="eyebrow">Platform administration</div><h1 className="page-title">Admin console setup pending</h1>
    <p className="muted">The platform-admin role and its authorization policy must be verified before enabling this console. This route intentionally exposes no privileged operations until that check is complete.</p>
    <div className="notice">Security control: platform administration is not inferred from user email, user metadata, or a client-side flag.</div>
    <div className="actions"><a className="button secondary" href="/login">Staff sign in</a></div>
  </section>;
}