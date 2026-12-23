# Sources

Where the rules come from. Checked against the official documentation on 23 December 2026. SEO changes: if time has passed, or if a rule decides something important, open the source and [Google's change log](https://developers.google.com/search/updates) before applying it.

| Subject | Source |
| --- | --- |
| Titles | [Influencing title links](https://developers.google.com/search/docs/appearance/title-link) |
| Descriptions and snippets | [Controlling snippets](https://developers.google.com/search/docs/appearance/snippet) |
| Useful content, experience and trust | [Helpful, reliable content](https://developers.google.com/search/docs/fundamentals/creating-helpful-content) |
| Text written with AI | [Using generative AI content](https://developers.google.com/search/docs/fundamentals/using-gen-ai-content) |
| Google's AI answers | [AI optimization guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) and [the control in Search Console](https://support.google.com/webmasters/answer/16908024) |
| How Google ranks | [Ranking systems](https://developers.google.com/search/docs/appearance/ranking-systems-guide) |
| Spam | [Spam policies](https://developers.google.com/search/docs/essentials/spam-policies) |
| Links | [Crawlable links](https://developers.google.com/search/docs/crawling-indexing/links-crawlable) |
| Canonicals | [Consolidating duplicate addresses](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls) |
| Redirects | [Redirects and Google Search](https://developers.google.com/search/docs/crawling-indexing/301-redirects) |
| Asking for indexing | [Asking Google to recrawl](https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl) |
| `noindex`, `nosnippet` | [Robots meta tag](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag) |
| JavaScript | [JavaScript SEO](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics) |
| Languages | [Localized versions](https://developers.google.com/search/docs/specialty/international/localized-versions) |
| Images | [Image SEO](https://developers.google.com/search/docs/appearance/google-images) |
| Structured data | [Supported types](https://developers.google.com/search/docs/appearance/structured-data/search-gallery), [reviews](https://developers.google.com/search/docs/appearance/structured-data/review-snippet), [product snippets](https://developers.google.com/search/docs/appearance/structured-data/product-snippet), [merchant listings](https://developers.google.com/search/docs/appearance/structured-data/merchant-listing) and [variants](https://developers.google.com/search/docs/appearance/structured-data/product-variants) |
| Businesses without public premises | [Business Profile guidelines](https://support.google.com/business/answer/3038177) |
| Search volume | [Keyword Planner](https://support.google.com/google-ads/answer/7337243) |
| Speed | [Web Vitals](https://web.dev/articles/vitals) |
| ChatGPT and other OpenAI robots | [OpenAI crawlers](https://platform.openai.com/docs/bots) |
| Method and copy | [Influences](influences.md) |

When Google's documentation and an expert disagree, the documentation wins. When the documentation says nothing, say that it is an opinion and whose.

## Myths

If the user, another tool or a guide asks for this, explain why it is not needed. Google's documentation, in the sources above, contradicts these or gives them no support.

- **“You have to reach 1,500 words.”** There is no minimum, maximum or ideal figure.
- **“Density should be 2%.”** Google publishes none, and repeating too much is spam.
- **“Add the keywords tag.”** Google does not use it.
- **“There can only be one H1.”** Several do not penalise. One is clearer for the reader.
- **“Untidy headings lower rankings.”** The order is accessibility, not ranking.
- **“Duplicate content is penalised.”** Having the same page at two addresses is inefficient, not a punishment. Copying others is another matter.
- **“E-E-A-T is a factor.”** It is not a specific factor. It is a way of describing what the systems try to reward.
- **“You need llms.txt.”** Google ignores it: it neither helps nor harms.
- **“Text has to be chopped up for AI.”** No. There is no special markup or different way of writing either.
- **“AEO and GEO are another discipline.”** For Google, appearing in its AI answers is SEO: a page that is indexed, can show a snippet, belongs to a site that has not opted out in Search Console, is useful and says something of its own.
- **“Google punishes text made with AI.”** It punishes generating many pages without value, however they are made. Text made with AI is reviewed and checked before publishing, titles and descriptions included.
- **“Change the date to look recent.”** It does not work if the content is the same.
- **“The keyword in the domain ranks.”** It barely influences.

## ChatGPT and other search engines

- `OAI-SearchBot` is the robot that lets a site appear in ChatGPT search; `GPTBot` collects content to train models. They are allowed or blocked separately in robots.txt.
- Before touching those lines, ask: it is a business decision, not an SEO one.
