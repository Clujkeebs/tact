export interface CliOptions {
  command: string | undefined;
  tool: string | undefined;
  input: string | undefined;
  inputFile: string | undefined;
  baseUrl: string | undefined;
  json: boolean;
  help: boolean;
  version: boolean;
}

export interface CliConfig {
  baseUrl: string;
  apiKey: string | undefined;
}

export interface CliIo {
  log(message: string): void;
  error(message: string): void;
}

export function parseArgs(argv: string[]): CliOptions;

export function resolveConfig(options: CliOptions, env?: Record<string, string | undefined>): CliConfig;

export function run(
  argv?: string[],
  env?: Record<string, string | undefined>,
  io?: CliIo,
  fetchImpl?: typeof fetch,
): Promise<number>;
