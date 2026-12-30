export default function HomePage() {
  return (
    <>
      <section className="hero">
        <div className="eyebrow">Fast · Secure · Paper-ready</div>
        <h1>Print documents without waiting in a queue.</h1>
        <p>Scan your shop's QR code, upload a PDF or image, choose print settings, and follow your job status from your phone.</p>
        <div className="actions">
          <a className="button" href="/s/babas-cyber-cafe">Start a print request</a>
          <a className="button secondary" href="/track">Track an existing job</a>
        </div>
      </section>
      <section className="grid" aria-label="How printing works">
        <article className="panel feature"><h2>1. Scan and upload</h2><p>Use the unique QR code displayed by the shop. Supported formats are PDF, JPG and PNG.</p></article>
        <article className="panel feature"><h2>2. Choose settings</h2><p>Select paper size, black-and-white or colour, single or duplex, and copies. The shop's configured price is calculated by the server.</p></article>
        <article className="panel feature"><h2>3. Pay and collect</h2><p>Follow the shop's payment instructions and watch your print job status update.</p></article>
      </section>
      <div className="spacer" />
      <section className="notice">Pilot project: BABA'S CYBER CAFE. Customer payments use cash or manually verified UPI. Existing Razorpay credentials are not used for customer print orders.</section>
    </>
  );
}