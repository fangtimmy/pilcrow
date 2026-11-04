#import "../../theme/generated/theme.typ": fd-theme

#let fd-black = rgb(fd-theme.color.text)
// Calibrate Dream Han Serif text to an approximate 18.9pt baseline interval.
#let fd-body-leading = 11.25pt
#let fd-code-leading = 7.3pt
#let fd-heading-weight = 721
#let fd-list-indent = 15.4pt
#let fd-image-max-height = 205mm
// Adapter overrides are calibrated against PDF text bounding boxes.
#let fd-heading-above = (1.8pt, 7.9pt, 4.5pt, 8.5pt)
#let fd-heading-below = (12.95pt, 12.5pt, 9.9pt, 8.95pt)
#let fd-quote-above = -2.5pt
#let fd-code-above = 11.7pt
#let fd-list-above = 17.5pt
#let fd-title-below = 26pt
#let fd-subtitle-below = 26.4pt
#let fd-meta-below = 21.6pt

#let flow-code-frame(body) = block(
  width: 100%,
  above: fd-theme.typography.codeBlock.spaceBefore + fd-code-above,
  below: fd-theme.typography.codeBlock.spaceAfter,
  inset: (
    top: fd-theme.typography.codeBlock.paddingTop,
    right: fd-theme.typography.codeBlock.paddingRight,
    bottom: fd-theme.typography.codeBlock.paddingBottom,
    left: fd-theme.typography.codeBlock.paddingLeft,
  ),
  stroke: fd-theme.typography.codeBlock.borderWidth
    + rgb(fd-theme.typography.codeBlock.borderColor),
  fill: rgb(fd-theme.typography.codeBlock.background),
  {
    set par(leading: fd-code-leading, first-line-indent: 0pt, justify: false)
    set text(
      font: fd-theme.typography.codeBlock.font,
      size: fd-theme.typography.codeBlock.size,
      weight: fd-theme.typography.codeBlock.weight,
      fill: fd-black,
    )
    body
  },
)

#let flow-code-block(body) = flow-code-frame(body)

#let flow-caption(
  body,
  space-before: fd-theme.typography.caption.spaceBefore,
  space-after: fd-theme.typography.caption.spaceAfter,
) = block(
  width: 100%,
  above: space-before,
  below: space-after,
  align(center, text(
    font: fd-theme.typography.caption.font,
    size: fd-theme.typography.caption.size,
    weight: fd-theme.typography.caption.weight,
    body,
  )),
)

#let flow-table(caption: none, columns: auto, header: (), rows: ()) = block(
  width: 100%,
  above: fd-theme.typography.table.spaceBefore,
  below: fd-theme.typography.table.spaceAfter,
  breakable: false,
  {
    if caption != none {
      flow-caption(caption, space-before: 0pt)
    }
    set text(
      font: fd-theme.typography.table.font,
      size: fd-theme.typography.table.size,
      weight: fd-theme.typography.table.weight,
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
        x: fd-theme.typography.table.cellPadding,
        y: fd-theme.typography.table.cellPadding,
      ),
      align: left + horizon,
      table.hline(stroke: fd-theme.typography.table.borderTop + fd-black),
      table.header(..header.map(cell => text(
        weight: fd-theme.typography.table.headerWeight,
        cell,
      ))),
      table.hline(stroke: fd-theme.typography.table.borderHeader + fd-black),
      ..rows.flatten(),
      table.hline(stroke: fd-theme.typography.table.borderBottom + fd-black),
    )
  },
)

#let flow-figure(
  source,
  caption: none,
  width: none,
  height: none,
) = block(
  width: 100%,
  above: fd-theme.typography.image.spaceBefore,
  below: fd-theme.typography.image.spaceAfter,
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
        size.width * fd-theme.typography.image.maxWidthPercent / 100
      )
      let cap-scale = calc.min(
        1,
        max-width / requested-width,
        fd-image-max-height / requested-height,
      )
      let scale = requested-scale * cap-scale
      align(center)[
        #image(source, width: natural.width * scale)
        #if caption != none {
          v(fd-theme.typography.caption.spaceBefore)
          text(
            font: fd-theme.typography.caption.font,
            size: fd-theme.typography.caption.size,
            weight: fd-theme.typography.caption.weight,
            caption,
          )
        }
      ]
    })
  },
)

#let flow-rule = block(
  above: fd-theme.typography.rule.spaceBefore,
  below: fd-theme.typography.rule.spaceAfter,
  line(
    length: 100%,
    stroke: fd-theme.typography.rule.width + rgb(fd-theme.typography.rule.color),
  ),
)

