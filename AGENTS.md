# Project Instructions

## Toolchain

- JavaScript and TypeScript use `bun`; never invoke `node`, `npm`, or `pnpm`.
- The project runtime is Bun/TypeScript; do not add a Python runtime or virtual
  environment.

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
