const decoder = new TextDecoder();
let checks = 0;

export function assert(
  condition: unknown,
  message: string,
): asserts condition {
  checks += 1;
  if (!condition) {
    throw new Error(message);
  }
}

export function passedChecks(): number {
  return checks;
}

export function run(command: string[]): string {
  const result = Bun.spawnSync(command, {
    stdout: "pipe",
    stderr: "pipe",
  });
  if (result.exitCode !== 0) {
    throw new Error(
      `${command.join(" ")} failed: ${decoder.decode(result.stderr)}`,
    );
  }
  return decoder.decode(result.stdout);
}

export function unzipPart(path: string, part: string): string {
  const result = Bun.spawnSync(["unzip", "-p", path, part], {
    stdout: "pipe",
    stderr: "pipe",
  });
  if (result.exitCode !== 0) {
    throw new Error(
      `Could not read ${part} from ${path}: ${decoder.decode(result.stderr)}`,
    );
  }
  return decoder.decode(result.stdout);
}
