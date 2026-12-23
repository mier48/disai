<p align="center">
  <img src="assets/banner.svg" width="100%" alt="Dis AI. Finds the filler on your website and asks for the facts to replace it: “Tailored solutions” becomes “We cut the board to the millimetre”.">
</p>

# SEO and copy only your business could sign

Dis AI is a skill for Claude Code, Codex and Google Antigravity. It audits a website, finds what keeps it off Google and what makes it sound like everyone else, and fixes both.

![Node 18.3 or later](https://img.shields.io/badge/Node-%E2%89%A5_18.3-5cf64a?labelColor=00336a) ![No runtime dependencies](https://img.shields.io/badge/dependencies-0-5cf64a?labelColor=00336a) ![Pages in Spanish and English](https://img.shields.io/badge/pages_in-ES_%C2%B7_EN-5cf64a?labelColor=00336a) ![Licence CC BY 4.0](https://img.shields.io/badge/licence-CC_BY_4.0-5cf64a?labelColor=00336a)

[Before and after](#before-and-after) · [Install](#install) · [Use](#use) · [Nine passes](#nine-passes-in-this-order) · [Tools](#the-tools-on-their-own) · [Development](#development)

## Before and after

A plumber in Seville, in a simulated Google result. Both images come from the report Dis AI writes for the [Spanish example in this repo](examples/service.html).

![The Google result before, a list of repeated keywords, and after, a title with the trade, the city and the three services](assets/search-result.jpg)

And the page itself, text by text:

![Table with each text before and after: the headline “¡¡Bienvenidos A Tuberalia, Tu Socio De Confianza!!” becomes “Fontanero en Sevilla para desatascos, fugas y calentadores”](assets/changed-texts.jpg)

| Signals in the example | Before | After |
| --- | ---: | ---: |
| Critical | 2 | **0** |
| Major | 17 | **0** |
| Minor | 14 | **0** |
| Facts to confirm with the owner | | **6** |

Those six facts are the point. Dis AI does not invent a price, a review or a guarantee: whatever is missing stays marked as `[PENDING: …]` until you fill it in.

## Install

In Claude Code:

```bash
claude plugin install disai --marketplace mier48/disai
```

<details>
<summary>Older Claude Code, Codex, Antigravity or without installing</summary>

<br>

If your version of Claude Code does not know `--marketplace`, use two steps:

```bash
claude plugin marketplace add mier48/disai
```

```bash
claude plugin install disai@mier48
```

To try it from this folder without installing anything:

```bash
claude --plugin-dir .
```

In Codex, copy `skills/disai` to `~/.agents/skills/`. In Google Antigravity, to `~/.gemini/config/skills/`.

</details>

## Use

Type `/disai` and what you want, in any language:

```
/disai this landing page
/disai https://example.com/services
/disai la ficha de producto, y hazme el informe de antes y después
```

1. **It audits.** Each signal says where it is and how to fix it.
2. **It proposes a direction and stops.** Offer, reader, search, proof and voice, in five lines. You correct it before anything changes.
3. **It fixes the page** in nine passes and audits it again.
4. **It reports** what changed, what you have to confirm and what it could not know.

If the page is already good, it says so and leaves it alone.

## Nine passes, in this order

<table>
  <tr>
    <td width="33%" valign="top"><b>1. Indexing</b><br>Google can reach the page, read it and keep it.</td>
    <td width="33%" valign="top"><b>2. Intent</b><br>One intent per page, in the customer's words.</td>
    <td width="33%" valign="top"><b>3. Structure</b><br>The headings alone convey the main points.</td>
  </tr>
  <tr>
    <td valign="top"><b>4. Copy</b><br>Every adjective becomes the fact it hides.</td>
    <td valign="top"><b>5. Proof</b><br>A claim has a source, or it goes.</td>
    <td valign="top"><b>6. Search result</b><br>A title and a description that promise what is there.</td>
  </tr>
  <tr>
    <td valign="top"><b>7. Links</b><br>Each link names where it leads.</td>
    <td valign="top"><b>8. Images and speed</b><br>Useful <code>alt</code>, set dimensions, no lazy main image.</td>
    <td valign="top"><b>9. Structured data</b><br>Markup that says only what the page shows.</td>
  </tr>
</table>

The order matters. If Google cannot read the page, nothing else counts, and without choosing the search nobody knows what the headline should say.

Two Spanish practitioners influenced the approach: Romuald Fons in SEO and Isra Bravo in copy. See [what is taken from each, what is left out and the sources](skills/disai/references/influences.md). Neither has reviewed or endorsed this project.

## The tools on their own

They work without the skill and need only Node, plus `curl` if you are behind a proxy. Audit a file, an address, a folder or a sitemap:

```bash
node skills/disai/scripts/audit.mjs examples/service.html
```

Part of what it prints:

```
- Title: Inicio | Fontaneros Sevilla, Fontanero en Sevilla, Fontanería Sevilla 24h Barato | Tuberalia (92 characters, about 797 of 600 px)
- H1: ¡¡Bienvenidos A Tuberalia, Tu Socio De Confianza!! 🚀
- Signals: 2 critical, 17 major, 14 minor
…

### Copy

- **critical** · Template text left unfilled ×2 (line 55) → Write the real detail or remove the block before publishing `placeholder-text`
- **major** · Words that say nothing ×10 (line 29, 30, 37, 39, 40, 41) → Swap them for the fact they hide: what you do, how long it takes, with what, for whom `filler`
…
```

Audit a whole site and look for broken links:

```bash
node skills/disai/scripts/audit.mjs https://example.com/sitemap.xml --max 50 --check-links --json runs/audit.json
```

Write the before-and-after report for a client, in one HTML file that opens offline. It compares two saved HTML files, so HTTP status, headers and robots.txt are not in it:

```bash
node skills/disai/scripts/compare.mjs examples/service.html examples/after/service.html runs/report.html --brand Tuberalia
```

> [!NOTE]
> No tool here sees rankings, search volume, links from other sites or real speed. The site's own searches are in Search Console, search volume in Keyword Planner and speed in PageSpeed Insights. Dis AI never estimates them. A lower count of signals does not mean more traffic.

<details>
<summary>Pages that need JavaScript, and pages you do not trust</summary>

<br>

`--render` audits the page after its JavaScript runs, and needs Playwright in your project. It loads that Playwright and runs the scripts of the page, so use it only with projects and sites you trust.

Without `--render`, pages are treated as untrusted: a public site cannot redirect the tool to a private address or make it read local files, and responses over 10 MiB are refused. Two things are not covered. A public domain name can resolve to a private address, and with `--render` the browser follows the redirects of a request by itself.

</details>

## Development

```bash
npm install
```

```bash
npm run check
```

That runs ESLint, Prettier and the tests, and needs Node 20.19, 22.13 or 24 and later because of ESLint. `npm test` alone needs no installation and runs on Node 18.3.

<details>
<summary>How the repo is organised, and how to add a signal</summary>

<br>

```
skills/disai/
  SKILL.md             the method: direction, nine passes, final list
  references/          signals, values, copy, pages, languages, structured data, sources, influences
  scripts/
    audit.mjs          command: audits a page, a folder or a sitemap
    compare.mjs        command: writes the before-and-after report
    lib/               HTML reader, network, robots.txt, lexicon, comparison and reports
      rules/           one module per pass
examples/              three pages in Spanish with common SEO and copy faults, one of them also corrected
test/                  tests, with Node's own runner
assets/                images of this README
```

To add a signal, report it from the module of its pass in `lib/rules`, describe it in `references/signals.md` under the same identifier and add a case to `test/audit-page.test.mjs`. A test checks that code and reference list the same ones.

</details>

## Licence

[CC BY 4.0](LICENSE). Third-party credits are in [NOTICE](NOTICE).
