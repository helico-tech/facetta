# Name clearance checklist

Open question from PRODUCT.md. This needs a person; none of it is done.

## Known conflicts

- [ ] Facette (facette.io): open-source time series graphs, one letter away, same field. Decide if this is acceptable.
- [ ] github.com/facetta: taken, last updated in 2020. Check if it is abandoned.
- [ ] A small Go library named facetta.

## Trademark registers (search classes 9 and 42)

- [ ] EUIPO (EU): https://euipo.europa.eu/eSearch/
- [ ] BOIP (Benelux): https://www.boip.int/en/trademark-register
- [ ] USPTO (US): https://tmsearch.uspto.gov/
- [ ] Phonetic variants: Facette, Fasetta, Facet
- [ ] If unsure, ask a trademark attorney

## Names and domains

- [ ] Domains (.com, .app, .dev, .io, .nl)
- [ ] GitHub account or organisation name
- [ ] npm package name (free on 25 December 2026, recheck)
- [ ] Homebrew cask and tap name (free on 25 December 2026, recheck)
- [ ] Apple developer account name and bundle identifier

## If the name must change

The name is kept in one constant (`APP_NAME`), but also appears in docs, the workflow files, the cask and the data folder (`~/Library/Application Support/facetta`). Plan a data folder migration.
