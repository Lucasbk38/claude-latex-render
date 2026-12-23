// LaTeX math -> plain Unicode text, for inline `$...$` (θ, ẋ, K₁, ≤, ℝⁿ).
// A small recursive reader: groups, commands with arguments, ^ and _.
// Anything it does not know keeps its name without the backslash.

const SYM: Record<string, string> = {
  // Greek
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ϵ', varepsilon: 'ε', zeta: 'ζ', eta: 'η',
  theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π',
  varpi: 'ϖ', rho: 'ρ', varrho: 'ϱ', sigma: 'σ', varsigma: 'ς', tau: 'τ', upsilon: 'υ', phi: 'ϕ',
  varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ',
  Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  // relations
  le: '≤', leq: '≤', ge: '≥', geq: '≥', neq: '≠', ne: '≠', approx: '≈', sim: '∼', simeq: '≃',
  equiv: '≡', cong: '≅', propto: '∝', ll: '≪', gg: '≫', prec: '≺', succ: '≻', preceq: '⪯', succeq: '⪰',
  in: '∈', notin: '∉', ni: '∋', subset: '⊂', subseteq: '⊆', supset: '⊃', supseteq: '⊇',
  perp: '⊥', parallel: '∥', mid: '∣', models: '⊨', vdash: '⊢', doteq: '≐', triangleq: '≜',
  coloneqq: '≔', defeq: '≝',
  // arrows
  to: '→', rightarrow: '→', leftarrow: '←', gets: '←', leftrightarrow: '↔', Rightarrow: '⇒',
  Leftarrow: '⇐', Leftrightarrow: '⇔', implies: '⟹', impliedby: '⟸', iff: '⟺', mapsto: '↦',
  longrightarrow: '⟶', longmapsto: '⟼', uparrow: '↑', downarrow: '↓', nearrow: '↗', searrow: '↘',
  rightleftharpoons: '⇌', hookrightarrow: '↪',
  // operators
  pm: '±', mp: '∓', times: '×', div: '÷', cdot: '⋅', ast: '∗', star: '⋆', circ: '∘', bullet: '∙',
  oplus: '⊕', ominus: '⊖', otimes: '⊗', odot: '⊙', cap: '∩', cup: '∪', setminus: '∖', wedge: '∧',
  land: '∧', vee: '∨', lor: '∨', neg: '¬', lnot: '¬', sum: '∑', prod: '∏', coprod: '∐', int: '∫',
  iint: '∬', iiint: '∭', oint: '∮', bigcup: '⋃', bigcap: '⋂', bigoplus: '⨁', bigotimes: '⨂',
  partial: '∂', nabla: '∇', infty: '∞', forall: '∀', exists: '∃', nexists: '∄', emptyset: '∅',
  varnothing: '∅', aleph: 'ℵ', hbar: 'ℏ', ell: 'ℓ', Re: 'ℜ', Im: 'ℑ', wp: '℘', top: '⊤', bot: '⊥',
  angle: '∠', triangle: '△', square: '□', prime: '′', dagger: '†', ddagger: '‡', checkmark: '✓',
  ldots: '…', cdots: '⋯', dots: '…', vdots: '⋮', ddots: '⋱', langle: '⟨', rangle: '⟩',
  lceil: '⌈', rceil: '⌉', lfloor: '⌊', rfloor: '⌋', lVert: '‖', rVert: '‖', Vert: '‖', vert: '|',
  lvert: '|', rvert: '|', '|': '‖', '{': '{', '}': '}', '%': '%', '$': '$', '&': '&', '#': '#', _: '_',
  ',': ' ', ':': ' ', ';': ' ', '!': '', ' ': ' ', quad: '  ', qquad: '    ',
  // function names drawn upright
  sin: 'sin', cos: 'cos', tan: 'tan', cot: 'cot', sec: 'sec', csc: 'csc', arcsin: 'arcsin',
  arccos: 'arccos', arctan: 'arctan', sinh: 'sinh', cosh: 'cosh', tanh: 'tanh', exp: 'exp', log: 'log',
  ln: 'ln', lg: 'lg', det: 'det', dim: 'dim', ker: 'ker', deg: 'deg', gcd: 'gcd', min: 'min', max: 'max',
  sup: 'sup', inf: 'inf', lim: 'lim', limsup: 'lim sup', liminf: 'lim inf', arg: 'arg', Pr: 'Pr',
  tr: 'tr', rank: 'rank', diag: 'diag', sgn: 'sgn', argmin: 'argmin', argmax: 'argmax',
}

