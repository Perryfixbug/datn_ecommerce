import { Fragment, type ReactNode } from "react"

// Gemini trả lời bằng markdown nhẹ: **đậm**, *nghiêng*, "* " đầu dòng và "#" tiêu đề.
// Chỉ hỗ trợ các mẫu này và dựng phần tử React, không chèn HTML thô.
const INLINE =
  /\*\*(?=\S)([\s\S]*?\S)\*\*|__(?=\S)([\s\S]*?\S)__|(?<![*\w])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![*\w])/g

const HEADING = /^\s{0,3}#{1,6}\s+(.*)$/
const STAR_BULLET = /^(\s*)[*+]\s+/

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = []
  let last = 0
  let index = 0
  for (const match of text.matchAll(INLINE)) {
    const start = match.index
    if (start > last) nodes.push(text.slice(last, start))
    const bold = match[1] ?? match[2]
    const key = `${keyPrefix}-${index++}`
    if (bold !== undefined) {
      nodes.push(<strong key={key}>{renderInline(bold, key)}</strong>)
    } else {
      nodes.push(<em key={key}>{match[3]}</em>)
    }
    last = start + match[0].length
  }
  if (last < text.length) nodes.push(text.slice(last))
  return nodes
}

export function ChatMarkdown({ text }: { text: string }) {
  const lines = text.split("\n")
  return lines.map((line, i) => {
    const heading = HEADING.exec(line)
    const content = heading
      ? [<strong key="h">{renderInline(heading[1] ?? "", `${i}h`)}</strong>]
      : renderInline(line.replace(STAR_BULLET, "$1- "), String(i))
    return (
      <Fragment key={i}>
        {content}
        {i < lines.length - 1 && "\n"}
      </Fragment>
    )
  })
}

/** Bỏ ký hiệu markdown để hiển thị bản xem trước một dòng. */
export function stripChatMarkdown(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      const heading = HEADING.exec(line)
      const body = heading
        ? (heading[1] ?? "")
        : line.replace(STAR_BULLET, "$1- ")
      return body.replace(INLINE, (_, b1, b2, em) => b1 ?? b2 ?? em ?? "")
    })
    .join("\n")
}
