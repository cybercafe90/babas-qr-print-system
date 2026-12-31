import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("installer, startup shortcut and setup script use one canonical file layout", async () => {
  const [installer, startup, setup, agent, project] = await Promise.all([
    read("installer/BabaPrint.iss"),
    read("agent/start-agent.vbs"),
    read("agent/configure-agent.ps1"),
    read("agent/windows-agent.mjs"),
    read("engine/BabaPrintEngine.csproj")
  ]);

  assert.match(installer, /dist\\engine\\\*/i);
  assert.match(installer, /dist\\node\\node\.exe/i);
  assert.match(installer, /agent\\windows-agent\.mjs/i);
  assert.match(installer, /BabaPrintEngine\.exe/i);
  assert.match(startup, /agent\\windows-agent\.mjs/i);
  assert.match(startup, /node\.exe/i);
  assert.match(startup, /BabaPrintEngine\.exe/i);
  assert.match(setup, /BabaPrintEngine\.exe/i);
  assert.match(agent, /BabaPrintEngine\.exe/i);
  assert.ok(project.includes("<AssemblyName>BabaPrintEngine</AssemblyName>"));
  assert.ok(project.includes("<SelfContained>true</SelfContained>"));
  assert.ok(project.includes("<PublishSingleFile>true</PublishSingleFile>"));
});

test("the shipped print stack does not depend on a separately installed PDF application", async () => {
  const [installer, startup, setup, agent, engine, project] = await Promise.all([
    read("installer/BabaPrint.iss"),
    read("agent/start-agent.vbs"),
    read("agent/configure-agent.ps1"),
    read("agent/windows-agent.mjs"),
    read("engine/Program.cs"),
    read("engine/BabaPrintEngine.csproj")
  ]);
  const source = [installer, startup, setup, agent, engine, project].join("\n");
  assert.doesNotMatch(source, /SumatraPDF|Acrobat\.exe|Adobe Reader/i);
  assert.match(engine, /PdfDocument\.Load/);
  assert.match(engine, /PrintDocument/);
});
