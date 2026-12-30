import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const url = Deno.env.get("SUPABASE_URL");
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!url || !serviceKey) throw new Error("Required Supabase environment is not configured.");

const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST required" }, 405);
  const supplied = req.headers.get("x-print-cleanup-secret") || "";
  const { data: authorized, error: authError } = await admin.rpc("verify_print_cleanup_secret", { p_secret: supplied });
  if (authError || authorized !== true) return json({ error: "Unauthorized" }, 401);

  const { data: shops, error: shopError } = await admin.from("shops").select("id,document_retention_hours");
  if (shopError) return json({ error: "Could not load shop retention settings." }, 500);

  const now = new Date();
  let deleted = 0, cancelled = 0, skippedPrinting = 0, failed = 0;
  for (const shop of shops || []) {
    const hours = Math.max(1, Math.min(Number(shop.document_retention_hours || 24), 168));
    const cutoff = new Date(now.getTime() - hours * 60 * 60 * 1000).toISOString();
    const { data: jobs, error: jobError } = await admin.from("print_jobs")
      .select("id,storage_path,status").eq("shop_id", shop.id)
      .is("document_deleted_at", null).lt("created_at", cutoff)
      .order("created_at", { ascending: true }).limit(100);
    if (jobError) { failed++; continue; }
    if (!jobs?.length) continue;

    // Do not remove a document while its printer agent may still be processing it.
    const safeJobs = jobs.filter((job) => job.status !== "printing");
    skippedPrinting += jobs.length - safeJobs.length;
    if (!safeJobs.length) continue;

    const paths = safeJobs.map((job) => job.storage_path).filter(Boolean);
    if (paths.length) {
      const { error: storageError } = await admin.storage.from("print-documents").remove(paths);
      if (storageError) { failed++; continue; }
    }
    const ids = safeJobs.map((job) => job.id);
    const activeIds = safeJobs.filter((job) => !["completed","failed","cancelled","refunded"].includes(job.status)).map((job) => job.id);
    if (activeIds.length) {
      const { error: cancelError } = await admin.from("print_jobs")
        .update({ status: "cancelled", updated_at: now.toISOString() }).in("id", activeIds);
      if (cancelError) { failed++; continue; }
      cancelled += activeIds.length;
    }
    const { error: markError } = await admin.from("print_jobs")
      .update({ document_deleted_at: now.toISOString(), updated_at: now.toISOString() }).in("id", ids);
    if (markError) { failed++; continue; }

    const auditRows = safeJobs.map((job) => ({
      shop_id: shop.id, job_id: job.id, action: "document_retention_cleanup",
      details: { previous_status: job.status, retention_hours: hours },
    }));
    const { error: auditError } = await admin.from("print_audit_log").insert(auditRows);
    if (auditError) failed++; else deleted += safeJobs.length;
  }
  return json({ shops_scanned: shops?.length || 0, documents_deleted: deleted, jobs_cancelled: cancelled,
    jobs_skipped_while_printing: skippedPrinting, batches_failed: failed, completed_at: now.toISOString() });
});
