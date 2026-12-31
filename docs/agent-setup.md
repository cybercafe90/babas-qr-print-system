# Windows print agent setup

The pilot installer bundles the Node.js runtime, BABA Windows agent and native BABA Print Engine/PDF renderer. Shop owners do not need to install Node.js, SumatraPDF or a separate PDF utility.

## Hardware prerequisite

- Windows 10/11, 64-bit.
- Official Brother DCP-T226 Windows printer driver installed and tested from Windows.
- Printer connected by USB and visible in Windows Printers & scanners.
- Keep the Windows shop account signed in while the print agent is operating. Manual duplex needs an interactive desktop session.

## Install, pair and start

1. Sign in to the Shop Dashboard and download the latest Windows installer.
2. Run `Baba-QR-Print-Setup-x64.exe` under the Windows account that will operate the shop PC.
3. In Shop Dashboard → Printer Setup, enter the Windows PC/device name, exact installed printer name, connection type and verified capabilities. Select Register Printer to generate a one-time 12-character pairing code.
4. From the Start menu, open **Connect BABA QR Printer**. Enter the pairing code and select the exact installed Windows printer from the detected list.
5. The wizard creates a device credential locally and stores it encrypted with Windows DPAPI for the current Windows user. No Supabase URL, service-role key or permanent token is entered by the shop owner.
6. From the Start menu, start **BABA QR Print Agent**. The installer also adds an auto-start shortcut for the current user's Windows sign-in.
7. Return to Shop Dashboard → Printer Setup. Wait for **Agent connected** before accepting customer orders.

Pairing codes expire after 10 minutes and can be used once. If a code expires, submit the same PC/device name and printer details again in the dashboard; the system reuses the existing device row, invalidates older pairing codes and issues a fresh code. Re-pairing rotates the device credential, so run the Connect action again on that PC.

The agent checks for jobs every 15 seconds by default. While downloading or printing a job it sends a separate heartbeat, so the dashboard can continue showing the device as connected during a long print. The backend accepts customer uploads only when the device is paired and the heartbeat is no older than 90 seconds. If the agent is stopped or offline, customers receive an unavailable message instead of submitting a job the shop cannot print.

## Local configuration and print behavior

The agent configuration is stored under `%LOCALAPPDATA%\BabaPrint\agent.json`. It contains the printer name, engine path and DPAPI-protected token. Do not copy it to another Windows account or PC; reconfigure that device instead.

The installed file layout is deliberately fixed: `node.exe` and `BabaPrintEngine.exe` are in the installation root, while the JavaScript agent is `agent\\windows-agent.mjs`. The `.mjs` extension is required for Node.js ES-module loading. Do not rename it to `.js` or add spaces to the engine filename. The Start-menu launcher checks these files and the paired-device configuration before starting, and displays a repair instruction if a component is missing.

The agent downloads each private print job to a unique temporary directory, validates paper, colour, duplex, copy-count and selected-page settings, then invokes the bundled print engine. PDF customers can print all pages or a validated selection such as `1-3,5`; the server calculates the price from the selected pages and the engine independently checks the selection. Temporary source files are removed after processing. The engine limits rendered pages/images to 20 megapixels.

A successful Windows spooler submission means the job was handed to Windows; it does not prove paper physically emerged. The portal therefore displays **Sent to printer**. Staff should confirm the physical output before handing it to the customer.

## Brother DCP-T226 pilot profile

- USB connection.
- A4 default.
- Colour only after a Windows driver test.
- Two-sided printing is manual duplex, not automatic duplex. Verify reload orientation and print order on the actual Brother driver before enabling customer duplex orders.
- A5, A3 and photo media must remain disabled until physically tested.
- Print quality and media type remain controlled by Brother Printing Preferences.

## Verification still required

- Physical A4 black-and-white and colour test prints.
- Copies and manual duplex, including paper reload orientation.
- Disconnect/reconnect, Windows restart, network loss and failed spooler recovery.
- Confirm temporary files are removed after both success and failure.
- Include exact third-party license texts and package checksums in the final installer release.
- The pilot installer is currently unsigned; Windows SmartScreen may show an unknown-publisher warning.
