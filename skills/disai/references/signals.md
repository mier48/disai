# Signals

Go through each group and note what you find, with where it is. Every line joins the signal with its fix. The ones that start with a `code` are detected by `audit.mjs` under that name; the rest only show by reading.

The detectors look for patterns, so they miss cases and point at some that are fine. Finding nothing does not prove there is nothing.

## Indexing

- `http-error`: the page returns an error such as 404 or 500 → HTTP 200 if it should be indexed. With 401, 403, 429 or 503 the tool stops and says so, because the site may only be blocking robots
- `robots-blocked`: robots.txt blocks the page → allow the path
- `robots-unavailable`: robots.txt returns an error → HTTP 200, or 404 if there is none
- `noindex`: on a page that should rank → remove it, after confirming it is not on purpose
- `nosnippet`: the page forbids snippets, and so stays out of the AI answers too → remove it, after confirming it is not on purpose
- `missing-canonical`, `multiple-canonicals`, `relative-canonical`, `foreign-canonical` → one, absolute and its own, unless the page is a duplicate on purpose
- `redirect-chain` → a single redirect to the final destination
- `no-https` → everything over HTTPS
- `empty-html`: under 60 words and some script, so JavaScript may fill in the page → repeat with `--render`
- `js-dependent`: with `--render`, most of the text only appears after JavaScript runs → content sent from the server
- `invalid-hreflang`: `es-419`, `en-UK`, malformed codes or relative addresses → valid codes and absolute addresses. It does not check that a code exists
- `hreflang-without-self` → each version links to itself and to the others
- `missing-lang`, `missing-viewport` → add them
- `meta-keywords` → delete it
- Test site or old version indexed → `noindex` or a password
- Every deleted page redirects to the home page → a permanent redirect to its equivalent, or 404 if there is none

## Intent

- `duplicate-h1`, `near-duplicate`: two pages with the same headline or almost the same text → join them or make them truly different
- `keyword-stuffing`: a phrase from the title or the headline repeated far more than people would → in the headline, and then wherever it comes naturally
- `location-list`: a block of cities or terms separated by commas → the area in one sentence
- A page that tries to sell, teach and tell the story of the company at once → a single task
- Pages per city where only the name changes → one page, or content of its own for each place
- Trade vocabulary the customer does not use → their words, and the technical term once if it adds something
- Sales page for a search where Google only shows guides, or the other way round → another type of page
- `Buy now` for someone who came to learn → the next step they are ready for

## Structure

- `missing-h1`, `multiple-h1` → one main headline
- `generic-heading`: `Welcome to…`, `Our services`, `Why choose us?`, `Features` → what that section tells
- `no-sections`: hundreds of words without a section → an H2 for each doubt it settles
- `empty-heading`, `skipped-heading-level` → write it or remove it, and go down one level at a time
- `unclear-url`: codes, underscores or `?id=` → readable words, only on new pages, or with permission and a permanent redirect
- A detour before the answer → the answer in the first sentence
- Price, deadline or area hidden or missing → at the top, even if it is only a starting price
- Four cards with an icon, two words and a vague line → fewer blocks, with facts
- Everything in three-word bullets → sentences that connect
- Frequently asked questions nobody asked → the ones the business gets by phone or email

## Copy

- `filler`: `innovative`, `tailored solutions`, `cutting-edge`, `excelencia`, `servicio integral` → the fact they hide, or nothing
- `stock-phrase`: `In today's world`, `Cabe destacar`, `It's not just X, it's Y` → delete it and start with the fact
- `needy-phrase`: `Do not hesitate to contact us`, `Estaremos encantados de ayudarte` → what to do and what happens next
- `vague-button`: `Learn more`, `Submit`, `Get started` → a verb and a result
- `exclamation`, `emoji` → plain text
- `mixed-address`: `tú` and `usted` together → only one
- `company-centred`: the company is the subject of every sentence → the reader is
- `placeholder-text` → the real detail
- `long-sentence`, `long-paragraph`, `repeated-paragraph` → split it, or keep one
- `title-case`, `missing-opening-mark` → the rules of Spanish
- A headline that would suit the competition → names, place and a concrete task
- Three adjectives in a row, or everything in threes → the most useful, with its fact
- Every sentence with the same length and rhythm → vary it, and cut what is left over
- A long dash every two sentences → a full stop or a comma
- A benefit without a mechanism, such as `save time` → how much and why, or the scene where it shows
- False urgency, such as `Last places` all year round → remove it
- Provocation without a way out → the solution right after, or nothing
- Sentences nobody would say aloud → say them as you would at the counter