// Commands drawn as nothing: sizing, spacing and style switches.
const DROP = new Set([
  'left', 'right', 'big', 'Big', 'bigg', 'Bigg', 'bigl', 'bigr', 'Bigl', 'Bigr', 'biggl', 'biggr',
  'displaystyle', 'textstyle', 'scriptstyle', 'limits', 'nolimits', 'nonumber', 'notag', 'middle',
  'rm', 'bf', 'it', 'sf', 'tt', 'cal', 'boldsymbol', 'mathbf', 'mathit', 'mathsf', 'mathtt', 'bm',
])

// Combining marks for accents (put after the base character).
const ACCENT: Record<string, string> = {
  dot: '̇', ddot: '̈', dddot: '⃛', hat: '̂', widehat: '̂', bar: '̄',
  overline: '̅', tilde: '̃', widetilde: '̃', vec: '⃗', overrightarrow: '⃗',
  check: '̌', breve: '̆', acute: '́', grave: '̀', underline: '̲', mathring: '̊',
}

const BB: Record<string, string> = {
  R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ', P: 'ℙ', E: '𝔼', H: 'ℍ', K: '𝕂', F: '𝔽', '1': '𝟙',
}
const CAL: Record<string, string> = {
  A: '𝒜', B: 'ℬ', C: '𝒞', D: '𝒟', E: 'ℰ', F: 'ℱ', G: '𝒢', H: 'ℋ', I: 'ℐ', J: '𝒥', K: '𝒦', L: 'ℒ',
  M: 'ℳ', N: '𝒩', O: '𝒪', P: '𝒫', Q: '𝒬', R: 'ℛ', S: '𝒮', T: '𝒯', U: '𝒰', V: '𝒱', W: '𝒲', X: '𝒳',
  Y: '𝒴', Z: '𝒵',
}

const SUP_FROM = '0123456789+-=()abcdefghijklmnoprstuvwxyzABDEGHIJKLMNOPRTUVWnαβγδθιφχ∗′*'
const SUP_TO = '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻᴬᴮᴰᴱᴳᴴᴵᴶᴷᴸᴹᴺᴼᴾᴿᵀᵁⱽᵂⁿᵅᵝᵞᵟᶿᶥᵠᵡ*′*'
const SUB_FROM = '0123456789+-=()aehijklmnoprstuvxβγρφχ'
const SUB_TO = '₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓᵦᵧᵨᵩᵪ'
const table = (from: string, to: string) => {
  const a = [...from], b = [...to], m = new Map<string, string>()
  a.forEach((c, i) => m.set(c, b[i] ?? c))
  return m
}
const SUP = table(SUP_FROM, SUP_TO)
const SUB = table(SUB_FROM, SUB_TO)

const script = (s: string, map: Map<string, string>, mark: string) => {
  const chars = [...s.replace(/\s+/g, '')]
  if (chars.length > 0 && chars.every(c => map.has(c))) return chars.map(c => map.get(c)).join('')
  if (mark === '^' && s === '′') return '′'
  return chars.length <= 1 || /^[\w.]+$/u.test(s) ? `${mark}${s}` : `${mark}(${s})`
}

// Puts a combining mark after the first character of `s` (ẋ, θ̂), or a
// parenthesized form for longer bases.
const accent = (s: string, mark: string) => {
  const chars = [...s]
  if (chars.length === 1) return s + mark
  return chars[0] + mark + chars.slice(1).join('')
}

