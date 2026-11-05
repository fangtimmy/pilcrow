from __future__ import annotations

import os
import shutil
import subprocess
import tempfile
import warnings
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import TypeAlias

from docx import Document
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.image.image import Image
from docx.opc.constants import RELATIONSHIP_TYPE as RT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Mm, Pt, RGBColor
from lxml import etree

from .highlight import highlight_code
from .math import latex_to_omml
from .mermaid import (
    attach_svg_picture,
    ensure_mermaid_asset,
    fit_mermaid_size,
    mermaid_size_warnings,
)
from .sizing import fit_figure_size
from .theme import PROJECT_ROOT, load_theme, twips_to_pt


@dataclass(frozen=True)
class Text:
    value: str
    bold: bool = False
    italic: bool = False


@dataclass(frozen=True)
class InlineCode:
    value: str


@dataclass(frozen=True)
class Link:
    value: str
    url: str


@dataclass(frozen=True)
class InlineMath:
    latex: str


InlinePart: TypeAlias = Text | InlineCode | Link | InlineMath
InlineContent: TypeAlias = str | Sequence[InlinePart]


ALIGNMENTS = {
    "left": WD_ALIGN_PARAGRAPH.LEFT,
    "center": WD_ALIGN_PARAGRAPH.CENTER,
    "both": WD_ALIGN_PARAGRAPH.JUSTIFY,
}

DRAWING_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"
EAST_ASIAN_SCRIPTS = {"Jpan", "Hang", "Hans", "Hant", "Bopo"}


def _hex_color(value: str) -> str:
    return value.lstrip("#").upper()


def _set_rfonts(rpr: object, fonts: dict[str, str]) -> None:
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.insert(0, rfonts)
    for attribute in ("w:asciiTheme", "w:hAnsiTheme", "w:eastAsiaTheme", "w:cstheme"):
        if rfonts.get(qn(attribute)) is not None:
            del rfonts.attrib[qn(attribute)]
    latin = fonts["latin"]
    east_asia = fonts["eastAsia"]
    rfonts.set(qn("w:ascii"), latin)
    rfonts.set(qn("w:hAnsi"), latin)
    rfonts.set(qn("w:eastAsia"), east_asia)
    rfonts.set(qn("w:cs"), latin)


def _set_language(rpr: object, language: dict[str, str]) -> None:
    lang = rpr.find(qn("w:lang"))
    if lang is None:
        lang = OxmlElement("w:lang")
        rpr.append(lang)
    lang.set(qn("w:val"), language["latin"])
    lang.set(qn("w:eastAsia"), language["eastAsia"])


def _configure_theme_fonts(
    theme_part: object,
    headings: dict[str, str],
    body: dict[str, str],
) -> None:
    root = etree.fromstring(theme_part.blob)
    font_scheme = root.find(f".//{{{DRAWING_NS}}}fontScheme")
    if font_scheme is None:
        raise RuntimeError("DOCX theme is missing a font scheme")
    font_scheme.set("name", "Pilcrow")

    for collection_name, fonts in (
        ("majorFont", headings),
        ("minorFont", body),
    ):
        collection = font_scheme.find(f"{{{DRAWING_NS}}}{collection_name}")
        if collection is None:
            raise RuntimeError(f"DOCX theme is missing {collection_name}")
        for element_name, typeface in (
            ("latin", fonts["latin"]),
            ("ea", fonts["eastAsia"]),
            ("cs", fonts["latin"]),
        ):
            element = collection.find(f"{{{DRAWING_NS}}}{element_name}")
            if element is None:
                element = etree.SubElement(
                    collection,
                    f"{{{DRAWING_NS}}}{element_name}",
                )
            element.set("typeface", typeface)
        for element in collection.findall(f"{{{DRAWING_NS}}}font"):
            script = element.get("script")
            typeface = (
                fonts["eastAsia"]
                if script in EAST_ASIAN_SCRIPTS
                else fonts["latin"]
            )
            element.set("typeface", typeface)

    theme_part._blob = etree.tostring(
        root,
        xml_declaration=True,
        encoding="UTF-8",
        standalone=True,
    )


