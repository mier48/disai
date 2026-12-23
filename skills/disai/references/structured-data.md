# Structured data

JSON-LD inside `<script type="application/ld+json">` is the format Google recommends. Microdata and RDFa are valid too, but the audit does not read them. Everything the markup says has to be readable on the page. Check the result with the [Rich Results Test](https://search.google.com/test/rich-results) before publishing.

Choose the type by what the page is, not by the stars you would like. Correct markup makes the page eligible if the content also follows Google's policies; Google decides whether to show the result.

## What each type needs

| Type | Required by Google | Highly recommended |
| --- | --- | --- |
| `Product` | `name`, and one of `offers`, `review` and `aggregateRating` | `image`, `brand`, `sku`, delivery and returns inside `offers` |
| `LocalBusiness` and its subtypes | `name`, `address` | `telephone`, `openingHoursSpecification`, `geo`, `url`, `image` |
| `Organization` | Nothing | `name`, `url`, `logo`, `sameAs`, `contactPoint`, `vatID` |
| `Article`, `BlogPosting`, `NewsArticle` | Nothing | `headline`, `image`, `author` with `name` and `url`, `datePublished`, `dateModified` |
| `BreadcrumbList` | At least two items in `itemListElement`, each with `position`, `name` and `item`. The last one can go without `item` | |
| `VideoObject` | `name`, `thumbnailUrl`, `uploadDate` | `description`, `duration`, `contentUrl` |
| `SoftwareApplication` | `name`, `offers.price`, and `review` or `aggregateRating` | `applicationCategory`, `operatingSystem` |
| `Event` | `name`, `startDate`, `location` with `address` | `endDate`, `offers`, `image`, `eventStatus` |

`Product` serves two results. The product snippet, for any page about a product, needs what the table says, and the price if there is an `offers`. The merchant listing, only for pages where the product can be bought, also needs `image` and `offers` with a price above zero and its currency.

## Reviews

- The marked rating and reviews are in sight, with their number.
- Ratings are not copied from other sites, not even from the Google profile.
- A business does not mark up reviews about itself in `LocalBusiness` or `Organization` when it controls them, not even with a third-party widget. They will not give stars. An independent site that reviews other businesses can.
- A product sold on the page can mark up its own.
- Only genuine ones, from people who used what they review. Saying that a review was paid for does not make it acceptable to mark up.

## What is no longer shown

- `FAQPage`: removed from results in May 2026.
- `HowTo`: retired.
- Sitelinks search box, `SearchAction`: retired in November 2024.
- Course info, estimated salaries, learning videos, special announcements and vehicle listings: retired in September 2025.

Leaving them does no harm if they are correct. Do not add them expecting something in return.

## Templates

These are drafts. Fill in every `[PENDING: …]` with real details; the audit lists the ones left. Do not publish a block with marks in it: a date, a price or an address with a mark is not valid. If a detail is not known, leave the field out, and if it is a required one, leave the block out.

### Local business

```json
{
  "@context": "https://schema.org",
  "@type": "Bakery",
  "@id": "[PENDING: address of the home page, followed by #business]",
  "name": "[PENDING: name of the business]",
  "url": "[PENDING: address of the home page]",
  "image": "[PENDING: address of a photo of the premises]",
  "telephone": "[PENDING: phone with country code]",
  "address": {
    "@type": "PostalAddress",
    "streetAddress": "[PENDING: street and number]",
    "postalCode": "[PENDING: postcode]",
    "addressLocality": "[PENDING: city]",
    "addressCountry": "[PENDING: two-letter country code]"
  },
  "openingHoursSpecification": [
    {
      "@type": "OpeningHoursSpecification",
      "dayOfWeek": ["[PENDING: opening days, in English]"],
      "opens": "[PENDING: opening time, as 09:00]",
      "closes": "[PENDING: closing time, as 18:00]"
    }
  ],
  "sameAs": ["[PENDING: Google profile or social network]"]
}
```

### Product

```json
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "[PENDING: exact name]",
  "image": ["[PENDING: address of a photo of the product]"],
  "description": "[PENDING: the same one that is on the page]",
  "sku": "[PENDING: reference]",
  "brand": { "@type": "Brand", "name": "[PENDING: brand]" },
  "offers": {
    "@type": "Offer",
    "url": "[PENDING: address of this page]",
    "price": "[PENDING: price, with a point if it has decimals]",
    "priceCurrency": "[PENDING: currency code, such as EUR]",
    "availability": "[PENDING: https://schema.org/InStock or OutOfStock]"
  }
}
```

Stock changes: `availability` should come from the shop's data, not be written by hand.

### Article

```json
{
  "@context": "https://schema.org",
  "@type": "BlogPosting",
  "headline": "[PENDING: headline of the page]",
  "image": ["[PENDING: address of the image]"],
  "datePublished": "[PENDING: ISO 8601 date with time zone]",
  "dateModified": "[PENDING: only if the content changed]",
  "author": { "@type": "Person", "name": "[PENDING: name]", "url": "[PENDING: address of their page]" },
  "publisher": { "@id": "[PENDING: the @id of the business]" }
}
```

### Breadcrumbs

```json
{
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  "itemListElement": [
    { "@type": "ListItem", "position": 1, "name": "[PENDING: category]", "item": "[PENDING: its address]" },
    { "@type": "ListItem", "position": 2, "name": "[PENDING: this page]" }
  ]
}
```

The last item can go without `item`: it is the page the reader is on.
