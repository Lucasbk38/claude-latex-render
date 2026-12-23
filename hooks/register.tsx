import type { EngineInterface, Register, ResolveInput } from 'claude-code'

import { normalize, split } from './split'
import { toUnicode } from './unicode'

// Draws the LaTeX of Claude's replies in the terminal: display math
// ($$...$$, \[...\], equation/align blocks) as a picture rendered by pdflatex,
// inline $...$ as Unicode text (θ, ẋ, K₁, ≤). The stored reply is unchanged
// (ctrl+o shows the source).

const VERSION = 'v2' // part of the cache key: bump when render.sh changes
const DPI = 300
const ROW_PT = 12.5 // TeX points one terminal row holds at size 1 (14 pt font, 1.25 line)

let COLOR = 'FCFCFA' // the terminal's foreground (Ghostty 0x96f)
let SIZE = 1
let CELL = 2.1 // a terminal cell's height over its width (Iosevka: 1250/600)
let INLINE = true
let DISPLAY = true

type Rendered = { png: string; w: number; h: number } | { error: string }

// Rendered formulas of this load, by cache key; a second draw of the same
// formula while the first render runs waits on the same promise.
const rendered = new Map<string, Promise<Rendered>>()

// cyrb53: a 53-bit string hash, enough to name cache files.
const hash = (s: string) => {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

// Width and height from a PNG's IHDR.
const dims = (base64: string) => {
  const s = atob(base64.slice(0, 44))
  const u32 = (at: number) => [...s.slice(at, at + 4)].reduce((n, c) => n * 256 + c.charCodeAt(0), 0)
  return s.length >= 24 && s.slice(1, 4) === 'PNG' ? { w: u32(16), h: u32(20) } : undefined
}

let cacheDir: string | undefined
const dir = async ($: EngineInterface) =>
  (cacheDir ??= `${(await $.env.get('HOME')) ?? '/tmp'}/.cache/latex-render`)

const render = ($: EngineInterface, tex: string): Promise<Rendered> => {
  const key = hash(`${VERSION}|${COLOR}|${DPI}|${tex}`)
  let job = rendered.get(key)
  if (!job) {
    job = (async (): Promise<Rendered> => {
      const base = `${await dir($)}/${key}`
      if (!(await $.fs.exists(`${base}.png`))) {
        if (await $.fs.exists(`${base}.err`)) return { error: await $.fs.read(`${base}.err`) }
        const run = await $.process.run(
          ['/bin/sh', `${$.plugin.root}/bin/render.sh`, `${base}.png`, COLOR, String(DPI)],
          { stdin: tex, timeoutMs: 20_000 },
        )
        if (run.exitCode !== 0) {
          const error = (run.stderr.split('\n').find(l => l.startsWith('!')) ?? run.stderr.trim().split('\n')[0] ?? 'LaTeX failed')
            .replace(/^!\s*/, '').slice(0, 200)
          await $.fs.write(`${base}.err`, error).catch(() => {})
          return { error }
        }
      }
      const { base64 } = await $.fs.read(`${base}.png`, { as: 'bytes' })
      const d = dims(base64)
      return d ? { png: base64, ...d } : { error: 'unreadable PNG' }
    })().catch((err: unknown) => {
      rendered.delete(key) // a crash or timeout is tried again on the next draw
      return { error: err instanceof Error ? err.message : String(err) }
    })
    rendered.set(key, job)
  }
  return job
}

// Cells for a picture of w x h pixels: its TeX size scaled to the terminal's
// text, kept within `maxCols`, the aspect ratio kept.
const fit = (w: number, h: number, maxCols: number) => {
  let rows = Math.max(1, Math.round(((h * 72) / DPI) * SIZE / ROW_PT))
  let cols = Math.max(1, Math.round((rows * CELL * w) / h))
  if (cols > maxCols) {
    cols = maxCols
    rows = Math.max(1, Math.round((cols * h) / (w * CELL)))
  }
  return { cols: Math.min(255, cols), rows: Math.min(255, rows) }
}

const formula = async ($: EngineInterface, e: ResolveInput, tex: string, width: number, n: number) => {
  if (e.surface !== 'terminal') return undefined
  const { Box, Text, Image } = $.ui.resolve(e)
  const r = await render($, normalize(tex))
  if ('error' in r) {
    return (
      <Box key={`m${n}`} flexDirection="column" paddingLeft={4}>
        <Text>{toUnicode(tex)}</Text>
        <Text dimColor>latex-render: {r.error}</Text>
      </Box>
    )
  }
  const { cols, rows } = fit(r.w, r.h, width)
  return (
    <Box key={`m${n}`} paddingLeft={Math.max(0, Math.floor((width - cols) / 2))}>
      <Image source={{ png: r.png }} columns={cols} rows={rows} alt={toUnicode(tex)} />
    </Box>
  )
}

const SECTION = {
  id: 'latex-render:math',
  scope: 'session' as const,
  text:
    '# Math in replies\n' +
    'The terminal renders LaTeX in your replies (latex-render mod). Write display equations ' +
    '(matrices, fractions, underbrace, aligned systems) as `$$ ... $$` on their own lines: each block is ' +
    'drawn as a typeset picture. Inline `$...$` is shown as Unicode text (θ, ẋ, K₁, ≤), so keep inline ' +
    'math short and simple, and move anything with \\frac, matrices or stacked scripts to a $$ block. ' +
    'Math inside code blocks is left as source.',
}

export const register: Register = (on, options) => {
  if (typeof options.color === 'string' && /^#?[0-9a-fA-F]{6}$/.test(options.color)) COLOR = options.color.replace('#', '').toUpperCase()
  if (typeof options.size === 'number' && options.size > 0) SIZE = options.size
  if (typeof options.cellRatio === 'number' && options.cellRatio > 0) CELL = options.cellRatio
  if (typeof options.inline === 'boolean') INLINE = options.inline
  if (typeof options.display === 'boolean') DISPLAY = options.display

  // Tell the model the terminal renders $$ blocks.
  on('prompt.compose', async ($, e, next) => {
    const r = await next(e)
    if (e.traits?.includes('print') || e.traits?.includes('bare')) return r
    return { sections: [...r.sections.filter(s => s.id !== SECTION.id), SECTION] }
  })

  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.isSummary) return next(e)
    const text = e.props.text
    if (!/\$|\\\[|\\\(|\\begin\{/.test(text)) return next(e)

    const inline = INLINE ? toUnicode : (t: string) => `$${t}$`
    const parts = split(text, inline).map(p => (DISPLAY || p.kind === 'md' ? p : { kind: 'md' as const, text: p.raw }))
    if (!parts.some(p => p.kind === 'math')) {
      const md = parts.map(p => (p.kind === 'md' ? p.text : p.raw)).join('\n\n')
      return md === text ? next(e) : next({ ...e, props: { ...e.props, text: md } })
    }

    const { Box, Text, Markdown } = $.ui.resolve(e)
    const width = Math.max(10, (e.viewport?.columns ?? 80) - 4) // the reply's indent and a margin
    const items = []
    for (const [n, p] of parts.entries()) {
      const top = n === 0 ? 0 : 1
      if (p.kind === 'md') {
        items.push(n === 0
          ? await next({ ...e, props: { ...e.props, text: p.text } })
          : <Box key={`t${n}`} paddingLeft={2} marginTop={top}><Markdown text={p.text} /></Box>)
      } else if (n === 0 && e.props.isFirstOfReply) {
        // The reply opens on a formula: keep the bullet beside it.
        items.push(
          <Box key="b">
            <Text>⏺ </Text>
            {await formula($, e, p.tex, width, n)}
          </Box>,
        )
      } else {
        items.push(<Box key={`f${n}`} marginTop={top}>{await formula($, e, p.tex, width, n)}</Box>)
      }
    }
    return <Box flexDirection="column">{items}</Box>
  })
}