def _add_cjk_paragraph_properties(p_pr: object) -> None:
    for tag in ("w:kinsoku", "w:autoSpaceDE", "w:autoSpaceDN"):
        if p_pr.find(qn(tag)) is None:
            p_pr.append(OxmlElement(tag))

    overflow = p_pr.find(qn("w:overflowPunct"))
    if overflow is None:
        overflow = OxmlElement("w:overflowPunct")
        p_pr.append(overflow)
    overflow.set(qn("w:val"), "false")

    hyphens = p_pr.find(qn("w:suppressAutoHyphens"))
    if hyphens is None:
        hyphens = OxmlElement("w:suppressAutoHyphens")
        p_pr.append(hyphens)
    hyphens.set(qn("w:val"), "true")


def _add_style_border(
    style_element: object,
    border: dict[str, object],
    space_pt: float = 4,
) -> None:
    p_pr = style_element.get_or_add_pPr()
    p_bdr = p_pr.find(qn("w:pBdr"))
    if p_bdr is None:
        p_bdr = OxmlElement("w:pBdr")
        p_pr.append(p_bdr)

    sides = (
        ("w:top", "w:left", "w:bottom", "w:right")
        if border["side"] == "all"
        else (f"w:{border['side']}",)
    )
    for side in sides:
        edge = OxmlElement(side)
        edge.set(qn("w:val"), "single")
        edge.set(qn("w:sz"), str(border["sizeEighthsPt"]))
        edge.set(qn("w:space"), str(round(space_pt)))
        edge.set(qn("w:color"), _hex_color(str(border["color"])))
        p_bdr.append(edge)


def _set_table_borders(
    table,
    *,
    top: tuple[int, str] | None = None,
    bottom: tuple[int, str] | None = None,
    left: tuple[int, str] | None = None,
    right: tuple[int, str] | None = None,
    inside_horizontal: tuple[int, str] | None = None,
    inside_vertical: tuple[int, str] | None = None,
) -> None:
    tbl_pr = table._tbl.tblPr
    borders = tbl_pr.first_child_found_in("w:tblBorders")
    if borders is None:
        borders = OxmlElement("w:tblBorders")
        tbl_pr.append(borders)

    values = {
        "top": top,
        "left": left,
        "bottom": bottom,
        "right": right,
        "insideH": inside_horizontal,
        "insideV": inside_vertical,
    }
    for side, value in values.items():
        tag = f"w:{side}"
        element = borders.find(qn(tag))
        if element is None:
            element = OxmlElement(tag)
            borders.append(element)
        if value is None:
            element.set(qn("w:val"), "nil")
            continue
        size, color = value
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), str(size))
        element.set(qn("w:space"), "0")
        element.set(qn("w:color"), _hex_color(color))


def _set_table_width(table) -> None:
    tbl_pr = table._tbl.tblPr
    width = tbl_pr.first_child_found_in("w:tblW")
    if width is None:
        width = OxmlElement("w:tblW")
        tbl_pr.append(width)
    width.set(qn("w:w"), "5000")
    width.set(qn("w:type"), "pct")


def _set_table_cell_margins(
    table,
    *,
    top: int,
    right: int,
    bottom: int,
    left: int,
) -> None:
    tbl_pr = table._tbl.tblPr
    margins = tbl_pr.first_child_found_in("w:tblCellMar")
    if margins is None:
        margins = OxmlElement("w:tblCellMar")
        tbl_pr.append(margins)
    for side, value in (
        ("top", top),
        ("left", left),
        ("bottom", bottom),
        ("right", right),
    ):
        tag = f"w:{side}"
        element = margins.find(qn(tag))
        if element is None:
            element = OxmlElement(tag)
            margins.append(element)
        element.set(qn("w:w"), str(value))
        element.set(qn("w:type"), "dxa")


def _set_cell_bottom_border(cell, size_eighths_pt: int, color: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    borders = tc_pr.first_child_found_in("w:tcBorders")
    if borders is None:
        borders = OxmlElement("w:tcBorders")
        tc_pr.append(borders)
    bottom = borders.find(qn("w:bottom"))
    if bottom is None:
        bottom = OxmlElement("w:bottom")
        borders.append(bottom)
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), str(size_eighths_pt))
    bottom.set(qn("w:space"), "0")
    bottom.set(qn("w:color"), _hex_color(color))


