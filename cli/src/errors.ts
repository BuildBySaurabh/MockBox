/** Exit codes: 0 success, 1 failed tests or a refused operation, 2 usage or configuration, 3 connection. */
export const EXIT = { ok: 0, failed: 1, usage: 2, connection: 3 } as const;

export class CliError extends Error {
  readonly exitCode: number;
  readonly code: string;
  constructor(message: string, exitCode: number = EXIT.failed, code = "ERROR") {
    super(message);
    this.exitCode = exitCode;
    this.code = code;
  }
}

export const usage = (message: string) => new CliError(message, EXIT.usage, "USAGE");
