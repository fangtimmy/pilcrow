from __future__ import annotations

import mathml2omml
from latex2mathml.converter import convert as latex_to_mathml
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import qn

MATH_NS = "http://schemas.openxmlformats.org/officeDocument/2006/math"


def _normalize_omml(root) -> None:
    # The converter represents MathML rows as OMML boxes, which LibreOffice
    # renders as visible placeholders. Rows carry no meaning here, so unwrap them.
    for box in list(root.iter(qn("m:box"))):
        content = box.find(qn("m:e"))
        parent = box.getparent()
        if content is None or parent is None:
            continue
        index = parent.index(box)
        for child in list(content):
            parent.insert(index, child)
            index += 1
        parent.remove(box)

    # LibreOffice requires an explicit hidden degree for square roots.
    for radical in root.iter(qn("m:rad")):
        if radical.find(qn("m:deg")) is not None:
            continue
        properties = OxmlElement("m:radPr")
        degree_hidden = OxmlElement("m:degHide")
        degree_hidden.set(qn("m:val"), "1")
        properties.append(degree_hidden)
        radical.insert(0, OxmlElement("m:deg"))
        radical.insert(0, properties)


def latex_to_omml(latex: str) -> object:
    mathml = latex_to_mathml(latex)
    omml = mathml2omml.convert(mathml)
    wrapped = f'<root xmlns:m="{MATH_NS}">{omml}</root>'
    root = parse_xml(wrapped)
    _normalize_omml(root)
    return root[0]