class NumberingManager:
    def __init__(self, document: Document, theme: dict) -> None:
        self.numbering = document.part.numbering_part.element
        self.theme = theme
        abstract_ids = [
            int(element.get(qn("w:abstractNumId")))
            for element in self.numbering.findall(qn("w:abstractNum"))
        ]
        num_ids = [
            int(element.get(qn("w:numId")))
            for element in self.numbering.findall(qn("w:num"))
        ]
        self.next_abstract_id = max(abstract_ids, default=-1) + 1
        self.next_num_id = max(num_ids, default=0) + 1

    def _abstract_number(self, kind: str) -> int:
        abstract_id = self.next_abstract_id
        self.next_abstract_id += 1
        abstract = OxmlElement("w:abstractNum")
        abstract.set(qn("w:abstractNumId"), str(abstract_id))
        multi = OxmlElement("w:multiLevelType")
        multi.set(qn("w:val"), "hybridMultilevel")
        abstract.append(multi)

        for level in range(9):
            lvl = OxmlElement("w:lvl")
            lvl.set(qn("w:ilvl"), str(level))

            start = OxmlElement("w:start")
            start.set(qn("w:val"), "1")
            lvl.append(start)

            number_format = OxmlElement("w:numFmt")
            number_format.set(qn("w:val"), kind)
            lvl.append(number_format)

            text = OxmlElement("w:lvlText")
            text.set(qn("w:val"), "•" if kind == "bullet" else f"%{level + 1}.")
            lvl.append(text)

            justification = OxmlElement("w:lvlJc")
            justification.set(qn("w:val"), "left")
            lvl.append(justification)

            p_pr = OxmlElement("w:pPr")
            indent = OxmlElement("w:ind")
            indent.set(qn("w:left"), str(420 * (level + 1)))
            indent.set(qn("w:hanging"), "240")
            p_pr.append(indent)
            lvl.append(p_pr)

            r_pr = OxmlElement("w:rPr")
            fonts = self.theme["documentDefaults"]["fonts"]
            _set_rfonts(r_pr, fonts)
            lvl.append(r_pr)
            abstract.append(lvl)

        first_num = self.numbering.find(qn("w:num"))
        if first_num is None:
            self.numbering.append(abstract)
        else:
            first_num.addprevious(abstract)
        return abstract_id

    def new_numbering(self, ordered: bool) -> int:
        abstract_id = self._abstract_number("decimal" if ordered else "bullet")
        num_id = self.next_num_id
        self.next_num_id += 1
        num = OxmlElement("w:num")
        num.set(qn("w:numId"), str(num_id))
        abstract = OxmlElement("w:abstractNumId")
        abstract.set(qn("w:val"), str(abstract_id))
        num.append(abstract)
        self.numbering.append(num)
        return num_id

    @staticmethod
    def apply(paragraph, num_id: int, level: int) -> None:
        p_pr = paragraph._p.get_or_add_pPr()
        num_pr = OxmlElement("w:numPr")
        ilvl = OxmlElement("w:ilvl")
        ilvl.set(qn("w:val"), str(level))
        num = OxmlElement("w:numId")
        num.set(qn("w:val"), str(num_id))
        num_pr.append(ilvl)
        num_pr.append(num)
        p_pr.append(num_pr)
        paragraph.paragraph_format.left_indent = Pt(21 * (level + 1))
        paragraph.paragraph_format.first_line_indent = Pt(-12)


