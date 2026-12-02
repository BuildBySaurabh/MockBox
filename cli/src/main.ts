#!/usr/bin/env node
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { run } from "./cli.js";

/** Reads a token from a pipe, or prompts without showing what is typed. */
async function readSecret(): Promise<string | undefined> {
  if (!process.stdin.isTTY) {
    let data = "";
    for await (const chunk of process.stdin) data += chunk;
    return data.trim() || undefined;
  }
  process.stderr.write("Access token: ");
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const reader = createInterface({ input: process.stdin, output: silent, terminal: true });
  const answer = await new Promise<string>((resolve) => reader.question("", resolve));
  reader.close();
  process.stderr.write("\n");
  return answer.trim() || undefined;
}

process.exitCode = await run(process.argv.slice(2), {
  env: process.env,
  log: (line) => process.stdout.write(line + "\n"),
  warn: (line) => process.stderr.write(line + "\n"),
  readSecret,
});
