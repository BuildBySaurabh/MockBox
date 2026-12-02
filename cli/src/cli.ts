import { parseArgs, type ParseArgsOptionsConfig } from "node:util";
import type { Options } from "./args.js";
import { COMMANDS, type Command, type Context } from "./commands.js";
import { CliError, EXIT, usage } from "./errors.js";
import { safe } from "./output.js";

export const VERSION = "0.1.0";

const FLAGS = ["help", "json", "yes", "global", "token-stdin", "allow-replay", "allow-chaos", "version"];
const VALUES = ["server", "token", "env", "base-url", "delay", "session", "method", "path", "status", "page", "size", "out", "duration", "url", "env-file", "report-json", "report-junit", "timeout"];
const GLOBAL = new Set(["help", "json", "server", "token", "version"]);

const config: ParseArgsOptionsConfig = Object.fromEntries([
  ...FLAGS.map((n) => [n, { type: "boolean" as const }]),
  ...VALUES.map((n) => [n, { type: "string" as const }]),
]);

function help(commands: Command[], full = false): string {
  const list = commands.map((c) => `  mockbox ${c.usage}\n      ${c.does}`).join("\n");
  return `${full ? "MockBox command line tool\n\n" : ""}Usage:\n${list}\n\nOptions for every command:\n  --server <url>   MockBox server (or MOCKBOX_SERVER)\n  --token <token>  Access token (or MOCKBOX_TOKEN)\n  --json           Machine-readable output\n  --help           Show help\n\nExit codes: 0 success, 1 failure, 2 usage or configuration, 3 cannot connect.`;
}

export type Io = Pick<Context, "env" | "log" | "warn" | "readSecret">;

export async function run(argv: string[], io: Io): Promise<number> {
  let json = argv.includes("--json");
  try {
    let parsed;
    try { parsed = parseArgs({ args: argv, options: config, allowPositionals: true, strict: true }); }
    catch (e) { throw usage((e as Error).message.split(". To specify")[0]!); }
    const options = parsed.values as Options;
    const words = parsed.positionals;
    json = options.json === true;
    if (options.version) { io.log(VERSION); return EXIT.ok; }
    if (words.length === 0) { io.log(help(COMMANDS, true)); return options.help ? EXIT.ok : EXIT.usage; }

    const two = words.slice(0, 2).join(" ");
    const command = COMMANDS.find((c) => c.words === two) ?? COMMANDS.find((c) => c.words === words[0]);
    if (!command) {
      const group = COMMANDS.filter((c) => c.words.split(" ")[0] === words[0]);
      if (options.help && group.length) { io.log(help(group)); return EXIT.ok; }
      throw usage(`Unknown command "${safe(two)}". Run "mockbox --help".`);
    }
    if (options.help) { io.log(help([command])); return EXIT.ok; }
    const stray = Object.keys(options).filter((name) => !GLOBAL.has(name) && !command.options?.includes(name));
    if (stray.length) throw usage(`"${command.words}" does not accept --${stray.join(", --")}.`);
    const args = words.slice(command.words.split(" ").length);
    const rest = command.usage.slice(command.words.length).trim();
    const allowed = rest.startsWith("<") || rest.startsWith("[<") ? 1 : 0;
    if (args.length > allowed) throw usage(`Unexpected argument "${safe(args[allowed])}".`);

    const result = await command.run({ ...io, options, args });
    io.log(json ? JSON.stringify(result.data ?? null, null, 2) : result.human);
    return result.exitCode ?? EXIT.ok;
  } catch (error) {
    const known = error instanceof CliError;
    const message = known ? error.message : `Unexpected error: ${(error as Error).message}`;
    const exitCode = known ? error.exitCode : EXIT.failed;
    io.warn(json ? JSON.stringify({ error: { code: known ? error.code : "UNEXPECTED", message } }) : `Error: ${safe(message)}`);
    return exitCode;
  }
}
