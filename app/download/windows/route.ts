import { NextResponse } from "next/server";

const INSTALLER_URL =
  "https://github.com/cybercafe90/babas-qr-print-system/releases/download/qr-printing-pilot/Baba-QR-Print-Setup-x64.exe";

export function GET() {
  return NextResponse.redirect(INSTALLER_URL, 302);
}
