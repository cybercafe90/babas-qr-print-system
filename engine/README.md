# BABA Print Engine (Windows x64)

The native worker renders PDF pages with the bundled PDFium runtime and JPG/PNG with .NET imaging, then submits pages to the selected Windows printer through the Windows print spooler. It does not launch SumatraPDF, Adobe Reader, a browser, or another installed PDF application.

## Build

On a Windows 11 x64 build runner with .NET 8 SDK:

    dotnet restore .\engine\BabaPrintEngine.csproj
    dotnet publish .\engine\BabaPrintEngine.csproj -c Release -r win-x64 --self-contained true -o .\dist\engine

Keep the PDFium package notices and license files with the installer.

## CLI

    BabaPrintEngine.exe --list-printers
    BabaPrintEngine.exe --file C:\jobs\document.pdf --printer "Brother DCP-T220" --paper A4 --color mono --duplex none --copies 1

Options: paper A4/A5/A3/PHOTO; color mono/color; duplex none/automatic/manual; copies 1–20. Manual duplex prints front sides, prompts the operator to reload the stack, and prints reverse sides. Verify reload orientation on the actual printer before enabling it. Brother DCP-T226 must be configured as manual duplex, never automatic. Page selection is optional: use `--pages all` or a 1-based list/range such as `--pages 1-3,5`. The website validates the range against the uploaded PDF and calculates the price only from the selected pages. Images accept only `all` or `1`.

## Release limitations

A successful Windows build and physical printer acceptance test are mandatory. Driver paper names, colour support, copy handling, and manual-feed orientation vary by printer. A signed installer, bundled agent/runtime, update signature verification, and end-to-end service integration remain separate release tasks; this engine alone is not the complete desktop product.