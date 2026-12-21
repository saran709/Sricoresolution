import type { ExecutionStatus } from '../../types/coding';

export interface SingleExecutionInput {
  code: string;
  stdin?: string;
  expectedOutput?: string;
  timeLimitSeconds: number;
  memoryLimitMb: number;
}

export interface SingleExecutionOutput {
  status: ExecutionStatus;
  stdout: string;
  stderr: string;
  compileOutput: string;
  exitCode: number | null;
  executionTimeMs?: number;
  memoryKb?: number;
  provider: string;
}

export interface ExecutionProviderStatus {
  configured: boolean;
  provider: 'judge0' | 'piston' | 'none';
  language: 'Python 3';
  message: string;
}

export interface CodeExecutionAdapter {
  readonly name: string;
  readonly configured: boolean;
  execute(input: SingleExecutionInput): Promise<SingleExecutionOutput>;
}

const DEFAULT_TIMEOUT_MS = 18000;

export function normalizeOutput(value: string | undefined | null): string {
  if (!value) return '';
  return value
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .trimEnd();
}

function encodeBase64(text: string): string {
  return Buffer.from(text, 'utf8').toString('base64');
}

function decodeBase64(value: string | null | undefined): string {
  if (!value) return '';
  try {
    return Buffer.from(value, 'base64').toString('utf8');
  } catch {
    return String(value);
  }
}

function mapJudge0Status(statusId?: number, expected?: string, actual?: string): ExecutionStatus {
  switch (statusId) {
    case 3: // Accepted (execution succeeded without error)
      if (typeof expected === 'string') {
        return normalizeOutput(actual) === normalizeOutput(expected) ? 'Accepted' : 'Wrong Answer';
      }
      return 'Accepted';
    case 4:
      return 'Wrong Answer';
    case 5:
      return 'Time Limit Exceeded';
    case 6:
      return 'Compilation Error';
    case 7:
    case 8:
    case 9:
    case 10:
    case 11:
    case 12:
      return 'Runtime Error';
    case 1:
    case 2:
      return 'Pending';
    default:
      return 'Internal Error';
  }
}

class Judge0Adapter implements CodeExecutionAdapter {
  readonly name = 'judge0';
  readonly configured = true;

  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly authHeaderMode: string;
  private readonly languageId: number;

  constructor() {
    this.baseUrl = (process.env.JUDGE0_API_URL || '').replace(/\/+$/, '');
    this.apiKey = process.env.JUDGE0_API_KEY || '';
    this.authHeaderMode = (process.env.JUDGE0_AUTH_HEADER || '').toLowerCase();
    this.languageId = Number.parseInt(process.env.JUDGE0_PYTHON_LANGUAGE_ID || '71', 10) || 71;
  }

