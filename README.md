# latex-render

A Claude Code mod that renders the LaTeX in Claude's replies in the terminal, instead of showing raw source.

![A formula drawn by latex-render](docs/formula.png)

- **Display math** (`$$…$$`, `\[…\]`, `equation`/`align`/`gather` blocks) is typeset with `pdflatex`, cropped, coloured in the terminal's foreground on a transparent background, converted to PNG with `pdftocairo`, and drawn inline as a picture (kitty graphics protocol: Ghostty, kitty; iTerm2 3.5+ in fullscreen rendering). Matrices, `\underbrace`, fractions and aligned systems work.
- **Inline math** (`$…$`, `\(…\)`) is shown as Unicode text: `\theta_{ref}` → θ_ref, `\dot x` → ẋ, `K_1 \le x^2` → K₁ ≤ x², `\mathbb{R}^n` → ℝⁿ. Prices like "$5 and $10" are left alone.
- Code fences and `code spans` are never touched. The stored reply is unchanged: ctrl+o shows the source.
- A short system-prompt section tells Claude to put display equations in `$$` blocks.

Rendered PNGs are cached in `~/.cache/latex-render/` (keyed by formula, colour and DPI), so each formula compiles once (~0.6 s). A formula LaTeX rejects falls back to its Unicode form with the error line, dimmed.

## Requirements

macOS or Linux, and a terminal that draws pictures (see above). Elsewhere, only the inline part helps.

`pdflatex` (BasicTeX is enough: amsmath, amssymb, mathtools, bm, xcolor) in `/Library/TeX/texbin`, and `pdftocairo` (poppler, `brew install poppler`).

## Options

`color` (hex, default `FCFCFA`), `size` (formula size relative to the terminal text, default 1), `cellRatio` (cell height / width, default 2.1 for Iosevka), `display`, `inline` (booleans).

## Install

At the prompt of a terminal session:

```
/plugin install latex-render --marketplace Lucasbk38/claude-latex-render
```

From a shell: `claude plugin install latex-render --marketplace Lucasbk38/claude-latex-render`.

## From a shell

`bin/texshow` draws formulas from any program's output, one per line, in Ghostty or kitty (it also needs `python3`):

```
printf '%s\n' '\frac{a}{b}' | bin/texshow
printf '%s\n' '\frac{a}{b}' | bin/texshow -o fraction.svg
```

With `-r`, only the lines that start with `LATEX:` are formulas, and the others are printed as they are.
