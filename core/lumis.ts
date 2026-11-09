import {
  createHighlighter,
  type Highlighter,
  type LanguageInput,
  type Theme as LumisTheme,
} from "@lumis-sh/lumis";
import bash from "@lumis-sh/wasm-bash";
import c from "@lumis-sh/wasm-c";
import commentLanguage from "@lumis-sh/wasm-comment";
import cpp from "@lumis-sh/wasm-cpp";
import css from "@lumis-sh/wasm-css";
import html from "@lumis-sh/wasm-html";
import javascript from "@lumis-sh/wasm-javascript";
import json from "@lumis-sh/wasm-json";
import python from "@lumis-sh/wasm-python";
import typescript from "@lumis-sh/wasm-typescript";
import typst from "@lumis-sh/wasm-typst";
import yaml from "@lumis-sh/wasm-yaml";

import {
  resolveColor,
  type SyntaxCategory,
  type Theme,
} from "./theme";

export type { SyntaxCategory };

export type HighlightedSegment = {
  text: string;
  scope?: string;
  category?: SyntaxCategory;
};

const SYNTAX_SCOPES: Record<SyntaxCategory, string[]> = {
  comment: ["comment"],
  keyword: ["keyword"],
  string: ["string", "character"],
  number: ["number", "boolean", "constant"],
  function: ["function"],
  type: ["type", "constructor", "namespace", "module"],
  property: [
    "property",
    "variable.member",
    "attribute",
    "tag.attribute",
    "label",
  ],
  meta: ["meta", "tag"],
};

type SyntaxTheme = {
  lumis: LumisTheme;
  categories: Map<string, SyntaxCategory>;
};

const syntaxThemes = new WeakMap<Theme, SyntaxTheme>();

function buildSyntaxTheme(theme: Theme): SyntaxTheme {
  const highlights: LumisTheme["highlights"] = {
    normal: {
      fg: resolveColor(theme, "text"),
      bg: resolveColor(theme, theme.typography.codeBlock.background),
    },
  };
  const categories = new Map<string, SyntaxCategory>();

  for (const [category, scopes] of Object.entries(SYNTAX_SCOPES)) {
    for (const scope of scopes) {
      categories.set(scope, category as SyntaxCategory);
      highlights[scope] = {
        fg: theme.syntaxHighlighting[category as SyntaxCategory],
        ...(category === "comment" ? { italic: true } : {}),
      };
    }
  }

  return {
    lumis: {
      name: "pilcrow",
      appearance: "light",
      highlights,
    },
    categories,
  };
}

function syntaxTheme(theme: Theme): SyntaxTheme {
  let result = syntaxThemes.get(theme);
  if (!result) {
    result = buildSyntaxTheme(theme);
    syntaxThemes.set(theme, result);
  }
  return result;
}

export function lumisTheme(theme: Theme): LumisTheme {
  return syntaxTheme(theme).lumis;
}

export function categoryForScope(
  theme: Theme,
  scope: string,
): SyntaxCategory | undefined {
  const categories = syntaxTheme(theme).categories;
  let candidate = scope;
  while (candidate) {
    const category = categories.get(candidate);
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
  "c++": "cpp",
  "cc": "cpp",
  "cxx": "cpp",
  "hpp": "cpp",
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
      c,
      cpp,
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
  theme: Theme,
  highlighter: Highlighter,
  source: string,
  language: string | undefined,
): HighlightedSegment[] {
  const resolved = resolveLumisLanguage(highlighter, language);
  if (!resolved) {
    return [{ text: source }];
  }

  const segments: HighlightedSegment[] = [];
  highlighter.highlightIter(
    source,
    resolved,
    lumisTheme(theme),
    (text, _language, _range, scope) => {
      if (!text) {
        return;
      }
      segments.push({
        text,
        scope,
        category: categoryForScope(theme, scope),
      });
    },
  );
  return segments;
}