  private buildHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.apiKey) {
      if (this.authHeaderMode === 'rapidapi' || this.baseUrl.includes('rapidapi.com')) {
        headers['X-RapidAPI-Key'] = this.apiKey;
        try {
          headers['X-RapidAPI-Host'] = new URL(this.baseUrl).host;
        } catch {
          // ignore invalid URL; fetch will throw cleanly
        }
      } else {
        headers['X-Auth-Token'] = this.apiKey;
      }
    }
    return headers;
  }

  async execute(input: SingleExecutionInput): Promise<SingleExecutionOutput> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

    try {
      const url = `${this.baseUrl}/submissions?base64_encoded=true&wait=true`;
      const payload: Record<string, any> = {
        language_id: this.languageId,
        source_code: encodeBase64(input.code),
        stdin: encodeBase64(input.stdin || ''),
        cpu_time_limit: Math.min(Math.max(input.timeLimitSeconds || 3, 1), 10),
        wall_time_limit: Math.min(Math.max((input.timeLimitSeconds || 3) + 2, 2), 15),
        memory_limit: Math.min(Math.max((input.memoryLimitMb || 128) * 1024, 32768), 512000),
        enable_network: false,
      };

      const res = await fetch(url, {
        method: 'POST',
        headers: this.buildHeaders(),
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        return {
          status: 'Internal Error',
          stdout: '',
          stderr: `Execution service responded with HTTP ${res.status}. ${errText.slice(0, 200)}`.trim(),
          compileOutput: '',
          exitCode: null,
          provider: this.name,
        };
      }

      const data: any = await res.json();
      const stdout = decodeBase64(data.stdout);
      const stderr = decodeBase64(data.stderr);
      const compileOutput = decodeBase64(data.compile_output);
      const timeSec = data.time ? Number.parseFloat(String(data.time)) : undefined;

      const status = mapJudge0Status(data.status?.id, input.expectedOutput, stdout);

      return {
        status,
        stdout,
        stderr: stderr || (data.message ? decodeBase64(data.message) : ''),
        compileOutput,
        exitCode: typeof data.exit_code === 'number' ? data.exit_code : null,
        executionTimeMs: Number.isFinite(timeSec) ? Math.round((timeSec as number) * 1000) : undefined,
        memoryKb: typeof data.memory === 'number' ? data.memory : undefined,
        provider: this.name,
      };
    } catch (error: any) {
      if (error?.name === 'AbortError') {
        return {
          status: 'Time Limit Exceeded',
          stdout: '',
          stderr: 'Execution request timed out waiting for the sandbox service.',
          compileOutput: '',
          exitCode: null,
          provider: this.name,
        };
      }
      return {
        status: 'Internal Error',
        stdout: '',
        stderr: 'Failed to reach the Python execution service.',
        compileOutput: '',
        exitCode: null,
        provider: this.name,
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}

class PistonAdapter implements CodeExecutionAdapter {
  readonly name = 'piston';
  readonly configured = true;

  private readonly baseUrl: string;
  private readonly pythonVersion: string;

  constructor() {
    this.baseUrl = (process.env.PISTON_API_URL || '').replace(/\/+$/, '');
    this.pythonVersion = process.env.PISTON_PYTHON_VERSION || '3.10.0';
  }

  async execute(input: SingleExecutionInput): Promise<SingleExecutionOutput> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

    try {
      const url = `${this.baseUrl}/execute`;
      const start = Date.now();
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language: 'python',
          version: this.pythonVersion,
          files: [{ name: 'solution.py', content: input.code }],
          stdin: input.stdin || '',
          run_timeout: Math.min(Math.max((input.timeLimitSeconds || 3) * 1000, 1000), 10000),
          compile_timeout: 5000,
          run_memory_limit: Math.min(Math.max((input.memoryLimitMb || 128) * 1024 * 1024, 32 * 1024 * 1024), 512 * 1024 * 1024),
        }),
        signal: controller.signal,
      });

      const elapsed = Date.now() - start;

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        return {
          status: 'Internal Error',
          stdout: '',
          stderr: `Execution service responded with HTTP ${res.status}. ${errText.slice(0, 200)}`.trim(),
          compileOutput: '',
          exitCode: null,
          provider: this.name,
        };
      }

      const data: any = await res.json();
      const compile = data.compile || {};
      const run = data.run || {};

      if (compile.code && compile.code !== 0) {
        return {
          status: 'Compilation Error',
          stdout: compile.stdout || '',
          stderr: compile.stderr || '',
          compileOutput: compile.output || compile.stderr || '',
          exitCode: compile.code,
          executionTimeMs: elapsed,
          provider: this.name,
        };
      }

      const stdout = String(run.stdout || '');
      const stderr = String(run.stderr || '');
      const signal = run.signal ? String(run.signal) : '';
      const exitCode = typeof run.code === 'number' ? run.code : null;

      let status: ExecutionStatus = 'Accepted';
      if (signal === 'SIGKILL' || signal === 'SIGXCPU') {
        status = 'Time Limit Exceeded';
      } else if (exitCode !== 0 && exitCode !== null) {
        status = stderr.includes('SyntaxError') || stderr.includes('IndentationError')
          ? 'Compilation Error'
          : 'Runtime Error';
      } else if (typeof input.expectedOutput === 'string') {
        status = normalizeOutput(stdout) === normalizeOutput(input.expectedOutput)
          ? 'Accepted'
          : 'Wrong Answer';
      }

      return {
        status,
        stdout,
        stderr,
        compileOutput: '',
        exitCode,
        executionTimeMs: elapsed,
        provider: this.name,
      };
    } catch (error: any) {
      if (error?.name === 'AbortError') {
        return {
          status: 'Time Limit Exceeded',
          stdout: '',
          stderr: 'Execution request timed out waiting for the sandbox service.',
          compileOutput: '',
          exitCode: null,
          provider: this.name,
        };
      }
      return {
        status: 'Internal Error',
        stdout: '',
        stderr: 'Failed to reach the Python execution service.',
        compileOutput: '',
        exitCode: null,
        provider: this.name,
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}

class UnconfiguredAdapter implements CodeExecutionAdapter {
  readonly name = 'unconfigured';
  readonly configured = false;

  async execute(): Promise<SingleExecutionOutput> {
    return {
      status: 'Internal Error',
      stdout: '',
      stderr:
        'Python execution engine is not configured on the backend. Configure JUDGE0_API_URL (recommended) or PISTON_API_URL in your server environment variables.',
      compileOutput: '',
      exitCode: null,
      provider: this.name,
    };
  }
}

export function getExecutionAdapter(): CodeExecutionAdapter {
  if (process.env.JUDGE0_API_URL?.trim()) {
    return new Judge0Adapter();
  }
  if (process.env.PISTON_API_URL?.trim()) {
    return new PistonAdapter();
  }
  return new UnconfiguredAdapter();
}

export function getExecutionProviderStatus(): ExecutionProviderStatus {
  if (process.env.JUDGE0_API_URL?.trim()) {
    return {
      configured: true,
      provider: 'judge0',
      language: 'Python 3',
      message: 'Judge0 sandbox execution engine is configured.',
    };
  }
  if (process.env.PISTON_API_URL?.trim()) {
    return {
      configured: true,
      provider: 'piston',
      language: 'Python 3',
      message: 'Piston sandbox execution engine is configured.',
    };
  }
  return {
    configured: false,
    provider: 'none',
    language: 'Python 3',
    message:
      'No sandbox execution provider configured. Set JUDGE0_API_URL (and optional JUDGE0_API_KEY) or PISTON_API_URL on the backend.',
  };
}
