#!/bin/sh
# render.sh OUT.png|OUT.svg COLOR DPI [lines]  (LaTeX math body on stdin, display style)
# pdflatex (page cropped to the formula's box) -> pdftocairo PNG. Prints "W H" of the PNG.
# "lines": stdin holds one formula per line, stacked and centred (gathered).
# A result wider than 1200pt (TeX's page limit is about 16000pt) is set again as paragraphs 1200pt wide,
# each formula broken after its top-level + and - signs, continuation lines indented.
set -eu
out=$1; color=${2:-FCFCFA}; dpi=${3:-300}; mode=${4:-math}
PATH=/Library/TeX/texbin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin
tmp=$(mktemp -d "${TMPDIR:-/tmp}/latex-render.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
cat > "$tmp/in.txt"
# Beyond this size no picture fits: TeX's pages and lines are at most 16383pt (5.8 m), and past that its arithmetic
# wraps around without an error, drawing garbage. Measured: a 577 000-character formula comes out scrambled.
max=250000
size=$(wc -c < "$tmp/in.txt" | tr -d ' ')
if [ "$size" -gt "$max" ]; then
  echo "texshow: formula of $size characters, too big for TeX (at most about $max; its pages stop at 16383pt, 5.8 m)" >&2
  exit 2
fi
if [ "$mode" = lines ]; then
  { printf '\\begin{gathered}'; awk 'NR > 1 { printf " \\\\ " } { printf "%s", $0 }' "$tmp/in.txt"; printf '\\end{gathered}\n'; } > "$tmp/one.tex"
  awk '{ printf "\\texshowpar{%s}\n", $0 }' "$tmp/in.txt" > "$tmp/pars.tex"
else
  cp "$tmp/in.txt" "$tmp/one.tex"
  { printf '\\texshowpar{'; cat "$tmp/in.txt"; printf '}\n'; } > "$tmp/pars.tex"
fi
# TeX reads at most 200000 characters per line (buf_size): long formulas are split at their spaces, which math
# mode ignores (fold -s breaks after a blank, never two newlines in a row, so no \par appears).
for f in one pars; do fold -s -w 4000 "$tmp/$f.tex" > "$tmp/$f.fold" && mv "$tmp/$f.fold" "$tmp/$f.tex"; done
# $1 = 1: set as paragraphs straight away (the one-line box overflowed TeX's dimensions)
build() {
  printf '%s\n' '\documentclass{article}' \
    '\usepackage{amsmath,amssymb,amsfonts,mathtools,bm,xcolor}' \
    '\pagestyle{empty}\hoffset=-1in \voffset=-1in' \
    '\newsavebox\eq \newif\ifwrap' \
    '\newcommand\texshowpar[1]{\par\noindent\hangindent=4em\hangafter=1 $\displaystyle #1$\par}' \
    '\begin{document}'
  [ "$1" = 1 ] && printf '%s\n' '\wraptrue'
  printf '%s\n' "\\ifwrap\\else\\begin{lrbox}{\\eq}\\color[HTML]{$color}\$\\displaystyle\\input{one}\$\\end{lrbox}\\ifdim\\wd\\eq>1200pt \\wraptrue\\fi\\ifdim\\wd\\eq<1pt \\wraptrue\\fi\\fi" \
    "\\ifwrap\\setbox\\eq\\vbox{\\hsize=1200pt \\color[HTML]{$color}\\raggedright\\parskip=8pt \\input{pars}}\\fi" \
    '\pdfpagewidth=\dimexpr\wd\eq+2pt\relax' \
    '\pdfpageheight=\dimexpr\ht\eq+\dp\eq+2pt\relax' \
    '\shipout\vbox{\kern1pt\hbox{\kern1pt\usebox\eq\kern1pt}\kern1pt}' \
    '\end{document}'
}
# TeX's main memory (5M words) runs out around 100 000 characters: retry once with more (web2c reads extra_mem_* from the environment)
latex() {
  (cd "$tmp" && pdflatex -interaction=nonstopmode -halt-on-error -no-shell-escape f.tex > log.txt 2>&1) && return 0
  grep -q '^! TeX capacity exceeded' "$tmp/f.log" || return 1
  (cd "$tmp" && extra_mem_top=20000000 extra_mem_bot=20000000 pdflatex -interaction=nonstopmode -halt-on-error -no-shell-escape f.tex > log.txt 2>&1)
}
build 0 > "$tmp/f.tex"
if ! latex; then
  if grep -q '^! Dimension too large' "$tmp/f.log"; then build 1 > "$tmp/f.tex"; fi
  if ! latex; then
    grep -m3 -A2 '^!' "$tmp/f.log" >&2 || tail -5 "$tmp/log.txt" >&2
    exit 1
  fi
fi
# OUT ending in .svg: vector output (DPI unused), otherwise a transparent PNG
case $out in
  *.svg) pdftocairo -svg "$tmp/f.pdf" "$tmp/f.svg"; made=$tmp/f.svg ;;
  *) pdftocairo -png -singlefile -transp -r "$dpi" "$tmp/f.pdf" "$tmp/f"; made=$tmp/f.png ;;
esac
mkdir -p "$(dirname "$out")"
mv "$made" "$out.part" && mv "$out.part" "$out"
