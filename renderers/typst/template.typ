#import sys.inputs.at(
  "pilcrow-theme",
  default: "../../themes/generated/plain-office-cn/theme.typ",
): pc-theme

#let pc-black = rgb(pc-theme.color.text)
// Calibrate Dream Han Serif text to an approximate 18.9pt baseline interval.
#let pc-body-leading = 11.25pt
#let pc-code-leading = 7.3pt
#let pc-heading-weight = 721
#let pc-list-indent = 15.4pt
#let pc-image-max-height = 205mm
// Adapter overrides are calibrated against PDF text bounding boxes.
#let pc-heading-above = (1.8pt, 7.9pt, 4.5pt, 8.5pt)
#let pc-heading-below = (12.95pt, 12.5pt, 9.9pt, 8.95pt)
#let pc-quote-above = -2.5pt
#let pc-code-above = 11.7pt
#let pc-list-above = 17.5pt
#let pc-title-below = 26pt
#let pc-subtitle-below = 26.4pt
#let pc-meta-below = 21.6pt

#let pilcrow-code-frame(body) = block(
  width: 100%,
  above: pc-theme.typography.codeBlock.spaceBefore + pc-code-above,
  below: pc-theme.typography.codeBlock.spaceAfter,
  inset: (
    top: pc-theme.typography.codeBlock.paddingTop,
    right: pc-theme.typography.codeBlock.paddingRight,
    bottom: pc-theme.typography.codeBlock.paddingBottom,
    left: pc-theme.typography.codeBlock.paddingLeft,
  ),
  stroke: pc-theme.typography.codeBlock.borderWidth
    + rgb(pc-theme.typography.codeBlock.borderColor),
  fill: rgb(pc-theme.typography.codeBlock.background),
  {
    set par(leading: pc-code-leading, first-line-indent: 0pt, justify: false)
    set text(
      font: pc-theme.typography.codeBlock.font,
      size: pc-theme.typography.codeBlock.size,
      weight: pc-theme.typography.codeBlock.weight,
      fill: pc-black,
    )
    body
  },
)

#let pilcrow-code-block(body) = pilcrow-code-frame(body)

#let pilcrow-caption(
  body,
  space-before: pc-theme.typography.caption.spaceBefore,
  space-after: pc-theme.typography.caption.spaceAfter,
) = block(
  width: 100%,
  above: space-before,
  below: space-after,
  align(center, text(
    font: pc-theme.typography.caption.font,
    size: pc-theme.typography.caption.size,
    weight: pc-theme.typography.caption.weight,
    body,
  )),
)

#let pilcrow-table(caption: none, columns: auto, header: (), rows: ()) = block(
  width: 100%,
  above: pc-theme.typography.table.spaceBefore,
  below: pc-theme.typography.table.spaceAfter,
  breakable: false,
  {
    if caption != none {
      pilcrow-caption(caption, space-before: 0pt)
    }
    set text(
      font: pc-theme.typography.table.font,
      size: pc-theme.typography.table.size,
      weight: pc-theme.typography.table.weight,
    )
    set par(
      leading: 5.7pt,
      first-line-indent: 0pt,
      justify: false,
    )
    table(
      columns: columns,
      stroke: none,
      inset: (
        x: pc-theme.typography.table.cellPadding,
        y: pc-theme.typography.table.cellPadding,
      ),
      align: left + horizon,
      table.hline(stroke: pc-theme.typography.table.borderTop + pc-black),
      table.header(..header.map(cell => text(
        weight: pc-theme.typography.table.headerWeight,
        cell,
      ))),
      table.hline(stroke: pc-theme.typography.table.borderHeader + pc-black),
      ..rows.flatten(),
      table.hline(stroke: pc-theme.typography.table.borderBottom + pc-black),
    )
  },
)

#let pilcrow-figure(
  source,
  caption: none,
  width: none,
  height: none,
) = block(
  width: 100%,
  above: pc-theme.typography.image.spaceBefore,
  below: pc-theme.typography.image.spaceAfter,
  breakable: false,
  {
    layout(size => {
      let natural = measure(image(source))
      let requested-scale = if width == none and height == none {
        1
      } else if height == none {
        width / natural.width
      } else if width == none {
        height / natural.height
      } else {
        calc.min(width / natural.width, height / natural.height)
      }
      let requested-width = natural.width * requested-scale
      let requested-height = natural.height * requested-scale
      let max-width = (
        size.width * pc-theme.typography.image.maxWidthPercent / 100
      )
      let cap-scale = calc.min(
        1,
        max-width / requested-width,
        pc-image-max-height / requested-height,
      )
      let scale = requested-scale * cap-scale
      align(center)[
        #image(source, width: natural.width * scale)
        #if caption != none {
          v(pc-theme.typography.caption.spaceBefore)
          text(
            font: pc-theme.typography.caption.font,
            size: pc-theme.typography.caption.size,
            weight: pc-theme.typography.caption.weight,
            caption,
          )
        }
      ]
    })
  },
)

#let pilcrow-rule = block(
  above: pc-theme.typography.rule.spaceBefore,
  below: pc-theme.typography.rule.spaceAfter,
  line(
    length: 100%,
    stroke: pc-theme.typography.rule.width + rgb(pc-theme.typography.rule.color),
  ),
)

