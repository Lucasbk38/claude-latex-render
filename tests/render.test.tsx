import { expect, test } from 'claude-code/testing'

// A 1x1 PNG stands for what render.sh writes.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='

const FORMULA = String.raw`$$\dot x_c = \underbrace{\begin{bmatrix} A - LC & -BK_z \\ 0 & 0\end{bmatrix}}_{A_K} x_c$$`

const message = (text: string, surface: 'terminal' | 'desktop' = 'terminal') => ({
  plugin: 'latex-render',
  surface,
  component: 'AssistantMessage',
  requestId: 'm1',
  props: { text, isFirstOfReply: true },
}) as const

const engine = (on: any, png = true) => {
  on('env.get', () => ({ value: '/home/test' }))
  on('fs.exists', (_: unknown, e: { path: string }) => ({ value: png && e.path.endsWith('.png') }))
  on('fs.read', () => ({ value: { base64: PNG } }))
  on('fs.write', () => ({ value: undefined }))
  on('process.run', () => ({ value: png
    ? { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false }
    : { exitCode: 1, stdout: '', stderr: '! Undefined control sequence.', isStdoutTruncated: false, isStderrTruncated: false } }))
  // The engine's own row: its text, so a test reads what it was handed.
  on('ui.render', ($: any, e: any) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine: {e.props.text}</Text>
  })
}

test('display math becomes a picture between the prose', async ($, on) => {
  engine(on)
  const ui = await $.ui.mount(message(`Le compensateur :\n${FORMULA}\navec $\\theta_{ref}$ la consigne.`))
  expect((await ui.find({ type: 'Text', text: /engine: Le compensateur/ }))).toBeDefined()
  const img = await ui.find({ type: 'Image' })
  expect(img).toBeDefined()
  expect(String(img?.props.alt)).toContain('ẋ_c')
  expect(await ui.find({ type: 'Markdown', text: /avec θ_ref la consigne/ })).toBeDefined()
  await ui.unmount()
})

test('inline math alone is rewritten as Unicode in the engine row', async ($, on) => {
  engine(on)
  const ui = await $.ui.mount(message('Gain $K_1 \\le \\alpha$ and costs $5 or $10.'))
  expect((await ui.find({ type: 'Text' }))?.text).toBe('engine: Gain K₁ ≤ α and costs $5 or $10.')
  await ui.unmount()
})

test('a formula LaTeX refuses falls back to Unicode text', async ($, on) => {
  engine(on, false)
  const ui = await $.ui.mount(message(`x\n$$\\foo{x}^2$$`))
  expect(await ui.find({ type: 'Text', text: /Undefined control sequence/ })).toBeDefined()
  await ui.unmount()
})

test('other surfaces get the engine row untouched', async ($, on) => {
  engine(on)
  const ui = await $.ui.mount(message(FORMULA, 'desktop'))
  expect((await ui.find({ type: 'Text' }))?.text).toBe(`engine: ${FORMULA}`)
  await ui.unmount()
})
