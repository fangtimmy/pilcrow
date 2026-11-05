from __future__ import annotations

import os
import shutil
from pathlib import Path


def resolve_executable(
    label: str,
    env: str,
    commands: tuple[str, ...],
) -> str:
    requested = os.environ.get(env)
    if requested:
        path = Path(requested).expanduser()
        if path.exists():
            return str(path)
        found = shutil.which(requested)
        if found:
            return found
        raise RuntimeError(f"{label} executable not found: {requested}. Check {env}.")

    for command in commands:
        found = shutil.which(command)
        if found:
            return found

    raise RuntimeError(
        f"{label} executable not found. Add {commands[0]} to PATH or set {env}."
    )
