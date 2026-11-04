from __future__ import annotations

import argparse
import importlib.util
from pathlib import Path

from pilcrow_docx import DocumentBuilder, convert_to_pdf


def load_content(path: Path):
    spec = importlib.util.spec_from_file_location("pilcrow_docx_content", path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load content module: {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    if not hasattr(module, "build_document"):
        raise RuntimeError(
            "Content module must define build_document(builder: DocumentBuilder)."
        )
    return module


def main() -> None:
    parser = argparse.ArgumentParser(description="Build a DOCX from a Python content module.")
    parser.add_argument("content", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--pdf", action="store_true")
    args = parser.parse_args()

    module = load_content(args.content.resolve())
    builder = DocumentBuilder()
    module.build_document(builder)
    output = builder.save(args.output)
    print(f"DOCX: {output}")
    if args.pdf:
        print(f"PDF:  {convert_to_pdf(output)}")


if __name__ == "__main__":
    main()
