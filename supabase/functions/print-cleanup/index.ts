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
  let deleted = 0, cancelled = 0, skippedPrinting = 0, failed = 0, stalePrintJobsFailed = 0;
  for (const shop of shops || []) {
    const hours = Math.max(1, Math.min(Number(shop.document_retention_hours || 24), 168));
    const cutoff = new Date(now.getTime() - hours * 60 * 60 * 1000).toISOString();
    // A live heartbeat is maintained separately while the Windows engine is printing.
    // If a job is still marked printing after five minutes with no device heartbeat,
    // mark it failed so retention can eventually remove its private document.
    const staleCutoff = new Date(now.getTime() - 15 * 60 * 1000).toISOString();
    const heartbeatCutoffMs = now.getTime() - 5 * 60 * 1000;
    const { data: staleCandidates, error: staleQueryError } = await admin.from("print_jobs")
      .select("id,printer_device_id").eq("shop_id", shop.id).eq("status", "printing")
      .lt("updated_at", staleCutoff).order("updated_at", { ascending: true }).limit(100);
    if (staleQueryError) {
      failed++;
    } else if (staleCandidates?.length) {
      const printerIds = [...new Set(staleCandidates.map((job) => job.printer_device_id).filter(Boolean))];
      let printerRows: { id: string; last_seen_at: string | null }[] = [];
      let printerLookupOk = true;
      if (printerIds.length) {
        const { data, error: printerQueryError } = await admin.from("printer_devices")
          .select("id,last_seen_at").in("id", printerIds);
        if (printerQueryError) { failed++; printerLookupOk = false; }
        else printerRows = data || [];
      }
      const heartbeatByPrinter = new Map(printerRows.map((printer) => [printer.id, printer.last_seen_at]));
      const abandoned = printerLookupOk ? staleCandidates.filter((job) => {
        const lastSeen = job.printer_device_id ? heartbeatByPrinter.get(job.printer_device_id) : null;
        const seenAt = lastSeen ? Date.parse(lastSeen) : 0;
        return !Number.isFinite(seenAt) || seenAt < heartbeatCutoffMs;
      }) : [];
      if (abandoned.length) {
        const abandonedIds = abandoned.map((job) => job.id);
        const { error: abandonedError } = await admin.from("print_jobs")
          .update({ status: "failed", updated_at: now.toISOString() }).in("id", abandonedIds).eq("status", "printing");
        if (abandonedError) failed++;
        else {
          stalePrintJobsFailed += abandonedIds.length;
          const rows = abandoned.map((job) => ({
            shop_id: shop.id, job_id: job.id, action: "print_job_failed_agent_timeout",
            details: { heartbeat_timeout_seconds: 300, claim_timeout_seconds: 900 },
          }));
          const { error: auditError } = await admin.from("print_audit_log").insert(rows);
          if (auditError) failed++;
        }
      }
    }

    // Exclude active printing jobs before applying the batch limit so they cannot starve cleanup.
    const { data: jobs, error: jobError } = await admin.from("print_jobs")
      .select("id,storage_path,status").eq("shop_id", shop.id)
      .is("document_deleted_at", null).lt("created_at", cutoff).neq("status", "printing")
      .order("created_at", { ascending: true }).limit(100);
    if (jobError) { failed++; continue; }
    if (!jobs?.length) continue;

    const safeJobs = jobs;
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
    jobs_skipped_while_printing: skippedPrinting, stale_print_jobs_failed: stalePrintJobsFailed, batches_failed: failed, completed_at: now.toISOString() });
});
