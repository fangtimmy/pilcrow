import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import {
  createHighlighter,
  type Highlighter,
  type LanguageInput,
  type Theme,
} from "@lumis-sh/lumis";
import bash from "@lumis-sh/wasm-bash";
import commentLanguage from "@lumis-sh/wasm-comment";
import css from "@lumis-sh/wasm-css";
import html from "@lumis-sh/wasm-html";
import javascript from "@lumis-sh/wasm-javascript";
import json from "@lumis-sh/wasm-json";
import python from "@lumis-sh/wasm-python";
import typescript from "@lumis-sh/wasm-typescript";
import typst from "@lumis-sh/wasm-typst";
import yaml from "@lumis-sh/wasm-yaml";

export type SyntaxCategory =
  | "comment"
  | "keyword"
  | "string"
  | "number"
  | "function"
  | "type"
  | "property"
  | "meta";

export type HighlightedSegment = {
  text: string;
  scope?: string;
  category?: SyntaxCategory;
};

type GeneratedDocxTheme = {
  syntaxScopes: Record<SyntaxCategory, string[]>;
};

const PROJECT_ROOT = resolve(import.meta.dir, "../..");
const THEME_DIR = join(PROJECT_ROOT, "theme", "generated");

export const LUMIS_THEME = JSON.parse(
  readFileSync(join(THEME_DIR, "lumis-theme.json"), "utf8"),
) as Theme;

const syntaxScopes = (
  JSON.parse(readFileSync(join(THEME_DIR, "docx-theme.json"), "utf8")) as GeneratedDocxTheme
).syntaxScopes;

const SCOPE_CATEGORIES = new Map<string, SyntaxCategory>();
for (const [category, scopes] of Object.entries(syntaxScopes)) {
  for (const scope of scopes) {
    SCOPE_CATEGORIES.set(scope, category as SyntaxCategory);
  }
}

export function categoryForScope(scope: string): SyntaxCategory | undefined {
  let candidate = scope;
  while (candidate) {
    const category = SCOPE_CATEGORIES.get(candidate);
    if (category) {
      return category;
    }
    const separator = candidate.lastIndexOf(".");
    if (separator === -1) {
      return undefined;
    }
    candidate = candidate.slice(0, separator);
  }
  return undefined;
}

const LANGUAGE_ALIASES: Record<string, string> = {
  cjs: "javascript",
  html: "html",
  js: "javascript",
  json: "json",
  mjs: "javascript",
  py: "python",
  sh: "bash",
  shell: "bash",
  ts: "typescript",
  xml: "html",
  yml: "yaml",
  typ: "typst",
};

let highlighterPromise: Promise<Highlighter> | undefined;

export function getLumisHighlighter(): Promise<Highlighter> {
  highlighterPromise ??= createHighlighter({
    languages: [
      javascript,
      typescript,
      python,
      json,
      yaml,
      bash,
      css,
      html,
      typst,
      commentLanguage,
    ] as unknown as LanguageInput[],
  });
  return highlighterPromise;
}

export function resolveLumisLanguage(
  highlighter: Highlighter,
  language: string | undefined,
): string | undefined {
  const requested = language?.trim().toLowerCase();
  if (!requested) {
    return undefined;
  }
  const resolved = LANGUAGE_ALIASES[requested] ?? requested;
  return highlighter.languages.includes(resolved) ? resolved : undefined;
}

export function highlightCodeWithHighlighter(
  highlighter: Highlighter,
  source: string,
  language: string | undefined,
): HighlightedSegment[] {
  const resolved = resolveLumisLanguage(highlighter, language);
  if (!resolved) {
    return [{ text: source }];
  }

  const segments: HighlightedSegment[] = [];
  highlighter.highlightIter(source, resolved, LUMIS_THEME, (text, _language, _range, scope) => {
    if (!text) {
      return;
    }
    segments.push({
      text,
      scope,
      category: categoryForScope(scope),
    });
  });
  return segments;
}
