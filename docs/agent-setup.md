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
- The first pilot must test black-and-white, colour, single-sided, driver-managed manual duplex, multiple copies, printer-offline behaviour, and recovery after a PC restart.
- Brother DCP-T226 supports manual two-sided printing (not automatic duplex). The owner should select Manual duplex in Printer Setup only after confirming the Brother full printer driver is installed. The agent passes a long-edge duplex request to the Windows driver; the driver's reload prompt and actual paper handling must be tested at the shop. Do not select Automatic duplex for the DCP-T226.
- The agent currently supports PDF/JPG/PNG through SumatraPDF and uses a 120-second print-process timeout.
- Do not use this agent with untrusted Windows accounts or a shared PC until its local service permissions and file ACLs have been reviewed.

## Recommended Brother DCP-T226 pilot profile

- Connection: USB.
- Default paper: A4; enable A5 and 4×6 photo only when those paper stocks are loaded and tested. Do not enable A3 for this model.
- Colour: enabled.
- Two-sided: Manual duplex (driver-managed reload prompt), not automatic duplex.
- Fit: fit each page to the selected paper.
- Copies: 1 by default; the customer order controls copies, capped by the server.
- Orientation: let the document and printer driver auto-rotate unless a specific job requires portrait or landscape.
- Print quality and media type: configure these in Brother Printing Preferences in Windows. Use Plain Paper / Normal for ordinary A4 documents; choose the matching Inkjet/Glossy media type for photo stock. The current agent does not override the driver's quality/media setting.

Brother's official specification lists 2-sided printing as Manual and supports A4, A5 and 4×6 photo paper. The Windows manual duplex flow prints odd pages first and then asks the operator to reload the paper before printing even pages. The system must be tested with the exact installed Brother driver before the shop accepts duplex orders.
