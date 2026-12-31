import { spawn, spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { randomUUID } from "node:crypto";

const configPath = process.env.PRINT_AGENT_CONFIG || join(process.env.LOCALAPPDATA || process.cwd(), "BabaPrint", "agent.json");
const config = JSON.parse(await readFile(configPath, "utf8"));
const endpoint = "https://fmiqysvprfjasdonvvlh.supabase.co/functions/v1/print-control";
const printerName = String(config.printerName || "");
const printEnginePath = String(config.printEnginePath || join(process.cwd(), "BabaPrintEngine.exe"));
const pollMs = Math.max(1500, Math.min(Number(config.pollIntervalMs || 15000), 60000));
const encryptedToken = String(config.encryptedToken || "");

function decryptToken(value) {
  const script = "$s=ConvertTo-SecureString -String $env:BABA_ENCRYPTED_TOKEN; $p=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($s); try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($p) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p) }";
  const result = spawnSync("powershell.exe", ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", script], {
    encoding: "utf8",
    windowsHide: true,
    env: { ...process.env, BABA_ENCRYPTED_TOKEN: value }
  });
  if (result.status !== 0 || !result.stdout.trim()) throw new Error("Could not unlock the Windows-protected printer token. Run Configure BABA Print again as this Windows user.");
  return result.stdout.trim();
}

const token = decryptToken(encryptedToken);
if (!/^https:\/\//i.test(endpoint) || token.length < 40 || !printerName || !printEnginePath) {
  throw new Error("BABA Print configuration is incomplete. Run Configure BABA Print from the Start menu.");
}

async function callAgent(action, payload = {}) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-agent-token": token },
    body: JSON.stringify({ action, ...payload }),
    signal: AbortSignal.timeout(30000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Agent request failed with HTTP ${response.status}`);
  return data;
}

function runPrinter(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(printEnginePath, args, { windowsHide: true, shell: false, stdio: "ignore" });
    const timeoutMs = Math.max(120000, Math.min(Number(config.printProcessTimeoutMs || 600000), 900000));
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error("Printer process timed out after " + Math.round(timeoutMs / 1000) + " seconds."));
    }, timeoutMs);
    child.once("error", error => { clearTimeout(timeout); reject(error); });
    child.once("exit", code => {
      clearTimeout(timeout);
      if (code === 0) resolve();
      else reject(new Error(`BABA print engine exited with code ${code ?? "unknown"}.`));
    });
  });
}

async function processJob(job) {
  if (!job?.id || !job.download_url) throw new Error("The claimed job did not include a valid download URL.");
  const mime = String(job.mime_type || "");
  const ext = mime === "application/pdf" ? ".pdf" : mime === "image/jpeg" ? ".jpg" : mime === "image/png" ? ".png" : "";
  if (!ext) throw new Error("Unsupported document type returned by server.");
  const folder = await mkdtemp(join(tmpdir(), "baba-print-"));
  const filePath = join(folder, `${randomUUID()}${ext}`);
  let heartbeatBusy = false;
  const heartbeatTimer = setInterval(() => {
    if (heartbeatBusy) return;
    heartbeatBusy = true;
    void callAgent("agent-heartbeat")
      .catch(error => console.error("Printer heartbeat failed:", error instanceof Error ? error.message : "Unknown error"))
      .finally(() => { heartbeatBusy = false; });
  }, pollMs);
  try {
    const download = await fetch(job.download_url, { signal: AbortSignal.timeout(60000) });
    if (!download.ok) throw new Error(`Document download failed with HTTP ${download.status}.`);
    const bytes = new Uint8Array(await download.arrayBuffer());
    if (bytes.length < 1 || bytes.length > 20 * 1024 * 1024) throw new Error("Downloaded document size is invalid.");
    await writeFile(filePath, bytes, { flag: "wx" });

    const capabilities = job.printer_capabilities && typeof job.printer_capabilities === "object" ? job.printer_capabilities : {};
    const supportedPaperSizes = Array.isArray(capabilities.paper_sizes) ? capabilities.paper_sizes.map(value => String(value).toUpperCase()) : ["A4"];
    const paper = String(job.paper_size || "A4").toUpperCase();
    if (!supportedPaperSizes.includes(paper)) throw new Error(`This printer is not configured for ${paper} paper. Update Printer Setup.`);
    if (job.color_mode === "color" && capabilities.color !== true) throw new Error("Colour printing is not enabled for this printer.");
    const duplexMode = ["manual", "automatic"].includes(String(capabilities.duplex_mode)) ? String(capabilities.duplex_mode) : "none";
    if (job.sides === "duplex" && duplexMode === "none") throw new Error("Two-sided printing is not enabled for this printer.");
    const copies = Number(job.copies || 1);
    if (!Number.isInteger(copies) || copies < 1 || copies > 20) throw new Error("The server returned an invalid copy count.");
    const printOptions = job.print_options && typeof job.print_options === "object" ? job.print_options : {};
    const selectedPages = Array.isArray(printOptions.selected_pages) ? printOptions.selected_pages.map(Number) : [];
    if (selectedPages.some(page => !Number.isInteger(page) || page < 1 || page > 500)) {
      throw new Error("The server returned an invalid PDF page selection.");
    }
    const pageSelection = selectedPages.length ? selectedPages.join(",") : "all";
    const args = ["--file", filePath, "--printer", printerName, "--paper", paper, "--color",
      job.color_mode === "color" ? "color" : "mono", "--duplex",
      job.sides === "duplex" ? duplexMode : "none", "--copies", String(copies), "--pages", pageSelection];
    await runPrinter(args);
  } finally {
    clearInterval(heartbeatTimer);
    await rm(folder, { recursive: true, force: true }).catch(() => {});
  }
}

let stopping = false;
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { stopping = true; });
console.log("BABA'S QR Print Agent started. The printer token is protected by Windows DPAPI.");
while (!stopping) {
  try {
    const response = await callAgent("agent-poll");
    if (!response.job) { await delay(pollMs); continue; }
    const job = response.job;
    console.log(`Claimed print job ${job.id}.`);
    try {
      await processJob(job);
      await callAgent("agent-complete", { job_id: job.id });
      console.log(`Print job ${job.id} was submitted to the Windows print engine.`);
    } catch (error) {
      const reason = error instanceof Error ? error.message.slice(0, 500) : "Unknown local print error";
      await callAgent("agent-fail", { job_id: job.id, error: reason }).catch(() => {});
      console.error(`Print job ${job.id} failed: ${reason}`);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Agent polling error");
    await delay(Math.min(pollMs * 2, 30000));
  }
}
console.log("BABA'S QR Print Agent stopped.");
