// Splits an assistant reply's markdown into prose and display math.
// Display math: $$...$$, \[...\], and \begin{equation|align|gather|multline}
// blocks. Inline $...$ and \(...\) stay in the prose and go through `inline`.
// Code fences and `code spans` are left untouched; an unclosed display block
// (a reply still streaming) is left as text.

export type Part = { kind: 'md'; text: string } | { kind: 'math'; tex: string; raw: string }

const ENV = /^\\begin\{(equation|align|gather|multline|eqnarray|displaymath)(\*?)\}/

// Inline math, pandoc's rule: `$x$` with no space just inside the dollars and
// no digit right after the closing one, so "$5 and $10" stays prose.
const INLINE = /(?<![\\$])\$(?!\s)((?:\\.|[^$\\\n])+?)(?<!\s)\$(?![\d$])|\\\(([\s\S]+?)\\\)/g

const prose = (text: string, inline: (tex: string) => string) => {
  // Keep code spans as they are.
  return text.split(/(`+[^`]*?`+)/g)
    .map((piece, i) => (i % 2 === 1 ? piece : piece.replace(INLINE, (m, a, b) => inline(a ?? b))))
    .join('')
}

export const split = (text: string, inline: (tex: string) => string): Part[] => {
  const parts: Part[] = []
  let md = ''
  const flush = () => { if (md) parts.push({ kind: 'md', text: prose(md, inline) }); md = '' }

  // Code fences first: whole blocks of lines kept verbatim.
  const chunks = text.split(/(^[ \t]*(?:```|~~~)[^\n]*\n[\s\S]*?^[ \t]*(?:```|~~~)[ \t]*$)/m)
  chunks.forEach((chunk, ci) => {
    if (ci % 2 === 1) { flush(); parts.push({ kind: 'md', text: chunk }); return }
    let i = 0
    while (i < chunk.length) {
      const rest = chunk.slice(i)
      let open = '', close = '', env = ''
      if (rest.startsWith('$$')) { open = '$$'; close = '$$' }
      else if (rest.startsWith('\\[')) { open = '\\['; close = '\\]' }
      else {
        const m = ENV.exec(rest)
        const atLineStart = i === 0 || /\n[ \t]*$/.test(chunk.slice(Math.max(0, i - 40), i))
        if (m && atLineStart) { open = m[0]; close = `\\end{${m[1]}${m[2]}}`; env = m[1] ?? "" }
      }
      // A code span: copy through its closing backticks.
      if (!open && rest[0] === '`') {
        const run = /^`+/.exec(rest)![0]
        const end = chunk.indexOf(run, i + run.length)
        const stop = end < 0 ? chunk.length : end + run.length
        md += chunk.slice(i, stop); i = stop; continue
      }
      if (!open || (i > 0 && chunk[i - 1] === '\\')) { md += chunk[i++]; continue }
      const end = chunk.indexOf(close, i + open.length)
      if (end < 0) { md += chunk.slice(i); break } // still streaming
      let tex = chunk.slice(i + open.length, end).trim()
      if (env) tex = envBody(env, tex)
      const raw = chunk.slice(i, end + close.length)
      i = end + close.length
      if (!tex) { md += raw; continue }
      flush()
      parts.push({ kind: 'math', tex, raw })
      // The line the block closed on goes on after it.
      if (chunk[i] === '\n') i++
    }
  })
  flush()
  // Prose left between two blocks that is only blank lines draws nothing.
  return parts.filter(p => p.kind === 'math' || p.text.trim() !== '' || false)
    .map(p => (p.kind === 'md' ? { ...p, text: p.text.replace(/^\n+|\s+$/g, '') } : p))
}

// An equation environment's body, ready for one display-math box: align and
// its kin become aligned/gathered, labels and tags go.
const envBody = (env: string, tex: string) => {
  const inner = env === 'align' || env === 'eqnarray' ? 'aligned' : env === 'gather' || env === 'multline' ? 'gathered' : ''
  return inner ? `\\begin{${inner}}${tex}\\end{${inner}}` : tex
}

// Prepares a display formula for the renderer: drops numbering commands and
// wraps several lines (top-level \\ or &) in aligned/gathered, which work
// inside one $\displaystyle ...$ box.
export const normalize = (tex: string) => {
  let t = tex.replace(/\\(label|tag\*?)\{[^}]*\}/g, '').replace(/\\(nonumber|notag)\b/g, '').trim()
  let depth = 0, rows = false, cols = false
  for (let i = 0; i < t.length; i++) {
    if (t.startsWith('\\begin{', i)) depth++
    else if (t.startsWith('\\end{', i)) depth--
    else if (depth === 0 && t.startsWith('\\\\', i)) { rows = true; i++ }
    else if (depth === 0 && t[i] === '&' && t[i - 1] !== '\\') cols = true
    else if (t[i] === '\\') i++
  }
  if (rows || cols) t = `\\begin{${cols ? 'aligned' : 'gathered'}}${t}\\end{${cols ? 'aligned' : 'gathered'}}`
  return t
}