#let flow-document(
  title: none,
  subtitle: none,
  author: none,
  date: none,
  body,
) = {
  set page(
    width: fd-theme.page.width,
    height: fd-theme.page.height,
    margin: fd-theme.page.margin,
    fill: rgb(fd-theme.color.page),
  )

  set text(
    font: fd-theme.font.body,
    size: fd-theme.typography.body.size,
    weight: fd-theme.typography.body.weight,
    fill: fd-black,
    lang: "zh",
    region: "cn",
    hyphenate: false,
    overhang: false,
  )
  set raw(theme: none)
  set par(
    leading: fd-body-leading,
    spacing: fd-body-leading,
    first-line-indent: (
      amount: fd-theme.typography.body.firstLineIndent,
      all: true,
    ),
    justify: true,
  )

  set heading(numbering: none)
  show heading.where(level: 1): it => block(
    above: fd-theme.typography.h1.spaceBefore + fd-heading-above.at(0),
    below: fd-theme.typography.h1.spaceAfter + fd-heading-below.at(0),
    sticky: true,
    text(
      font: fd-theme.typography.h1.font,
      size: fd-theme.typography.h1.size,
      weight: fd-heading-weight,
      it.body,
    ),
  )
  show heading.where(level: 2): it => block(
    above: fd-theme.typography.h2.spaceBefore + fd-heading-above.at(1),
    below: fd-theme.typography.h2.spaceAfter + fd-heading-below.at(1),
    sticky: true,
    text(
      font: fd-theme.typography.h2.font,
      size: fd-theme.typography.h2.size,
      weight: fd-heading-weight,
      it.body,
    ),
  )
  show heading.where(level: 3): it => block(
    above: fd-theme.typography.h3.spaceBefore + fd-heading-above.at(2),
    below: fd-theme.typography.h3.spaceAfter + fd-heading-below.at(2),
    sticky: true,
    text(
      font: fd-theme.typography.h3.font,
      size: fd-theme.typography.h3.size,
      weight: fd-heading-weight,
      it.body,
    ),
  )
  show heading.where(level: 4): it => block(
    above: fd-theme.typography.h4.spaceBefore + fd-heading-above.at(3),
    below: fd-theme.typography.h4.spaceAfter + fd-heading-below.at(3),
    sticky: true,
    text(
      font: fd-theme.typography.h4.font,
      size: fd-theme.typography.h4.size,
      weight: fd-heading-weight,
      it.body,
    ),
  )

  set list(
    indent: fd-list-indent,
    body-indent: 0.35em,
    spacing: fd-body-leading,
    tight: true,
  )
  set enum(
    indent: fd-list-indent,
    body-indent: 0.35em,
    spacing: fd-body-leading,
    tight: true,
    numbering: "1.",
  )
  show list: it => block(above: fd-list-above, it)

  show quote.where(block: true): it => pad(
    left: fd-theme.typography.quote.leftIndent,
    block(
      width: 100%,
      above: fd-theme.typography.quote.spaceBefore + fd-quote-above,
      below: fd-body-leading,
      inset: (left: fd-theme.typography.quote.paddingLeft),
      stroke: (
        left: fd-theme.typography.quote.borderWidth + fd-black,
      ),
      it.body,
    ),
  )

  show raw.where(block: false): set text(
    font: fd-theme.typography.inlineCode.font,
    size: fd-theme.typography.inlineCode.size,
    weight: fd-theme.typography.inlineCode.weight,
    fill: rgb(fd-theme.typography.inlineCode.color),
  )
  show raw.where(block: true): flow-code-frame

  show link: it => underline(text(fill: rgb(fd-theme.typography.link.color), it))
  show math.equation.where(block: true): it => block(
    width: 100%,
    above: fd-theme.typography.math.spaceBefore,
    below: fd-theme.typography.math.spaceAfter,
    breakable: false,
    align(center, it),
  )

  if title != none {
    block(
      width: 100%,
      above: fd-theme.typography.title.spaceBefore,
      below: fd-title-below,
      align(center, text(
        font: fd-theme.typography.title.font,
        size: fd-theme.typography.title.size,
        weight: fd-heading-weight,
        title,
      )),
    )
  }
  if subtitle != none {
    block(
      width: 100%,
      above: fd-theme.typography.subtitle.spaceBefore,
      below: fd-subtitle-below,
      align(center, text(
        font: fd-theme.typography.subtitle.font,
        size: fd-theme.typography.subtitle.size,
        weight: fd-theme.typography.subtitle.weight,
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
      above: fd-theme.typography.caption.spaceBefore,
      below: fd-meta-below,
      align(center, text(
        font: fd-theme.typography.caption.font,
        size: fd-theme.typography.caption.size,
        weight: fd-theme.typography.caption.weight,
        metadata,
      )),
    )
  }

  body
}