class DocumentBuilder:
    def __init__(self, theme_path: str | Path | None = None) -> None:
        self.theme = load_theme(theme_path)
        self.document = Document()
        self.styles_by_id: dict[str, object] = {}
        self._configure_page()
        self._configure_theme()
        self._configure_document_defaults()
        self._configure_styles()
        self.numbering = NumberingManager(self.document, self.theme)

    @property
    def content_width_pt(self) -> float:
        page = self.theme["page"]
        return twips_to_pt(
            page["widthTwips"]
            - page["marginsTwips"]["left"]
            - page["marginsTwips"]["right"]
        )

    def _configure_page(self) -> None:
        section = self.document.sections[0]
        page = self.theme["page"]
        section.page_width = Pt(twips_to_pt(page["widthTwips"]))
        section.page_height = Pt(twips_to_pt(page["heightTwips"]))
        section.top_margin = Pt(twips_to_pt(page["marginsTwips"]["top"]))
        section.right_margin = Pt(twips_to_pt(page["marginsTwips"]["right"]))
        section.bottom_margin = Pt(twips_to_pt(page["marginsTwips"]["bottom"]))
        section.left_margin = Pt(twips_to_pt(page["marginsTwips"]["left"]))

    def _configure_theme(self) -> None:
        for relationship in self.document.part.rels.values():
            if relationship.reltype == RT.THEME:
                _configure_theme_fonts(
                    relationship.target_part,
                    self.theme["styles"]["title"]["fonts"],
                    self.theme["documentDefaults"]["fonts"],
                )
                return
        raise RuntimeError("DOCX package is missing a theme part")

    def _find_style(self, style_id: str):
        for style in self.document.styles:
            if style.style_id == style_id:
                return style
        return None

    def _configure_document_defaults(self) -> None:
        styles = self.document.styles.element
        doc_defaults = styles.find(qn("w:docDefaults"))
        if doc_defaults is None:
            doc_defaults = OxmlElement("w:docDefaults")
            styles.insert(0, doc_defaults)

        run_defaults = doc_defaults.find(qn("w:rPrDefault"))
        if run_defaults is None:
            run_defaults = OxmlElement("w:rPrDefault")
            doc_defaults.insert(0, run_defaults)
        run_properties = run_defaults.find(qn("w:rPr"))
        if run_properties is None:
            run_properties = OxmlElement("w:rPr")
            run_defaults.append(run_properties)

        defaults = self.theme["documentDefaults"]
        _set_rfonts(run_properties, defaults["fonts"])
        _set_language(run_properties, defaults["language"])
        for tag in ("w:sz", "w:szCs"):
            size = run_properties.find(qn(tag))
            if size is None:
                size = OxmlElement(tag)
                run_properties.append(size)
            size.set(qn("w:val"), str(defaults["sizeHalfPoints"]))
        color = run_properties.find(qn("w:color"))
        if color is None:
            color = OxmlElement("w:color")
            run_properties.append(color)
        color.set(qn("w:val"), _hex_color(defaults["color"]))

        paragraph_defaults = doc_defaults.find(qn("w:pPrDefault"))
        if paragraph_defaults is None:
            paragraph_defaults = OxmlElement("w:pPrDefault")
            doc_defaults.append(paragraph_defaults)
        paragraph_properties = paragraph_defaults.find(qn("w:pPr"))
        if paragraph_properties is None:
            paragraph_properties = OxmlElement("w:pPr")
            paragraph_defaults.append(paragraph_properties)
        spacing = paragraph_properties.find(qn("w:spacing"))
        if spacing is None:
            spacing = OxmlElement("w:spacing")
            paragraph_properties.append(spacing)
        spacing.set(qn("w:before"), "0")
        spacing.set(qn("w:after"), "0")
        spacing.set(
            qn("w:line"),
            str(self.theme["styles"]["body"]["lineSpacing"]["exactTwips"]),
        )
        spacing.set(qn("w:lineRule"), "exact")

    def _ensure_style(self, spec: dict):
        style = self._find_style(spec["styleId"])
        style_type = WD_STYLE_TYPE.PARAGRAPH
        if spec["type"] == "character":
            style_type = WD_STYLE_TYPE.CHARACTER
        if style is None:
            style = self.document.styles.add_style(spec["name"], style_type)
            style.element.set(qn("w:styleId"), spec["styleId"])
        if style.type == WD_STYLE_TYPE.PARAGRAPH and spec["styleId"].startswith("Pilcrow"):
            style.base_style = self.document.styles["Normal"]
        style.hidden = False
        style.quick_style = True
        return style

    def _apply_style(self, style, spec: dict) -> None:
        r_pr = style.element.get_or_add_rPr()
        _set_rfonts(r_pr, spec["fonts"])
        _set_language(r_pr, self.theme["documentDefaults"]["language"])

        style.font.name = spec["fonts"]["latin"]
        style.font.size = Pt(spec["sizePt"])
        size_cs = r_pr.find(qn("w:szCs"))
        if size_cs is None:
            size_cs = OxmlElement("w:szCs")
            r_pr.append(size_cs)
        size_cs.set(qn("w:val"), str(spec["sizeHalfPoints"]))
        style.font.bold = spec["bold"]
        style.font.italic = False
        style.font.underline = bool(spec.get("underline", False))
        color = spec.get("color", self.theme["documentDefaults"]["color"])
        style.font.color.rgb = RGBColor.from_string(_hex_color(color))
        letter_spacing = r_pr.find(qn("w:spacing"))
        if letter_spacing is not None:
            r_pr.remove(letter_spacing)

        if spec["type"] != "paragraph":
            return

        paragraph_format = style.paragraph_format
        paragraph_format.alignment = ALIGNMENTS[spec["alignment"]]
        paragraph_format.line_spacing = Pt(
            twips_to_pt(spec["lineSpacing"]["exactTwips"])
        )
        paragraph_format.space_before = Pt(twips_to_pt(spec["spaceBeforeTwips"]))
        paragraph_format.space_after = Pt(twips_to_pt(spec["spaceAfterTwips"]))
        paragraph_format.first_line_indent = Pt(
            twips_to_pt(spec["firstLineIndentTwips"])
        )
        if spec.get("leftIndentTwips") is not None:
            paragraph_format.left_indent = Pt(twips_to_pt(spec["leftIndentTwips"]))
        if spec.get("rightIndentTwips") is not None:
            paragraph_format.right_indent = Pt(twips_to_pt(spec["rightIndentTwips"]))
        paragraph_format.keep_with_next = spec["keepNext"]
        paragraph_format.widow_control = spec["widowControl"]

        p_pr = style.element.get_or_add_pPr()
        _add_cjk_paragraph_properties(p_pr)
        if spec.get("border") is not None:
            space = 4
            if spec.get("paddingLeftTwips") is not None:
                space = round(twips_to_pt(spec["paddingLeftTwips"]))
            _add_style_border(style.element, spec["border"], space)
        else:
            existing_border = p_pr.find(qn("w:pBdr"))
            if existing_border is not None:
                p_pr.remove(existing_border)

    def _configure_styles(self) -> None:
        for style_id, spec in self.theme["styles"].items():
            style = self._ensure_style(spec)
            self._apply_style(style, spec)
            self.styles_by_id[style_id] = style

    def style(self, style_id: str):
        return self.styles_by_id[style_id]

    def _add_hyperlink(
        self,
        paragraph,
        text: str,
        url: str,
    ) -> None:
        relationship_id = paragraph.part.relate_to(
            url,
            RT.HYPERLINK,
            is_external=True,
        )
        hyperlink = OxmlElement("w:hyperlink")
        hyperlink.set(qn("r:id"), relationship_id)
        run = paragraph.add_run(text)
        run.style = self.style("link")
        paragraph._p.remove(run._r)
        hyperlink.append(run._r)
        paragraph._p.append(hyperlink)

    def _add_inline(self, paragraph, content: InlineContent) -> None:
        if isinstance(content, str):
            paragraph.add_run(content)
            return
        for part in content:
            if isinstance(part, Text):
                run = paragraph.add_run(part.value)
                if part.bold:
                    run.bold = True
                if part.italic:
                    run.italic = True
            elif isinstance(part, InlineCode):
                run = paragraph.add_run(part.value)
                run.style = self.style("inlineCode")
            elif isinstance(part, Link):
                self._add_hyperlink(paragraph, part.value, part.url)
            elif isinstance(part, InlineMath):
                paragraph._p.append(latex_to_omml(part.latex))
            else:
                raise TypeError(f"Unsupported inline part: {type(part)!r}")

    def add_paragraph(
        self,
        content: InlineContent | None = None,
        style_id: str = "body",
    ):
        paragraph = self.document.add_paragraph(style=self.style(style_id))
        if content is not None:
            self._add_inline(paragraph, content)
        return paragraph

    def add_body(self, content: InlineContent):
        return self.add_paragraph(content, "body")

    def add_title_block(
        self,
        title: str,
        subtitle: str | None = None,
        author: str | None = None,
        date: str | None = None,
    ) -> None:
        self.add_paragraph(title, "title")
        if subtitle:
            self.add_paragraph(subtitle, "subtitle")
        metadata = " · ".join(value for value in (author, date) if value)
        if metadata:
            self.add_paragraph(metadata, "meta")
        self.document.core_properties.title = title
        if author:
            self.document.core_properties.author = author

    def add_heading(self, level: int, text: str):
        if level not in (1, 2, 3, 4):
            raise ValueError("Only heading levels 1 through 4 are supported.")
        return self.add_paragraph(text, f"h{level}")

    def add_quote(self, text: InlineContent):
        return self.add_paragraph(text, "quote")

    def add_list(
        self,
        items: Sequence[tuple[int, InlineContent]],
        *,
        ordered: bool = False,
    ) -> None:
        num_id = self.numbering.new_numbering(ordered)
        for level, content in items:
            paragraph = self.document.add_paragraph(style=self.style("list"))
            self._add_inline(paragraph, content)
            self.numbering.apply(paragraph, num_id, level)

    def add_bullet_list(self, items: Sequence[InlineContent]) -> None:
        self.add_list([(0, item) for item in items], ordered=False)

    def add_numbered_list(self, items: Sequence[InlineContent]) -> None:
        self.add_list([(0, item) for item in items], ordered=True)

    def add_code_block(self, code: str, language: str | None = None) -> None:
        table = self.document.add_table(rows=1, cols=1)
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        table.autofit = True
        _set_table_width(table)
        code_theme = self.theme["codeBlock"]
        _set_table_borders(
            table,
            top=(
                code_theme["borderSizeEighthsPt"],
                code_theme["borderColor"],
            ),
            bottom=(
                code_theme["borderSizeEighthsPt"],
                code_theme["borderColor"],
            ),
            left=(
                code_theme["borderSizeEighthsPt"],
                code_theme["borderColor"],
            ),
            right=(
                code_theme["borderSizeEighthsPt"],
                code_theme["borderColor"],
            ),
        )
        _set_table_cell_margins(
            table,
            top=code_theme["paddingTopTwips"],
            right=code_theme["paddingRightTwips"],
            bottom=code_theme["paddingBottomTwips"],
            left=code_theme["paddingLeftTwips"],
        )
        cell = table.cell(0, 0)
        paragraph = cell.paragraphs[0]
        paragraph.style = self.style("codeBlock")
        syntax = self.theme["syntaxHighlighting"]
        for text, category in highlight_code(
            code.rstrip("\n"),
            language,
            self.theme["syntaxScopes"],
        ):
            run = paragraph.add_run(text)
            run.font.no_proof = True
            if category is not None:
                run.font.color.rgb = RGBColor.from_string(
                    _hex_color(syntax[category])
                )
                if category == "comment":
                    run.italic = True

    def add_figure(
        self,
        path: str | Path,
        caption: InlineContent,
        width_mm: float | None = None,
        height_mm: float | None = None,
    ) -> None:
        image = Image.from_file(str(Path(path).resolve()))
        size = fit_figure_size(
            image.px_width * 25.4 / 96,
            image.px_height * 25.4 / 96,
            width_mm=width_mm,
            height_mm=height_mm,
        )
        paragraph = self.add_paragraph(style_id="figure")
        paragraph.paragraph_format.line_spacing = 1.0
        paragraph.add_run().add_picture(
            str(Path(path).resolve()),
            width=Mm(size.width_mm),
            height=Mm(size.height_mm),
        )
        self.add_paragraph(caption, "figureCaption")

    def add_mermaid(
        self,
        source: str,
        caption: InlineContent | None = None,
        width_mm: float | None = None,
        height_mm: float | None = None,
    ) -> None:
        asset = ensure_mermaid_asset(source)
        size = fit_mermaid_size(
            asset,
            width_mm=width_mm,
            height_mm=height_mm,
        )
        for message in mermaid_size_warnings(size):
            warnings.warn(message, RuntimeWarning, stacklevel=2)
        paragraph = self.add_paragraph(style_id="figure")
        paragraph.paragraph_format.line_spacing = 1.0
        paragraph.add_run().add_picture(
            str(asset.png_path),
            width=Mm(size.width_mm),
            height=Mm(size.height_mm),
        )
        attach_svg_picture(self.document, paragraph, asset)
        if caption is not None:
            self.add_paragraph(caption, "figureCaption")

    def add_table(
        self,
        caption: InlineContent | None,
        headers: Sequence[InlineContent],
        rows: Sequence[Sequence[InlineContent]],
    ) -> None:
        if caption is not None:
            self.add_paragraph(caption, "tableCaption")

        table = self.document.add_table(rows=1, cols=len(headers))
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        table.autofit = True
        _set_table_width(table)
        table_theme = self.theme["table"]
        _set_table_borders(
            table,
            top=(
                table_theme["borderTop"]["sizeEighthsPt"],
                table_theme["borderTop"]["color"],
            ),
            bottom=(
                table_theme["borderBottom"]["sizeEighthsPt"],
                table_theme["borderBottom"]["color"],
            ),
        )
        _set_table_cell_margins(
            table,
            top=table_theme["cellPaddingTwips"],
            right=table_theme["cellPaddingTwips"],
            bottom=table_theme["cellPaddingTwips"],
            left=table_theme["cellPaddingTwips"],
        )

        header_row = table.rows[0]
        header_properties = header_row._tr.get_or_add_trPr()
        header_flag = OxmlElement("w:tblHeader")
        header_properties.append(header_flag)
        for index, content in enumerate(headers):
            cell = header_row.cells[index]
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.TOP
            paragraph = cell.paragraphs[0]
            paragraph.style = self.style("table")
            paragraph.paragraph_format.space_after = Pt(0)
            self._add_inline(paragraph, content)
            for run in paragraph.runs:
                run.bold = True
            _set_cell_bottom_border(
                cell,
                table_theme["borderHeader"]["sizeEighthsPt"],
                table_theme["borderHeader"]["color"],
            )

        for row_content in rows:
            row = table.add_row()
            row_properties = row._tr.get_or_add_trPr()
            cant_split = OxmlElement("w:cantSplit")
            row_properties.append(cant_split)
            for index, content in enumerate(row_content):
                cell = row.cells[index]
                cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.TOP
                paragraph = cell.paragraphs[0]
                paragraph.style = self.style("table")
                paragraph.paragraph_format.space_after = Pt(0)
                self._add_inline(paragraph, content)

    def add_display_math(self, latex: str) -> None:
        paragraph = self.add_paragraph(style_id="math")
        paragraph.paragraph_format.line_spacing = 1.0
        o_math_para = OxmlElement("m:oMathPara")
        o_math_para.append(latex_to_omml(latex))
        paragraph._p.append(o_math_para)

    def add_rule(self) -> None:
        self.add_paragraph(style_id="rule")

    def save(self, path: str | Path) -> Path:
        output = Path(path).resolve()
        output.parent.mkdir(parents=True, exist_ok=True)
        self.document.save(output)
        return output


def find_soffice() -> str:
    candidates = [
        os.environ.get("SOFFICE_BIN"),
        "/Applications/LibreOffice.app/Contents/MacOS/soffice",
        shutil.which("libreoffice"),
        shutil.which("soffice"),
        str(PROJECT_ROOT / "tools" / "bin" / "soffice"),
    ]
    for candidate in candidates:
        if candidate and Path(candidate).exists():
            return candidate
    raise RuntimeError("LibreOffice executable not found. Set SOFFICE_BIN.")


def convert_to_pdf(docx_path: str | Path, output_dir: str | Path | None = None) -> Path:
    source = Path(docx_path).resolve()
    target_dir = Path(output_dir).resolve() if output_dir else source.parent
    target_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="pilcrow-docx-profile-") as profile:
        command = [
            find_soffice(),
            f"-env:UserInstallation={Path(profile).as_uri()}",
            "--headless",
            "--convert-to",
            "pdf",
            "--outdir",
            str(target_dir),
            str(source),
        ]
        subprocess.run(command, check=True)
    output = target_dir / f"{source.stem}.pdf"
    if not output.exists():
        raise RuntimeError(f"LibreOffice did not produce {output}")
    return output
