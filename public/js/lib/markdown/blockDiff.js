// Pure helpers for block-level incremental Markdown rendering and diffing.

const VOID_HTML_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr'
])

const DATA_LINE_ATTR_RE = / data-(start|end)line="(\d+)"/g
const HTML_COMMENT_RE = /<!--[\s\S]*?-->/g
const HTML_RAW_BLOCK_RE = /<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi
const HTML_TAG_RE = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)(?:\s[^<>]*?)?(\/?)>/g

export function partitionMarkdownTokens (tokens) {
  const blocks = []
  let start = 0
  let depth = 0
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    depth += token.nesting
    if (depth <= 0) {
      depth = 0
      blocks.push(tokens.slice(start, i + 1))
      start = i + 1
    }
  }
  if (start < tokens.length) {
    blocks.push(tokens.slice(start))
  }
  return blocks
}

export function isHtmlBlockBalanced (html) {
  const cleaned = html.replace(HTML_COMMENT_RE, '').replace(HTML_RAW_BLOCK_RE, '')
  const stack = []
  HTML_TAG_RE.lastIndex = 0
  let match
  while ((match = HTML_TAG_RE.exec(cleaned)) !== null) {
    const isClose = match[1] === '/'
    const tag = match[2].toLowerCase()
    const isSelfClose = match[3] === '/'
    if (isSelfClose || VOID_HTML_TAGS.has(tag)) continue
    if (isClose) {
      if (stack.length === 0 || stack[stack.length - 1] !== tag) return false
      stack.pop()
    } else {
      stack.push(tag)
    }
  }
  return stack.length === 0
}

export function hasUnbalancedHtmlBlock (blocks) {
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i]
    for (let j = 0; j < block.length; j++) {
      if (block[j].type === 'html_block' && !isHtmlBlockBalanced(block[j].content)) {
        return true
      }
    }
  }
  return false
}

export function normalizeBlockKey (html, startline = null) {
  if (startline === null) {
    return html.replace(DATA_LINE_ATTR_RE, '')
  }
  return html.replace(DATA_LINE_ATTR_RE, (_, kind, val) => ` data-${kind}line="+${Number(val) - startline}"`)
}

export function getBlockStartLine (blockTokens) {
  for (let i = 0; i < blockTokens.length; i++) {
    if (blockTokens[i].map) {
      return blockTokens[i].map[0] + 1
    }
  }
  return null
}

export function blockHasTokenType (blockTokens, type) {
  for (let i = 0; i < blockTokens.length; i++) {
    if (blockTokens[i].type === type) return true
  }
  return false
}

export function computeBlockDiff (oldKeys, newKeys) {
  const oldLen = oldKeys.length
  const newLen = newKeys.length
  const minLen = Math.min(oldLen, newLen)
  let prefix = 0
  while (prefix < minLen && oldKeys[prefix] === newKeys[prefix]) {
    prefix++
  }
  let suffix = 0
  while (
    suffix < minLen - prefix &&
    oldKeys[oldLen - 1 - suffix] === newKeys[newLen - 1 - suffix]
  ) {
    suffix++
  }
  return {
    prefix,
    suffix,
    oldChangedEnd: oldLen - suffix,
    newChangedEnd: newLen - suffix
  }
}

export function shiftElementDataLines (node, delta) {
  if (!delta || !node || node.nodeType !== 1) return
  shiftAttr(node, 'data-startline', delta)
  shiftAttr(node, 'data-endline', delta)
  const descendants = node.querySelectorAll('[data-startline], [data-endline]')
  for (let i = 0; i < descendants.length; i++) {
    shiftAttr(descendants[i], 'data-startline', delta)
    shiftAttr(descendants[i], 'data-endline', delta)
  }
}

function shiftAttr (el, attr, delta) {
  const val = el.getAttribute(attr)
  if (val !== null) {
    const num = Number(val)
    if (!Number.isNaN(num)) {
      el.setAttribute(attr, String(num + delta))
    }
  }
}
