import { existsSync } from "node:fs";

export interface ExecutableSpec {
  label: string;
  env: string;
  commands: readonly string[];
}

export function resolveExecutable(
  spec: ExecutableSpec,
  override?: string,
): string {
  const requested = override ?? process.env[spec.env];
  if (requested) {
    if (existsSync(requested)) {
      return requested;
    }
    const onPath = Bun.which(requested);
    if (onPath) {
      return onPath;
    }
    throw new Error(
      `${spec.label} executable not found: ${requested}. Check ${spec.env}.`,
    );
  }

  for (const command of spec.commands) {
    const found = Bun.which(command);
    if (found) {
      return found;
    }
  }

  throw new Error(
    `${spec.label} executable not found. Add ${spec.commands[0]} to PATH or set ${spec.env}.`,
  );
}
