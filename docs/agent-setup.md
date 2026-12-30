# Windows print agent setup

The pilot uses one BABA QR Print installer. It bundles the Node.js runtime, BABA Windows agent, and native BABA Print Engine/PDF renderer. Shop owners do not install Node.js, SumatraPDF, a separate PDF reader, or another third-party print utility.

## Hardware prerequisite

- Windows 11 shop PC.
- Official Brother DCP-T226 Windows printer driver installed and tested from Windows. A printer driver is required for USB hardware communication; it is not a PDF utility.
- Printer connected by USB and visible in Windows Printers & scanners.

## Install and configure

1. Download the Baba-QR-Print-Setup-x64.exe artifact from the successful GitHub Actions run.
2. Run the installer under the Windows account that will operate the shop PC. The installer installs under that user's Local AppData and does not require administrator privileges.
3. In the Shop Portal, register the Windows PC and exact installed printer name. Copy the one-time 64-character agent token.
4. Open Configure BABA QR Print from the Start menu. Enter the dedicated print-control HTTPS endpoint and paste the one-time token.
5. Select the installed Windows printer from the detected printer list.
6. The configuration wizard stores the token encrypted using Windows DPAPI for the current Windows user. The plaintext token is not written to the configuration file.
7. The agent starts from the current user's Startup folder after sign-in. The manual duplex dialog requires an interactive signed-in Windows session.

The agent configuration is stored under %LOCALAPPDATA%\BabaPrint\agent.json. It contains the endpoint, printer name, engine path and DPAPI-protected token. Do not copy this file to another Windows account or PC; reconfigure that device instead.

## Print engine contract

The agent downloads each private print job to a unique temporary directory, validates paper, colour and duplex capabilities, and invokes the bundled BABA Print Engine with explicit file, printer, paper, colour, duplex and copy-count arguments. The engine renders PDF/JPG/PNG internally and submits pages through the Windows print spooler. Temporary source files are removed after processing.

A successful spooler submission means the job was handed to Windows; it does not prove paper physically emerged. The portal must distinguish queued, printing/submitted, failed and completed states. Never claim physical completion without printer telemetry or staff confirmation.

## Brother DCP-T226 pilot profile

- USB connection.
- A4 default. A5 and 4×6 photo only after paper-feed tests. Do not enable A3 for this printer.
- Colour enabled only after a Windows driver test.
- Two-sided printing is manual duplex, not automatic duplex. Verify reload orientation and print order on the actual Brother driver before enabling customer duplex orders.
- Print quality and media type remain controlled by Brother Printing Preferences.

## Verification still required

- Run a physical test from the installed artifact on the shop's Windows 11 PC.
- Test A4 black-and-white, A4 colour, copies, manual duplex, and paper reload orientation.
- Test disconnect/reconnect, Windows restart, network loss, and failed spooler recovery.
- Verify PDFium and Node.js license notices are included in the final distributed installer.
- The current installer is CI-built but not code-signed. Windows SmartScreen may display an unknown-publisher warning until a code-signing certificate is applied.