#let pilcrow-document(
  title: none,
  subtitle: none,
  author: none,
  date: none,
  body,
) = {
  set page(
    width: pc-theme.page.width,
    height: pc-theme.page.height,
    margin: pc-theme.page.margin,
    fill: rgb(pc-theme.color.page),
  )

  set text(
    font: pc-theme.font.body,
    size: pc-theme.typography.body.size,
    weight: pc-theme.typography.body.weight,
    fill: pc-black,
    lang: "zh",
    region: "cn",
    hyphenate: false,
    overhang: false,
  )
  set raw(theme: none)
  set par(
    leading: pc-body-leading,
    spacing: pc-body-leading,
    first-line-indent: (
      amount: pc-theme.typography.body.firstLineIndent,
      all: true,
    ),
    justify: true,
  )

  set heading(numbering: none)
  show heading.where(level: 1): it => block(
    above: pc-theme.typography.h1.spaceBefore + pc-heading-above.at(0),
    below: pc-theme.typography.h1.spaceAfter + pc-heading-below.at(0),
    sticky: true,
    text(
      font: pc-theme.typography.h1.font,
      size: pc-theme.typography.h1.size,
      weight: pc-heading-weight,
      it.body,
    ),
  )
  show heading.where(level: 2): it => block(
    above: pc-theme.typography.h2.spaceBefore + pc-heading-above.at(1),
    below: pc-theme.typography.h2.spaceAfter + pc-heading-below.at(1),
    sticky: true,
    text(
      font: pc-theme.typography.h2.font,
      size: pc-theme.typography.h2.size,
      weight: pc-heading-weight,
      it.body,
    ),
  )
  show heading.where(level: 3): it => block(
    above: pc-theme.typography.h3.spaceBefore + pc-heading-above.at(2),
    below: pc-theme.typography.h3.spaceAfter + pc-heading-below.at(2),
    sticky: true,
    text(
      font: pc-theme.typography.h3.font,
      size: pc-theme.typography.h3.size,
      weight: pc-heading-weight,
      it.body,
    ),
  )
  show heading.where(level: 4): it => block(
    above: pc-theme.typography.h4.spaceBefore + pc-heading-above.at(3),
    below: pc-theme.typography.h4.spaceAfter + pc-heading-below.at(3),
    sticky: true,
    text(
      font: pc-theme.typography.h4.font,
      size: pc-theme.typography.h4.size,
      weight: pc-heading-weight,
      it.body,
    ),
  )

  set list(
    indent: pc-list-indent,
    body-indent: 0.35em,
    spacing: pc-body-leading,
    tight: true,
  )
  set enum(
    indent: pc-list-indent,
    body-indent: 0.35em,
    spacing: pc-body-leading,
    tight: true,
    numbering: "1.",
  )
  show list: it => block(above: pc-list-above, it)

  show quote.where(block: true): it => pad(
    left: pc-theme.typography.quote.leftIndent,
    block(
      width: 100%,
      above: pc-theme.typography.quote.spaceBefore + pc-quote-above,
      below: pc-body-leading,
      inset: (left: pc-theme.typography.quote.paddingLeft),
      stroke: (
        left: pc-theme.typography.quote.borderWidth + pc-black,
      ),
      it.body,
    ),
  )

  show raw.where(block: false): set text(
    font: pc-theme.typography.inlineCode.font,
    size: pc-theme.typography.inlineCode.size,
    weight: pc-theme.typography.inlineCode.weight,
    fill: rgb(pc-theme.typography.inlineCode.color),
  )
  show raw.where(block: true): pilcrow-code-frame

  show link: it => underline(text(fill: rgb(pc-theme.typography.link.color), it))
  show math.equation.where(block: true): it => block(
    width: 100%,
    above: pc-theme.typography.math.spaceBefore,
    below: pc-theme.typography.math.spaceAfter,
    breakable: false,
    align(center, it),
  )

  if title != none {
    block(
      width: 100%,
      above: pc-theme.typography.title.spaceBefore,
      below: pc-title-below,
      align(center, text(
        font: pc-theme.typography.title.font,
        size: pc-theme.typography.title.size,
        weight: pc-heading-weight,
        title,
      )),
    )
  }
  if subtitle != none {
    block(
      width: 100%,
      above: pc-theme.typography.subtitle.spaceBefore,
      below: pc-subtitle-below,
      align(center, text(
        font: pc-theme.typography.subtitle.font,
        size: pc-theme.typography.subtitle.size,
        weight: pc-theme.typography.subtitle.weight,
        subtitle,
      )),
    )
  }
  if author != none or date != none {
    let metadata = if author != none and date != none {
      [#author · #date]
    } else if author != none {
      author
    } else {
      date
    }
    block(
      width: 100%,
      above: pc-theme.typography.caption.spaceBefore,
      below: pc-meta-below,
      align(center, text(
        font: pc-theme.typography.caption.font,
        size: pc-theme.typography.caption.size,
        weight: pc-theme.typography.caption.weight,
        metadata,
      )),
    )
  }

  body
}
