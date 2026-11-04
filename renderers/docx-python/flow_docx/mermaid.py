from __future__ import annotations

import json
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path

from docx.opc.constants import RELATIONSHIP_TYPE as RT
from docx.opc.part import Part
from lxml import etree

from .sizing import FigureSize, fit_figure_size
from .theme import PROJECT_ROOT


ASVG_NAMESPACE = "http://schemas.microsoft.com/office/drawing/2016/SVG/main"
RELATIONSHIPS_NAMESPACE = (
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
)
SVG_EXTENSION_URI = "{96DAC541-7B7A-43D3-8B79-37D633B846F1}"
@dataclass(frozen=True)
class MermaidAsset:
    hash: str
    svg_path: Path
    png_path: Path
    width: int
    height: int
    type: str


def _find_bun() -> str:
    candidates = [
        shutil.which("bun"),
        str(Path.home() / ".bun" / "bin" / "bun"),
    ]
    for candidate in candidates:
        if candidate and Path(candidate).exists():
            return candidate
    raise RuntimeError(
        "Bun executable not found. Install Bun or add it to PATH."
    )


def ensure_mermaid_asset(source: str) -> MermaidAsset:
    script = PROJECT_ROOT / "scripts" / "render-mermaid.ts"
    result = subprocess.run(
        [_find_bun(), "run", str(script), "--json"],
        cwd=PROJECT_ROOT,
        input=source,
        capture_output=True,
        text=True,
        check=False,
    )
    if result.returncode != 0:
        detail = result.stderr.strip() or result.stdout.strip()
        raise RuntimeError(f"Mermaid rendering failed: {detail}")

    payload = json.loads(result.stdout)
    return MermaidAsset(
        hash=payload["hash"],
        svg_path=Path(payload["svgPath"]),
        png_path=Path(payload["pngPath"]),
        width=int(payload["width"]),
        height=int(payload["height"]),
        type=payload["type"],
    )


def fit_mermaid_size(
    asset: MermaidAsset,
    *,
    width_mm: float | None = None,
    height_mm: float | None = None,
) -> FigureSize:
    return fit_figure_size(
        asset.width * 25.4 / 96,
        asset.height * 25.4 / 96,
        width_mm=width_mm,
        height_mm=height_mm,
    )


def mermaid_size_warnings(
    size: FigureSize,
    label: str = "Mermaid",
) -> list[str]:
    messages: list[str] = []
    if size.height_mm >= 190:
        messages.append(
            f"{label}: figure is {size.height_mm:.1f}mm high and may leave "
            "a large gap before it."
        )
    effective_font_pt = 10.5 * size.scale
    if effective_font_pt < 7:
        messages.append(
            f"{label}: diagram text is about {effective_font_pt:.1f}pt after "
            "scaling and may be hard to read."
        )
    return messages


def attach_svg_picture(document, paragraph, asset: MermaidAsset) -> None:
    """Attach the SVG as Word's preferred image while retaining the PNG preview."""
    drawings = paragraph._p.xpath(".//w:drawing")
    if not drawings:
        raise RuntimeError("The Mermaid PNG paragraph has no drawing.")
    blips = drawings[-1].xpath(".//a:blip")
    if len(blips) != 1:
        raise RuntimeError("Could not locate the Mermaid PNG image relationship.")

    package = document.part.package
    svg_part = Part(
        package.next_partname("/word/media/mermaid%d.svg"),
        "image/svg+xml",
        asset.svg_path.read_bytes(),
        package,
    )
    svg_relationship_id = document.part.relate_to(svg_part, RT.IMAGE)

    blip = blips[0]
    extension_list = blip.find(
        "{http://schemas.openxmlformats.org/drawingml/2006/main}extLst"
    )
    if extension_list is None:
        extension_list = etree.SubElement(
            blip,
            "{http://schemas.openxmlformats.org/drawingml/2006/main}extLst",
        )
    extension = etree.SubElement(
        extension_list,
        "{http://schemas.openxmlformats.org/drawingml/2006/main}ext",
    )
    extension.set("uri", SVG_EXTENSION_URI)
    svg_blip = etree.SubElement(
        extension,
        f"{{{ASVG_NAMESPACE}}}svgBlip",
        nsmap={"asvg": ASVG_NAMESPACE},
    )
    svg_blip.set(f"{{{RELATIONSHIPS_NAMESPACE}}}embed", svg_relationship_id)
