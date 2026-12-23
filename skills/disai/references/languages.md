# Languages

Read the section for the language of the page before the copy pass. Where a rule here clashes with the skill, this one wins.

## Spanish

Much Spanish copy is translated English. It shows in the capitals, in the word order and in phrases nobody says.

### Spelling

- Capital only on the first word and proper names: `Qué incluye la revisión`, not `Qué Incluye La Revisión`.
- `¿` and `¡` are always opened. Capitals carry accents.
- Days, months, languages and nationalities in lowercase: `lunes`, `enero`, `francés`.
- Quotation marks `« »` or `“ ”`, one kind across the whole site.
- `solo` without an accent. The Academy only allows `sólo` where the writer sees a risk of ambiguity.

### Numbers

- In Spain, a comma for decimals. Shops usually group thousands with a point, `1.250 €`; the Academy recommends a space, and none with four digits, `1250 €`. The symbol goes after, with a space: `35 €`, `21 %`.
- In Mexico and much of Central America, a decimal point and the symbol before: `$1,250.00`.
- One format across the whole site. In code, `Intl.NumberFormat("es-ES")` or `"es-MX"`.
- In JSON-LD, the price has no symbol and, if it has decimals, a point: `12.90`, `35`.

### Form of address

- `tú` or `usted`, one for the whole site, buttons, emails and errors included. `Contáctanos` and `Solicite cita` do not live together.
- In most of Spain the informal plural is `vosotros` and the formal one `ustedes`. In America, the Canary Islands and much of western Andalusia, `ustedes` for both. In the Río de la Plata, `vos` if the brand talks like that.
- Buttons in the infinitive, `Pedir cita`, or the imperative, `Pide cita`. Choose one. The infinitive avoids settling the form of address.
- When people have to be named, look for words that do not force both genders: `el equipo`, `quien compra`, `la clientela`.

### Calques from English

Suggestions for a neutral text. Some of these are normal in parts of America: if the readers talk like that, keep them.

- `ya sea que tengas…` → `tanto si tienes…`
- `aplicar a una oferta` → `presentarse`, `solicitar`
- `hacer sentido` → `tener sentido`
- `soportar` un formato → `admitir`
- `en orden a` → `para`
- `más que feliz de ayudarte` → `te ayudamos`
- `descubre cómo` at the start of everything → say how
- `somos apasionados de` → the fact that proves it

### Searches

- Google understands accents, plurals and variants. Write properly, with accents, even if people search without them.
- The word changes with the country: `ordenador` and `computadora`, `piso` and `departamento`, `móvil` and `celular`. Use the one familiar to the reader defined in the direction.
- `fontanero Sevilla` is how people search, not how people write. On the page it is `fontanero en Sevilla`.

## English

- Sentence case in headings and buttons: `Get a quote today`, not `Get A Quote Today`, unless the brand already uses the other style everywhere.
- British or American, only one: `colour` or `color`. British English accepts both `organise` and `organize`: choose one and keep it.
- Out with `supercharge`, `seamless`, `unlock`, `elevate`, `empower`, `cutting-edge` and `one-stop shop`.
- Out with the openings `In today's fast-paced world`, `Whether you're a… or a…` and `It's not just X, it's Y`.
- Normal contractions, `we'll` and `you're`, if the voice is close.

## Sites in several languages

- One address per language, such as `/es/` and `/en/`. Do not switch the language with cookies or force a redirect by country.
- `hreflang` with an ISO 639-1 language code and, if needed, a script or an ISO 3166-1 country: `es`, `es-MX`, `en-GB`, `zh-Hant`. Google does not accept `es-419`, and the United Kingdom is `GB`.
- Each version links to itself and to all the others. If two versions do not link to each other, Google may ignore that pair; the pairs that do still count.
- `x-default` for the page that chooses the language, or for the general version.
- The canonical of each language is itself, not the original version.
- Title, description, `alt` and address are translated too, and the searches are thought out again in each language. Translating a keyword usually gives something nobody searches for.
