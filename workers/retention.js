export default {
  async scheduled(_controller, env, _ctx) {
    const response = await fetch(`${env.SUPABASE_URL}/functions/v1/print-cleanup`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env.SUPABASE_ANON_KEY}`,
        "apikey": env.SUPABASE_ANON_KEY,
        "x-print-cleanup-secret": env.PRINT_CLEANUP_SECRET,
        "Content-Type": "application/json"
      },
      body: "{}"
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Print retention cleanup failed with HTTP ${response.status}: ${detail.slice(0, 500)}`);
    }
    console.log("Print retention cleanup completed", await response.json());
  }
};
