from __future__ import annotations

import json
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_THEME_PATH = PROJECT_ROOT / "theme" / "generated" / "docx-theme.json"


def load_theme(path: str | Path | None = None) -> dict[str, Any]:
    theme_path = Path(path) if path is not None else DEFAULT_THEME_PATH
    with theme_path.open(encoding="utf-8") as file:
        return json.load(file)


def twips_to_pt(value: int | float) -> float:
    return float(value) / 20
