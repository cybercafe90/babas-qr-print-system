# Windows print agent setup (pilot draft)

This agent runs on the Windows 11 shop PC connected to the Brother DCP-T226 by USB. It polls the dedicated Supabase Edge Function, downloads a claimed job through its short-lived signed URL, submits the file to SumatraPDF, reports success/failure, and deletes its temporary download.

## Prerequisites

- Windows 10/11 with the Brother DCP-T226 driver installed and the printer tested from Windows.
- Node.js 20 LTS or later.
- SumatraPDF installed locally. Record the exact path to `SumatraPDF.exe`.
- A printer device registered by an authorized shop owner/admin. The one-time agent token must be copied directly to the shop PC.

## Configure

1. Copy `agent/.env.example` to `agent/.env`.
2. Set the exact printer name as it appears in Windows Printers & scanners.
3. Set the one-time `AGENT_TOKEN` and local SumatraPDF path.
4. Restrict the `agent/.env` file to the Windows account that runs the agent. Never email or commit the token.
5. Start with `node agent/windows-agent.mjs`.

## Important pilot limitations

- A successful SumatraPDF process exit means the document was submitted to the Windows print utility; it does not prove paper physically emerged from the printer.
- The first pilot must test black-and-white, colour, single-sided, duplex, multiple copies, printer-offline behaviour, and recovery after a PC restart.
- Duplex and colour selection must be validated against the exact Brother driver and printer capabilities before enabling automatic mode.
- The agent currently supports PDF/JPG/PNG through SumatraPDF and uses a 120-second print-process timeout.
- Do not use this agent with untrusted Windows accounts or a shared PC until its local service permissions and file ACLs have been reviewed.
