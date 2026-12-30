import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { randomUUID } from "node:crypto";

function readConfig(source) {
  const config = {};
  for (const line of source.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const split = trimmed.indexOf("=");
    if (split < 1) continue;
    config[trimmed.slice(0, split).trim()] = trimmed.slice(split + 1).trim();
  }
  return config;
}

const configPath = process.env.PRINT_AGENT_CONFIG || join(process.cwd(), "agent", ".env");
const config = readConfig(await readFile(configPath, "utf8"));
const endpoint = config.PRINT_CONTROL_URL;
const token = config.AGENT_TOKEN;
const printerName = config.PRINTER_NAME;
const printEnginePath = config.PRINT_ENGINE_PATH;
const pollMs = Math.max(1500, Math.min(Number(config.POLL_INTERVAL_MS || 4000), 30000));

if (!endpoint || !token || token.length < 40 || !printerName || !printEnginePath) {
  throw new Error("Agent configuration is incomplete. Set PRINT_CONTROL_URL, AGENT_TOKEN, PRINTER_NAME and PRINT_ENGINE_PATH in the local agent .env file.");
}
if (!/^https:\/\//i.test(endpoint)) throw new Error("PRINT_CONTROL_URL must use HTTPS.");

async function callAgent(action, payload = {}) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-agent-token": token
    },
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
    const timeoutMs = Math.max(120000, Math.min(Number(process.env.PRINT_PROCESS_TIMEOUT_MS || 600000), 900000));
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
  try {
    const download = await fetch(job.download_url, { signal: AbortSignal.timeout(60000) });
    if (!download.ok) throw new Error(`Document download failed with HTTP ${download.status}.`);
    const bytes = new Uint8Array(await download.arrayBuffer());
    if (bytes.length < 1 || bytes.length > 20 * 1024 * 1024) throw new Error("Downloaded document size is invalid.");
    await writeFile(filePath, bytes, { flag: "wx" });

    const capabilities = job.printer_capabilities && typeof job.printer_capabilities === "object"
      ? job.printer_capabilities
      : {};
    const supportedPaperSizes = Array.isArray(capabilities.paper_sizes)
      ? capabilities.paper_sizes.map(value => String(value).toUpperCase())
      : ["A4"];
    const paper = String(job.paper_size || "A4").toUpperCase();
    if (!supportedPaperSizes.includes(paper)) {
      throw new Error(`This printer is not configured for ${paper} paper. Ask the shop owner to update printer capabilities.`);
    }
    if (job.color_mode === "color" && capabilities.color !== true) {
      throw new Error("Colour printing is not enabled for this printer. Ask the shop owner to verify its Windows driver settings.");
    }
    const duplexMode = ["manual", "automatic"].includes(String(capabilities.duplex_mode))
      ? String(capabilities.duplex_mode)
      : "none";
    if (job.sides === "duplex" && duplexMode === "none") {
      throw new Error("Two-sided printing is not enabled for this printer. The job was not printed; ask the shop to configure duplex in Printer Setup.");
    }

    const paperName = paper === "PHOTO" ? "10 x 15 cm" : paper;
    const settings = ["fit", `paper=${paperName}`];
    settings.push(job.color_mode === "color" ? "color" : "monochrome");
    settings.push(job.sides === "duplex" ? "duplexlong" : "simplex");
    const copies = Math.max(1, Math.min(Number(job.copies || 1), 20));
    if (copies > 1) settings.push(`${copies}x`, "collate");
    const args = ["--file", filePath, "--printer", printerName, "--paper", paperName, "--color", job.color_mode === "color" ? "color" : "mono", "--duplex", job.sides === "duplex" ? duplexMode : "none", "--copies", String(copies)];
    await runPrinter(args);
  } finally {
    await rm(folder, { recursive: true, force: true }).catch(() => {});
  }
}

let stopping = false;
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { stopping = true; });

console.log("BABA'S QR Print Agent started. The agent token will not be printed.");
while (!stopping) {
  try {
    const response = await callAgent("agent-poll");
    if (!response.job) {
      await delay(pollMs);
      continue;
    }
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
