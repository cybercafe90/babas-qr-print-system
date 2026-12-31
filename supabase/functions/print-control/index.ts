import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { PDFDocument } from "https://esm.sh/pdf-lib@1.17.1";
import { parsePageSelection } from "../_shared/page-selection.ts";

const DEFAULT_ALLOWED_ORIGINS = ["https://print.babacybercafe.in"];
const allowedOrigins = new Set(
  (Deno.env.get("PRINT_ALLOWED_ORIGINS") || DEFAULT_ALLOWED_ORIGINS.join(","))
    .split(",").map(value => value.trim()).filter(Boolean)
);
const corsFor = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "null",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-agent-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const hex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
async function sha256(value: string) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
}
const url = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

async function authenticatedUser(req: Request) {
  const bearer = req.headers.get("Authorization") || "";
  if (!bearer.startsWith("Bearer ")) return null;
  const client = createClient(url, anonKey, {
    global: { headers: { Authorization: bearer } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser();
  return error || !data.user ? null : { user: data.user, client };
}

Deno.serve(async (req) => {
  const requestCors = corsFor(req.headers.get("Origin"));
  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { ...requestCors, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: requestCors });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "POST required" }), { status: 405, headers: { ...requestCors, "Content-Type": "application/json" } });
  const declaredLength = Number(req.headers.get("Content-Length") || 0);
  if (declaredLength > 64 * 1024) return new Response(JSON.stringify({ error: "Request metadata is too large" }), { status: 413, headers: { ...requestCors, "Content-Type": "application/json" } });
  try {
    const body = await req.json();
    const action = String(body.action || "");

    if (action === "create-job") {
      const ip = req.headers.get("cf-connecting-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
      const ipHash = await sha256(ip + serviceKey);
      const { data: withinLimit, error: rateError } = await admin.rpc("consume_print_upload_rate_limit", {
        p_ip_hash: ipHash, p_limit: 10, p_window_seconds: 3600
      });
      if (rateError) return json({ error: "Upload protection is temporarily unavailable. Please try again later." }, 503);
      if (withinLimit !== true) return json({ error: "Upload limit reached for this network. Please try again later." }, 429);
      const slug = String(body.shop_slug || "").toLowerCase();
      const filename = String(body.filename || "").trim();
      const mime = String(body.mime_type || "");
      const size = Number(body.file_size);
      const copies = Number(body.copies ?? 1);
      const pageRange = String(body.page_range ?? "all").trim().toLowerCase();
      const paper = String(body.paper_size || "A4");
      const color = String(body.color_mode || "bw");
      const sides = String(body.sides || "single");
      const customerName = String(body.customer_name || "").trim().slice(0, 100);
      const customerPhone = String(body.customer_phone || "").replace(/[^0-9+]/g, "").slice(0, 16);
      if (!/^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])?$/.test(slug)) return json({ error: "Invalid shop QR" }, 400);
      if (!filename || filename.length > 180 || !["application/pdf","image/jpeg","image/png"].includes(mime)) return json({ error: "Only PDF, JPG and PNG files are accepted" }, 400);
      if (!Number.isInteger(size) || size < 1 || size > 20 * 1024 * 1024) return json({ error: "File must be 20 MB or smaller" }, 400);
      if (!Number.isInteger(copies) || copies < 1 || copies > 20) return json({ error: "Invalid copy count" }, 400);
      if (pageRange.length > 160 || !/^(?:all|[1-9]\d*(?:-[1-9]\d*)?(?:\s*,\s*[1-9]\d*(?:-[1-9]\d*)?)*)$/.test(pageRange)) {
        return json({ error: "Use 'all' or page numbers such as 1-3,5." }, 400);
      }
      if (mime !== "application/pdf" && pageRange !== "all" && pageRange !== "1") {
        return json({ error: "Page selection is available only for PDF documents." }, 400);
      }
      if (!["A4","A3","A5","PHOTO"].includes(paper) || !["bw","color"].includes(color) || !["single","duplex"].includes(sides)) return json({ error: "Unsupported print options" }, 400);

      const { data: shop, error: shopError } = await admin.from("shops")
        .select("id,name,slug,is_active,upi_vpa,upi_payee_name").eq("slug", slug).eq("is_active", true).maybeSingle();
      if (shopError || !shop) return json({ error: "Shop QR is unavailable" }, 404);
      const { data: printer, error: printerError } = await admin.from("printer_devices")
        .select("id,capabilities,is_default,created_at,paired_at,last_seen_at").eq("shop_id", shop.id).eq("is_active", true)
        .order("is_default", { ascending: false }).order("created_at", { ascending: true }).limit(1).maybeSingle();
      if (printerError || !printer) return json({ error: "This shop's printer is not registered yet" }, 409);
      if (!printer.paired_at) return json({ error: "This shop's printer has not been paired with its Windows agent yet." }, 409);
      const lastHeartbeat = printer.last_seen_at ? Date.parse(printer.last_seen_at) : 0;
      const heartbeatAge = Date.now() - lastHeartbeat;
      if (!Number.isFinite(lastHeartbeat) || heartbeatAge > 90_000 || heartbeatAge < -30_000) {
        return json({ error: "This shop's printer is currently offline. Please try again shortly or contact the shop." }, 409);
      }
      const capabilities = printer.capabilities && typeof printer.capabilities === "object" ? printer.capabilities : {};
      const supportedPaperSizes = Array.isArray(capabilities.paper_sizes)
        ? capabilities.paper_sizes.map((value: unknown) => String(value).toUpperCase()) : [];
      if (!supportedPaperSizes.includes(paper)) return json({ error: "The shop printer does not support the selected paper size" }, 400);
      if (color === "color" && capabilities.color !== true) return json({ error: "Colour printing is not enabled by this shop" }, 400);
      if (sides === "duplex" && !["manual", "automatic"].includes(String(capabilities.duplex_mode))) {
        return json({ error: "Two-sided printing is not enabled by this shop" }, 400);
      }

      const { data: price, error: priceError } = await admin.from("print_prices")
        .select("price_paise").eq("shop_id", shop.id).eq("paper_size", paper)
        .eq("color_mode", color).eq("sides", sides).maybeSingle();
      if (priceError || !price) return json({ error: "This print option is not currently priced by the shop" }, 400);
      // Price is intentionally not finalized here. finalize-job verifies the uploaded
      // file's actual page count, then calculates the payable amount from shop pricing.
      const total = 0;

      const jobId = crypto.randomUUID();
      const statusRandom = new Uint8Array(32);
      crypto.getRandomValues(statusRandom);
      const statusToken = hex(statusRandom);
      const statusTokenHash = await sha256(statusToken);
      const ext = mime === "application/pdf" ? "pdf" : mime === "image/jpeg" ? "jpg" : "png";
      const storagePath = shop.id + "/" + jobId + "/document." + ext;
      const { data: upload, error: uploadError } = await admin.storage.from("print-documents").createSignedUploadUrl(storagePath, { upsert: false });
      if (uploadError || !upload) return json({ error: "Could not prepare secure document upload" }, 500);
      const { data: job, error: insertError } = await admin.from("print_jobs").insert({
        id: jobId, shop_id: shop.id, printer_device_id: printer.id, customer_name: customerName || null, customer_phone: customerPhone || null,
        customer_status_token_hash: statusTokenHash,
        original_filename: filename, storage_path: storagePath, mime_type: mime, page_count: null, copies,
        paper_size: paper, color_mode: color, sides, total_paise: total, status: "uploaded",
        print_options: { paper_size: paper, color_mode: color, sides, copies, requested_page_range: pageRange, claimed_file_size: size },
      }).select("id,shop_id,total_paise,status,created_at").single();
      if (insertError) {
        await admin.storage.from("print-documents").remove([storagePath]);
        return json({ error: "Could not create print job" }, 500);
      }
      return json({ shop: { name: shop.name, slug: shop.slug, upi_vpa: shop.upi_vpa, upi_payee_name: shop.upi_payee_name }, job, status_token: statusToken,
        upload: { path: storagePath, token: upload.token, signed_url: upload.signedUrl } }, 201);
    }

    if (action === "job-status") {
      const jobId = String(body.job_id || "");
      const statusToken = String(body.status_token || "");
      if (!/^[0-9a-f-]{36}$/i.test(jobId) || !/^[0-9a-f]{64}$/i.test(statusToken)) {
        return json({ error: "Invalid job reference or access token" }, 400);
      }
      const tokenHash = await sha256(statusToken);
      const { data: job, error } = await admin.from("print_jobs")
        .select("id,shop_id,total_paise,page_count,copies,status,created_at,updated_at,completed_at")
        .eq("id", jobId).eq("customer_status_token_hash", tokenHash).maybeSingle();
      if (error || !job) return json({ error: "Job not found" }, 404);
      return json({ job: { id: job.id, total_paise: job.total_paise, page_count: job.page_count,
        copies: job.copies, status: job.status, created_at: job.created_at,
        updated_at: job.updated_at, completed_at: job.completed_at } });
    }

    if (action === "finalize-job") {
      const jobId = String(body.job_id || "");
      const statusToken = String(body.status_token || "");
      if (!/^[0-9a-f-]{36}$/i.test(jobId) || !/^[0-9a-f]{64}$/i.test(statusToken)) {
        return json({ error: "Invalid job reference or access token" }, 400);
      }
      const tokenHash = await sha256(statusToken);
      const { data: job, error: jobError } = await admin.from("print_jobs")
        .select("id,shop_id,storage_path,mime_type,copies,paper_size,color_mode,sides,status,print_options")
        .eq("id", jobId).eq("customer_status_token_hash", tokenHash)
        .eq("status", "uploaded").maybeSingle();
      if (jobError || !job) return json({ error: "Uploaded job not found or already finalized" }, 404);
      const { data: file, error: fileError } = await admin.storage.from("print-documents").download(job.storage_path);
      if (fileError || !file) return json({ error: "Uploaded document could not be verified" }, 400);
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (bytes.length < 1 || bytes.length > 20 * 1024 * 1024) return json({ error: "Document size is invalid" }, 400);
      const starts = (signature: number[]) => signature.every((value, index) => bytes[index] === value);
      if (job.mime_type === "application/pdf" && new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") return json({ error: "File content does not match PDF type" }, 400);
      if (job.mime_type === "image/jpeg" && !starts([0xff, 0xd8, 0xff])) return json({ error: "File content does not match JPEG type" }, 400);
      if (job.mime_type === "image/png" && !starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return json({ error: "File content does not match PNG type" }, 400);
      let pages = 1;
      if (job.mime_type === "application/pdf") {
        try {
          const pdf = await PDFDocument.load(bytes, { ignoreEncryption: false });
          pages = pdf.getPageCount();
        } catch {
          return json({ error: "PDF is invalid, damaged, or password protected" }, 400);
        }
      }
      if (!Number.isInteger(pages) || pages < 1 || pages > 500) return json({ error: "PDF must contain between 1 and 500 pages" }, 400);
      let selectedPages: number[];
      try {
        selectedPages = parsePageSelection(job.print_options?.requested_page_range, pages);
      } catch (error) {
        const reason = error instanceof Error ? error.message : "Invalid page selection.";
        await admin.from("print_jobs").update({ status: "failed", updated_at: new Date().toISOString() })
          .eq("id", jobId).eq("status", "uploaded");
        await admin.storage.from("print-documents").remove([job.storage_path]);
        await admin.from("print_audit_log").insert({ shop_id: job.shop_id, job_id: jobId, action: "page_selection_rejected", details: { reason } });
        return json({ error: reason + " Please upload the document again with a valid page range." }, 400);
      }
      const selectedPageCount = selectedPages.length;
      const { data: price, error: priceError } = await admin.from("print_prices")
        .select("price_paise,pricing_basis").eq("shop_id", job.shop_id).eq("paper_size", job.paper_size)
        .eq("color_mode", job.color_mode).eq("sides", job.sides).maybeSingle();
      if (priceError || !price) return json({ error: "Shop pricing is unavailable for this option" }, 400);
      const billableUnits = price.pricing_basis === "per_sheet" ? Math.ceil(selectedPageCount / 2) : selectedPageCount;
      const total = Number(price.price_paise) * billableUnits * Number(job.copies);
      if (!Number.isSafeInteger(total) || total < 1 || total > 5000000) return json({ error: "Calculated amount is outside allowed limits" }, 400);
      const { data: updated, error: updateError } = await admin.from("print_jobs")
        .update({ page_count: pages, total_paise: total, status: "awaiting_payment", updated_at: new Date().toISOString(),
          print_options: { verified_page_count: pages, requested_page_range: job.print_options?.requested_page_range ?? "all", selected_pages: selectedPages, selected_page_count: selectedPageCount, paper_size: job.paper_size, color_mode: job.color_mode, sides: job.sides, copies: job.copies } })
        .eq("id", jobId).eq("status", "uploaded")
        .select("id,shop_id,total_paise,page_count,copies,status,created_at").maybeSingle();
      if (updateError || !updated) return json({ error: "Could not finalize print job" }, 500);
      return json({ job: { ...updated, selected_page_count: selectedPageCount } });
    }

    if (action === "submit-upi") {
      const jobId = String(body.job_id || "");
      const statusToken = String(body.status_token || "");
      const utr = String(body.utr || "").trim().toUpperCase();
      if (!/^[0-9a-f-]{36}$/i.test(jobId) || !/^[0-9a-f]{64}$/i.test(statusToken)) {
        return json({ error: "Invalid job reference or access token" }, 400);
      }
      if (!/^[A-Z0-9/-]{6,35}$/.test(utr)) return json({ error: "Enter a valid UPI transaction reference (UTR)." }, 400);
      const tokenHash = await sha256(statusToken);
      const { data: job, error: jobError } = await admin.from("print_jobs")
        .select("id,shop_id,total_paise,status,customer_status_token_hash")
        .eq("id", jobId).eq("customer_status_token_hash", tokenHash).maybeSingle();
      if (jobError || !job) return json({ error: "Job not found" }, 404);
      if (job.status !== "awaiting_payment" || !Number.isInteger(job.total_paise) || job.total_paise < 1) {
        return json({ error: "This job is not awaiting payment." }, 409);
      }
      const { data: duplicateUtr, error: duplicateError } = await admin.from("print_payments")
        .select("id").eq("utr", utr).limit(1).maybeSingle();
      if (duplicateError) return json({ error: "Could not verify this transaction reference." }, 503);
      if (duplicateUtr) return json({ error: "This UTR has already been submitted." }, 409);
      const { data: existing } = await admin.from("print_payments")
        .select("id,status").eq("job_id", jobId).maybeSingle();
      if (existing) return json({ error: "A payment has already been submitted for this job." }, 409);
      const { data: payment, error: paymentError } = await admin.from("print_payments").insert({
        shop_id: job.shop_id, job_id: job.id, amount_paise: job.total_paise,
        method: "upi_manual", status: "submitted", utr
      }).select("id,status,amount_paise,created_at").single();
      if (paymentError || !payment) return json({ error: "Could not submit UPI reference. Please contact the shop." }, 500);
      await admin.from("print_audit_log").insert({
        shop_id: job.shop_id, job_id: job.id, action: "upi_reference_submitted",
        details: { payment_id: payment.id }
      });
      return json({ payment: { id: payment.id, status: payment.status, amount_paise: payment.amount_paise } }, 201);
    }

    if (action === "agent-pair") {
      const ip = req.headers.get("cf-connecting-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
      const pairIpHash = await sha256("agent-pair:" + ip + serviceKey);
      const { data: withinPairLimit, error: pairLimitError } = await admin.rpc("consume_print_upload_rate_limit", {
        p_ip_hash: pairIpHash, p_limit: 20, p_window_seconds: 600
      });
      if (pairLimitError) return json({ error: "Pairing protection is temporarily unavailable. Try again later." }, 503);
      if (withinPairLimit !== true) return json({ error: "Too many pairing attempts. Wait 10 minutes and generate a fresh code." }, 429);
      const pairingCode = (req.headers.get("x-pairing-code") || "").trim().toLowerCase();
      const agentToken = (req.headers.get("x-agent-token") || "").trim().toLowerCase();
      const printerName = String(body.printer_name || "").trim();
      if (!/^[0-9a-f]{12}$/.test(pairingCode) || !/^[0-9a-f]{64}$/.test(agentToken) || !printerName || printerName.length > 160) {
        return json({ error: "Valid pairing code, device credential and printer name are required" }, 400);
      }
      const { data: printerId, error } = await admin.rpc("consume_printer_pairing_code", {
        p_code_hash: await sha256(pairingCode),
        p_agent_token_hash: await sha256(agentToken),
        p_printer_name: printerName,
      });
      if (error || !printerId) return json({ error: "Pairing code is invalid, expired, already used, or the printer name does not match." }, 401);
      await admin.from("print_audit_log").insert({
        shop_id: (await admin.from("printer_devices").select("shop_id").eq("id", printerId).single()).data?.shop_id,
        action: "printer_agent_paired",
        details: { printer_id: printerId },
      });
      return json({ paired: true, printer_id: printerId });
    }

    if (action === "register-printer" || action === "queue-manual" || action === "confirm-cash" || action === "verify-upi") {
      const auth = await authenticatedUser(req);
      if (!auth) return json({ error: "Authentication required" }, 401);
      const { user, client } = auth;

      if (action === "verify-upi") {
        const { data, error } = await client.rpc("verify_upi_payment", { p_payment_id: body.payment_id });
        if (error) return json({ error: error.message }, 400);
        return json({ data });
      }

      if (action === "queue-manual") {
        const { data, error } = await client.rpc("queue_manual_print", { p_job_id: body.job_id });
        if (error) return json({ error: error.message }, 400);
        return json({ data });
      }
      if (action === "confirm-cash") {
        const { data, error } = await client.rpc("confirm_cash_payment", { p_job_id: body.job_id });
        if (error) return json({ error: error.message }, 400);
        return json({ data });
      }

      const shopId = String(body.shop_id || "");
      const printerName = String(body.printer_name || "").trim();
      const deviceName = String(body.device_name || "").trim();
      const connection = ["usb", "wifi", "lan", "shared", "other"].includes(body.connection_type) ? body.connection_type : "other";
      if (!shopId || !printerName || !deviceName || printerName.length > 160 || deviceName.length > 100) return json({ error: "Valid shop, device and printer names are required" }, 400);
      const { data: membership, error: memberError } = await admin.from("shop_members")
        .select("role").eq("shop_id", shopId).eq("user_id", user.id).maybeSingle();
      if (memberError || !membership || !["owner", "admin"].includes(membership.role)) return json({ error: "Shop administrator permission required" }, 403);

      const { data: existingPrinter, error: existingError } = await admin.from("printer_devices")
        .select("id,is_active,is_default").eq("shop_id", shopId).eq("device_name", deviceName).maybeSingle();
      if (existingError) return json({ error: "Could not inspect the existing printer registration" }, 503);
      if (existingPrinter && !existingPrinter.is_active) {
        return json({ error: "This printer was disabled by the platform administrator. Contact support before reconnecting it." }, 409);
      }

      const pairingBytes = new Uint8Array(6); crypto.getRandomValues(pairingBytes);
      const pairingCode = hex(pairingBytes);
      const placeholder = new Uint8Array(32); crypto.getRandomValues(placeholder);
      const placeholderHash = await sha256("pending-pairing:" + pairingCode + ":" + hex(placeholder));
      const capabilities = body.capabilities && typeof body.capabilities === "object" ? body.capabilities : {};
      let printer: { id: string; device_name: string; printer_name: string; connection_type: string };
      const isNewPrinter = !existingPrinter;

      if (existingPrinter) {
        const { error: oldCodesError } = await admin.from("printer_pairing_codes")
          .delete().eq("printer_device_id", existingPrinter.id);
        if (oldCodesError) return json({ error: "Could not invalidate previous pairing codes. Try again." }, 503);

        const { data, error: updateError } = await admin.from("printer_devices")
          .update({
            printer_name: printerName,
            connection_type: connection,
            agent_token_hash: placeholderHash,
            paired_at: null,
            last_seen_at: null,
            capabilities,
          })
          .eq("id", existingPrinter.id)
          .eq("shop_id", shopId)
          .select("id,device_name,printer_name,connection_type")
          .single();
        if (updateError || !data) return json({ error: "Could not renew this printer's pairing. Try again." }, 503);
        printer = data;
      } else {
        const { data: existingDefault, error: defaultError } = await admin.from("printer_devices")
          .select("id").eq("shop_id", shopId).eq("is_default", true).maybeSingle();
        if (defaultError) return json({ error: "Could not inspect the shop's default printer" }, 503);
        const { data, error: insertError } = await admin.from("printer_devices").insert({
          shop_id: shopId, device_name: deviceName, printer_name: printerName, connection_type: connection,
          agent_token_hash: placeholderHash, is_active: true, is_default: !existingDefault,
          capabilities,
        }).select("id,device_name,printer_name,connection_type").single();
        if (insertError || !data) return json({ error: "Could not register printer. Check whether this Windows PC is already registered." }, 400);
        printer = data;
      }

      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
      const { error: pairingError } = await admin.from("printer_pairing_codes").insert({
        printer_device_id: printer.id,
        code_hash: await sha256(pairingCode),
        expected_printer_name: printerName,
        expires_at: expiresAt,
      });
      if (pairingError) {
        if (isNewPrinter) await admin.from("printer_devices").delete().eq("id", printer.id);
        return json({ error: "Could not create secure printer pairing code." }, 503);
      }
      await admin.from("print_audit_log").insert({
        shop_id: shopId, actor_user_id: user.id,
        action: isNewPrinter ? "printer_registered" : "printer_pairing_renewed",
        details: { printer_id: printer.id, connection_type: connection, pairing_expires_at: expiresAt },
      });
      return json({ printer, pairing_code: pairingCode, expires_at: expiresAt }, 201);
    }

    if (action === "agent-poll" || action === "agent-heartbeat" || action === "agent-complete" || action === "agent-fail") {
      const token = req.headers.get("x-agent-token") || "";
      if (token.length < 40 || token.length > 128) return json({ error: "Agent authentication required" }, 401);
      const tokenHash = await sha256(token);
      const { data: device, error: deviceError } = await admin.from("printer_devices")
        .select("id, shop_id, capabilities").eq("agent_token_hash", tokenHash).eq("is_active", true).maybeSingle();
      if (deviceError || !device) return json({ error: "Invalid or disabled printer agent" }, 401);

      if (action === "agent-heartbeat") {
        const { error: heartbeatError } = await admin.from("printer_devices")
          .update({ last_seen_at: new Date().toISOString() })
          .eq("id", device.id)
          .eq("is_active", true);
        if (heartbeatError) return json({ error: "Could not update printer heartbeat" }, 503);
        return json({ heartbeat: true });
      }

      if (action === "agent-poll") {
        await admin.from("printer_devices").update({ last_seen_at: new Date().toISOString() }).eq("id", device.id);
        const { data: job, error } = await admin.rpc("claim_next_print_job", { p_token_hash: tokenHash });
        if (error) return json({ error: error.message }, 400);
        if (!job) return json({ job: null });
        const { data: signed, error: signError } = await admin.storage.from("print-documents")
          .createSignedUrl(job.storage_path, 90, { download: job.original_filename });
        if (signError || !signed?.signedUrl) {
          await admin.from("print_jobs").update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", job.id).eq("printer_device_id", device.id);
          return json({ error: "Could not create document download URL" }, 500);
        }
        return json({ job: { ...job, download_url: signed.signedUrl, printer_capabilities: device.capabilities || {} } });
      }
      const jobId = String(body.job_id || "");
      const nextStatus = action === "agent-complete" ? "completed" : "failed";
      const update: Record<string, unknown> = { status: nextStatus, updated_at: new Date().toISOString() };
      if (nextStatus === "completed") update.completed_at = new Date().toISOString();
      const { data: changed, error: updateError } = await admin.from("print_jobs")
        .update(update).eq("id", jobId).eq("shop_id", device.shop_id).eq("printer_device_id", device.id).eq("status", "printing")
        .select("id,status").maybeSingle();
      if (updateError || !changed) return json({ error: "Job not found or not assigned to this printer" }, 404);
      await admin.from("print_audit_log").insert({
        shop_id: device.shop_id, job_id: jobId, action: nextStatus === "completed" ? "print_completed" : "print_failed",
        details: { printer_id: device.id, error: action === "agent-fail" ? String(body.error || "Printer error").slice(0, 500) : null },
      });
      return json({ job: changed });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Unexpected server error" }, 500);
  }
});