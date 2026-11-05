# Project Instructions

## Toolchain

- Python uses `uv`; never invoke the macOS system Python.
- JavaScript and TypeScript use `bun`; never invoke `node`, `npm`, or `pnpm`.
- Keep the project virtual environment under `.venv`.

## Working Rules

- Treat the files in `docs/` as the design contract.
- Update the relevant document before changing a frozen visual or architectural
  decision.
- Do not make Markdown the single content source for Typst or DOCX.
- Keep the default theme monochrome and flow-based.
- Prefer explicit named styles over direct formatting in DOCX.
- Edit one of the source files under `themes/`, not the generated files under
  `themes/generated/`.
- Run `bun run check` after changing theme-related code or configuration.
