# Windows print agent setup (all-in-one installer target)

The shop will install one BABA QR Print application. The installer is responsible for installing the Windows agent and our bundled print engine together. Shop owners must not install SumatraPDF, a separate PDF reader, Node.js, or another third-party print utility.

## Hardware prerequisite

- Windows 11 shop PC.
- Brother DCP-T226 Windows driver installed and tested from Windows. The printer driver is required for USB hardware communication and is not a PDF utility.
- Printer connected by USB and visible in Windows Printers & scanners.

## Application setup

The release installer will:
1. Install the BABA QR Print Agent as a Windows background application/service.
2. Install the bundled BABA Print Engine and its pinned PDF rendering runtime in the application directory.
3. Register the agent startup task/service and apply restrictive file permissions to its configuration and token.
4. Provide a guided printer selector and test-print page.
5. Support in-app updates for the agent and print engine.

The local agent configuration uses PRINT_CONTROL_URL, AGENT_TOKEN, PRINTER_NAME and PRINT_ENGINE_PATH. The token is generated during authorized printer registration and must never be logged, emailed, or committed.

## Print engine contract

The agent downloads a job to a unique temporary directory, validates the configured printer capabilities, and invokes the bundled BABA Print Engine with explicit file, printer, paper, colour, duplex and copy-count arguments. The engine must render PDF/JPG/PNG internally and submit pages through the Windows print spooler. Temporary source files are removed after processing.

A successful spooler submission means the job was handed to Windows; it does not prove paper physically emerged. The UI must distinguish queued, submitted-to-spooler, failed and physically-confirmed states. Never report physical completion without printer telemetry or staff confirmation.

## Brother DCP-T226 pilot profile

- USB connection.
- A4 default; A5 and 4×6 photo only after paper-feed tests. Do not enable A3.
- Colour enabled only after Windows driver test.
- Two-sided printing is manual driver-managed duplex, not automatic duplex. The driver must prompt the operator to reload paper; verify this with the actual installed driver before enabling customer duplex orders.
- Print quality and media type remain controlled by Brother Printing Preferences.

## Release blockers

The bundled engine executable, its pinned PDF rendering runtime, signed installer, auto-update verification, crash recovery, and physical Brother acceptance tests must all be completed before the pilot. The existing prototype has been switched away from SumatraPDF, but this does not mean the replacement engine or installer is complete.
