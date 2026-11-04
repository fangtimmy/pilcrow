import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { loadTheme, type FontFamilyConfig } from "./theme";

function findChrome(): string {
  const candidates = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ].filter((candidate): candidate is string => Boolean(candidate));

  for (const candidate of candidates) {
    if (Bun.file(candidate).size > 0) {
      return candidate;
    }
  }

  throw new Error("Chrome executable not found. Set CHROME_PATH.");
}

function fontFaceCss(family: FontFamilyConfig): string {
  if (!family.cssAlias || !family.cssFaces) {
    return "";
  }

  return family.cssFaces
    .map(
      (face) => `@font-face {
  font-family: ${JSON.stringify(family.cssAlias)};
  src: ${face.sources.map((source) => `local(${JSON.stringify(source)})`).join(", ")};
  font-style: ${face.style};
  font-weight: ${face.weight};
  font-display: block;
}`,
    )
    .join("\n");
}

async function main(): Promise<void> {
  const theme = await loadTheme();
  const checks = Object.entries(theme.fontFamilies).flatMap(([id, family]) => {
    if (!family.cssAlias || !family.cssFaces) {
      return [];
    }
    return family.cssFaces.map((face, index) => ({
      id,
      selector: `#face-${id}-${index}`,
      alias: family.cssAlias!,
      weight: face.weight,
      expected: face.postScriptName,
    }));
  });

  if (checks.length === 0) {
    console.log("No CSS font faces to check.");
    return;
  }

  const styles = Object.values(theme.fontFamilies).map(fontFaceCss).join("\n");
  const checkStyles = checks
    .map(
      (check) =>
        `${check.selector} { font-family: ${JSON.stringify(check.alias)}; font-weight: ${check.weight}; }`,
    )
    .join("\n");
  const markup = checks
    .map((check) => `<p id="${check.selector.slice(1)}">汉字字体面测试</p>`)
    .join("\n");

  const browser = await chromium.launch({
    executablePath: findChrome(),
    headless: true,
  });
  const tempDir = await mkdtemp(join(tmpdir(), "pilcrow-font-check-"));
  const htmlPath = join(tempDir, "font-check.html");
  await Bun.write(
    htmlPath,
    `<!doctype html><meta charset="utf-8"><style>${styles}\n${checkStyles}</style>${markup}`,
  );

  try {
    const page = await browser.newPage();
    // local() font access is restricted on opaque setContent() documents.
    await page.goto(pathToFileURL(htmlPath).href);
    await page.evaluate(() => document.fonts.ready);

    const client = await page.context().newCDPSession(page);
    await client.send("DOM.enable");
    await client.send("CSS.enable");
    const { root } = await client.send("DOM.getDocument");
    const failures: string[] = [];

    for (const check of checks) {
      const { nodeId } = await client.send("DOM.querySelector", {
        nodeId: root.nodeId,
        selector: check.selector,
      });
      if (!nodeId) {
        failures.push(`${check.id}: selector not found`);
        continue;
      }

      const result = (await client.send("CSS.getPlatformFontsForNode", {
        nodeId,
      })) as {
        fonts: Array<{
          familyName: string;
          postScriptName: string;
          glyphCount: number;
        }>;
      };
      const match = result.fonts.find(
        (font) => font.postScriptName === check.expected,
      );

      if (match) {
        console.log(
          `[ok] ${check.id} weight=${check.weight}: ${match.familyName} / ${match.postScriptName}`,
        );
      } else {
        const actual = result.fonts
          .map((font) => `${font.familyName} / ${font.postScriptName}`)
          .join(", ");
        failures.push(
          `${check.id} weight=${check.weight}: expected ${check.expected}, got ${actual}`,
        );
      }
    }

    if (failures.length > 0) {
      console.error("\nChromium font face mismatches:");
      for (const failure of failures) {
        console.error(`- ${failure}`);
      }
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
    await rm(tempDir, { recursive: true, force: true });
  }
}

await main();