const wrap = (s: string) => ([...s].length <= 1 || /^[\p{L}\p{N}.′]+$/u.test(s) ? s : `(${s})`)

class Reader {
  i = 0
  readonly s: string
  constructor(s: string) { this.s = s }

  // The whole input, or up to the `}` closing the group we are in.
  seq(closer?: string): string {
    let out = ''
    while (this.i < this.s.length) {
      const c = this.s[this.i]
      if (closer && c === closer) { this.i++; return out }
      if (c === '^' || c === '_') {
        this.i++
        const arg = this.atom()
        out += script(arg, c === '^' ? SUP : SUB, c)
      } else if (c === '}' ) { this.i++ } // stray
      else if (c === ' ' || c === '\t' || c === '\n') { this.i++; out += ' ' } // the author's spacing
      else if (c === '&') { this.i++; out += ' ' }
      else if (c === '~') { this.i++; out += ' ' }
      else out += this.atom()
    }
    return out
  }

  // One argument: a group, a command, or one character.
  atom(): string {
    while (this.s[this.i] === ' ') this.i++
    const c = this.s[this.i]
    if (c === undefined) return ''
    if (c === '{') { this.i++; return this.seq('}') }
    if (c === '\\') return this.command()
    if (c === "'") { this.i++; return '′' }
    this.i++
    return c === '-' ? '−' : c === '*' ? '∗' : c
  }

  // A raw group's text, for \text and \operatorname.
  raw(): string {
    while (this.s[this.i] === ' ') this.i++
    if (this.s[this.i] !== '{') return this.atom()
    let depth = 0, start = ++this.i
    for (; this.i < this.s.length; this.i++) {
      if (this.s[this.i] === '{') depth++
      else if (this.s[this.i] === '}') { if (depth-- === 0) break }
    }
    return this.s.slice(start, this.i++)
  }

  command(): string {
    this.i++ // backslash
    const m = /^[a-zA-Z]+/.exec(this.s.slice(this.i))
    const name = m ? m[0] : this.s[this.i] ?? ''
    this.i += name.length || 1
    if (name === '\\') return '; '
    if (DROP.has(name)) return ''
    if (name in ACCENT) return accent(this.atom(), ACCENT[name] ?? "")
    switch (name) {
      case 'frac': case 'dfrac': case 'tfrac': {
        const a = this.atom(), b = this.atom()
        return `${wrap(a)}/${wrap(b)}`
      }
      case 'sqrt': {
        let n = ''
        if (this.s[this.i] === '[') { const j = this.s.indexOf(']', this.i); n = this.s.slice(this.i + 1, j); this.i = j + 1 }
        const r = n === '3' ? '∛' : n === '4' ? '∜' : n ? script(n, SUP, '^') + '√' : '√'
        return r + wrap(this.atom())
      }
      case 'text': case 'textrm': case 'textit': case 'textbf': case 'mathrm': case 'operatorname':
      case 'mbox': case 'textsf': case 'texttt':
        return this.raw()
      case 'mathbb': case 'mathbbm': return [...this.atom()].map(c => BB[c] ?? c).join('')
      case 'mathcal': case 'mathscr': return [...this.atom()].map(c => CAL[c] ?? c).join('')
      case 'underbrace': case 'overbrace': case 'boxed': case 'mathop': case 'phantom': case 'hphantom':
        return name.endsWith('phantom') ? (this.atom(), '') : this.atom()
      case 'not': return this.atom() + '̸'
      case 'begin': case 'end': this.raw(); return name === 'begin' ? '[' : ']'
      case 'color': case 'textcolor': this.raw(); return name === 'textcolor' ? this.atom() : ''
      case 'binom': { const a = this.atom(), b = this.atom(); return `C(${a},${b})` }
    }
    return SYM[name] ?? name
  }
}

export const toUnicode = (tex: string) =>
  new Reader(tex).seq().replace(/[ \t]+/g, ' ').trim().normalize('NFC')
