# Values

Starting points for each pass. **Google** means it is in its documentation. **Guide** means it is a useful habit: it can be skipped with a reason.

## Title

| What | Value | Origin |
| --- | --- | --- |
| Length | No limit. It is cut to fit the width of the screen | Google |
| What matters most | In the first 600 px, some 55 to 60 characters | Guide |
| Brand | At the start or the end, separated by a hyphen, colon or bar | Google |
| Repetition | A different title per page, without the same long formula on all of them | Google |
| Language | The same as the content | Google |

Shapes that work. Choose by page; do not use the same one everywhere.

- Local service: `Service in place: detail | Brand`, such as `Blind repairs in Leeds: same day | Brand`
- Product: `Exact name, variant or size | Brand`
- Category: `What they are, for whom or made of what | Brand`
- Guide: `The question as people search for it`, and the brand if it fits
- Home: `Brand: what it does and for whom`

`Same day` only if it is true. That goes for every example in these references.

## Meta description

| What | Value | Origin |
| --- | --- | --- |
| Length | No limit. It is cut to fit the width | Google |
| What matters most | In the first 155 characters | Guide |
| Use | Google uses it sometimes; otherwise it takes text from the page | Google |
| Ranking | Not a factor. It can win the click | Guide |

Two sentences: what the reader finds here and the detail most likely to settle the decision. On a product page they can be loose facts: price, material, size, delivery.

## Text

| What | Value | Origin |
| --- | --- | --- |
| Word count | None. There is no minimum and no ideal | Google |
| Headline | 5 to 12 words. On a product page, the exact name, however short | Guide |
| Subheading | One or two sentences, up to 30 words | Guide |
| Button | 2 to 4 words | Guide |
| Sentence | Under 25 words on average, none above 35 | Guide |
| Paragraph | 2 to 4 sentences, under 100 words | Guide |
| Keyword density | There is no good value. Repeating until it sounds odd is spam | Google |

The audit warns above 35 words in a sentence and 100 in a paragraph. The rest is for you to judge.

## Page address

- Words that describe the content, separated by hyphens, in the reader's language. **Google**
- Lowercase, two to five words, without dates that expire. **Guide**
- Words in the domain or the path barely affect rankings. Do not change an address that works for that. **Google**
- What comes after `#` does not count as another page. **Google**

## Images

- `alt`: a sentence with what it shows, up to about 125 characters. Without `image of`. The audit warns above 180. **Guide**
- `alt` of an image that is a link or a button: where it leads or what it does. A chart or a diagram needs its explanation in the text. **Guide**
- Google does not index background images set in CSS. If the image matters, it goes in `<img>`. **Google**
- File: a short, descriptive name. It is a very light hint, so do not rename old images only for that. **Google**
- Sharing image: 1200 × 630 px, absolute address, under 1 MB. **Guide**
- Size: at most twice the width it is shown at, in WebP or AVIF. **Guide**

## Speed

The three metrics are measured with real visits, at the 75th percentile, separately on mobile and desktop. **Google**

| Metric | Good | What usually spoils it |
| --- | --- | --- |
| LCP, when the main content appears | 2.5 s or less | Heavy or lazy main image, scripts in the head, slow server |
| INP, how long it takes to respond | 200 ms or less | Too much JavaScript, chats and third-party tags |
| CLS, how much the page jumps | 0.1 or less | Images without dimensions, notices and fonts that push the text |

A slow site with the best answer can beat a fast one without it. Fix first what is noticed when using the page.

## Where it is changed

| Project | Title, description and canonical |
| --- | --- |
| Next.js, `app` | `export const metadata` or `generateMetadata`, with `alternates.canonical` and `metadataBase` |
| Nuxt | `useSeoMeta` and `useHead` |
| SvelteKit | `<svelte:head>` |
| Astro | `<head>` of the layout, with data from the frontmatter |
| React without a server | Better with HTML from the server or prerendered; then, the tags |
| WordPress | The fields of Yoast, Rank Math or whichever plugin there is. Not two at once |
| Shopify | “Search engine listing” on each item for title, description and address. The canonical comes from the theme, with `canonical_url` |

Check first whether the project already has its own component for this, and use it.
