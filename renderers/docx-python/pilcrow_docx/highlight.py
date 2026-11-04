from __future__ import annotations

from collections.abc import Iterator, Mapping, Sequence

import fastpylight


LANGUAGE_ALIASES = {
    "cjs": "javascript",
    "js": "javascript",
    "mjs": "javascript",
    "py": "python",
    "sh": "bash",
    "shell": "bash",
    "ts": "typescript",
    "typ": "typst",
    "xml": "html",
    "yml": "yaml",
}


def _category(
    scope: str,
    candidates: Mapping[str, str],
) -> str | None:
    candidate = scope
    while candidate:
        category = candidates.get(candidate)
        if category is not None:
            return category
        separator = candidate.rfind(".")
        if separator == -1:
            return None
        candidate = candidate[:separator]
    return None


def highlight_code(
    source: str,
    language: str | None,
    syntax_scopes: Mapping[str, Sequence[str]],
) -> Iterator[tuple[str, str | None]]:
    if not language:
        yield source, None
        return

    requested = language.strip().lower()
    resolved = LANGUAGE_ALIASES.get(requested, requested)
    try:
        tokens = fastpylight.tokenize(source, resolved)
    except ValueError:
        yield source, None
        return

    candidates = {
        scope_name: category
        for category, scopes in syntax_scopes.items()
        for scope_name in scopes
    }
    source_bytes = source.encode("utf-8")
    cursor = 0
    for start, end, scope in tokens:
        if start > cursor:
            yield source_bytes[cursor:start].decode("utf-8"), None
        text = source_bytes[start:end].decode("utf-8")
        if text:
            yield text, _category(scope, candidates)
        cursor = end
    if cursor < len(source_bytes):
        yield source_bytes[cursor:].decode("utf-8"), None