## Proof

- `unsourced-claim`: `10,000+ customers`, `no. 1`, `99% satisfaction`, `leaders in` → source and date, or out
- `missing-author`, `missing-date` on an article → a signature with experience and a real date
- `no-contact` → phone, email or a contact link
- Testimonials without a surname or context, or too perfect → a real, concrete one, or none
- Stock photos of the team or the premises → original photos
- Customer logos without permission or a clear relationship → ask
- `Years of experience` without a figure → since which year
- A guarantee without conditions → what it covers and how long it lasts
- Advice on health, money or law without a signature or source → a qualified person and references
- An article that sums up what others already say → something of its own: a test, a case, a price, a photo
- Not one weakness anywhere → the one the customer would find out anyway

## Search result

- `missing-title`, `generic-title`, `incomplete-title`, `multiple-titles`, `duplicate-title` → its own, starting with what people search for
- `stuffed-title`, `shouting-title`, `long-title` → a sentence, with what matters first
- `outdated-year` → review the content and then the year
- `missing-description`, `duplicate-description`, `description-repeats-title`, `keyword-list-description` → two sentences with the fact that decides
- `short-description`, `long-description` → use the space, and put what decides first
- `missing-social-tags`, `relative-social-image` → title, text and image for sharing, with a full address
- The title promises something the page does not give → make them match

## Links

- `vague-link`: `here`, `read more`, `más información` → the name of the destination
- `empty-link`, `dead-link`: no text, or `#` or `javascript:` → a real destination, or a button
- `no-internal-links` → the natural next step
- `orphan-page`: none of the audited pages links to it, with three or more → a link from the related page, if nothing else links to it
- `broken-link`, `broken-fragment` → correct them. Links to other pages are only checked with `--check-links`, up to 100
- `long-link` → link only the words that name the destination
- `internal-nofollow` → remove it
- A block of thirty keyword links in the footer → the ones someone would use
- A guide that never leads to what is sold → one natural link

## Images and speed

- `missing-alt`, `poor-alt` → what the image shows
- `stuffed-alt`: a list of searches in the `alt` → one sentence
- `generic-filename`: `IMG_2231.jpg` → a descriptive name on new images
- `lazy-hero` → normal loading and high priority
- `missing-dimensions` → `width` and `height`
- `blocking-scripts` → `defer` or `async`
- Important text inside an image → real text
- A 4,000 px image shown at 400 → the right size
- A video or carousel that covers the headline while loading → a still image

## Structured data

- `invalid-json-ld` → correct the syntax
- `hidden-rating`, `hidden-question`: not on the page → show it or remove it from the markup
- `self-serving-reviews`: the business marks up reviews about itself → remove them, unless the site is independent and reviews other businesses
- `retired-type`, such as `FAQPage` or `HowTo` → do not count on them
- `missing-fields` → fill them in with visible details
- `no-structured-data`: no JSON-LD → the type that fits the page, unless it already has Microdata or RDFa, which the tool does not read
- A type that does not fit, such as `Product` on a service → the real one

## Generic copy and structure

This is not filler, but it is where a clean page ends up when nobody decides. Look for it when you finish.

- The same outline on every website: promise, three advantages, testimonials, questions and button → the order of this reader's doubts
- Short, dry sentences everywhere, without a voice → the voice in the direction
- Correct texts without a single proper name, price or date → back to the proof
- A headline that would fit another company name → the fact only this one has
- Blunt sentences and a provocation in every paragraph, in a business that does not talk like that → its own voice
