# Meal Receipt

By Jeffrey Dyer

[Plan a meal](https://coolcode.ca/mealreceipt/) and see when one more portion changes what you have to buy.

<!-- coolcode:guide -->
Try five egg and rice bowls with Canadian prices for October 2026. The ingredients you use cost $9.95, but buying whole packs costs $18.50. One more portion needs a second bag of vegetables, bringing checkout to $22.68. Enter 150 g of vegetables in the pantry to bring it back to $18.50. Compare how many portions $50 buys in two different months.
<!-- /coolcode:guide -->

[Open the five-bowl example](https://coolcode.ca/mealreceipt/?meal=rice&area=CA&month=2026-10&portions=5). The serving quantities come from [Lumo Meals’ meal-cost calculator](https://lumomeals.com/resources/meal-cost-calculator/). Meal Receipt performs the calculations independently. Each bowl uses 75 g dry white rice, two eggs and 150 g frozen mixed vegetables. October 2026 Canadian averages were $9.54 for 2 kg of rice (v1458869937), $4.78 per dozen eggs (v1353834290) and $4.18 per 750 g of vegetables (v1353834324).

With an empty pantry, $50 covers 24 portions at $49.56 in October 2026 or 26 portions at $45.91 in October 2020. The six-portion checkout total in October 2026 was $22.67 using BC averages and $23.90 using Nova Scotia averages. These are ingredient scenarios. They omit extras such as spices, trim, energy and delivery.

## How it works

- Choose an example or start from scratch. Add ingredients by published size or enter a custom name, measurement unit, pack size and price. Changing the meal or resetting clears recipe edits. Each listed ingredient can appear once per recipe to avoid buying separate packs for repeat uses. Combine repeat amounts for custom items yourself.
- Amounts per portion and total pantry stock use the same unit. Fractional amounts are allowed. For fixed packs, divide the remaining requirement by pack size and round up. For loose products priced per kilogram, buy only the additional weight needed. Leftover equals starting stock plus purchases less food used.
- Monetary inputs use Canadian dollars. Prices and quantities accept up to two decimals. Quantities are integer hundredths and pack prices are integer cents. Each loose purchase rounds half up to cents. The value of food used includes stock at its replacement price. The calculation sums exact fractions before rounding that value and its per-serving value independently. A budget search finds the largest whole portion count up to the configured limit.
- Local price overrides in the first receipt persist when switching places or months. The second receipt uses the other area's published prices for these products. Custom products use your price on both sides. Missing averages never become zero. An explicitly entered free price is allowed.
- Inputs remain in memory. Save receipt downloads a plain-text shopping list with quantities, price basis, source vectors and subtotals. The page sends no recipe data to the server. The optional price links open [Canadian Price Atlas](https://coolcode.ca/priceatlas/) with the public product ID, area code and month. The standard CoolCode visit counter runs separately.

## Evidence and coverage

Adapted from Statistics Canada, [Monthly average retail prices for selected products, Table 18-10-0245-01](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1810024501), January 2017 to October 2026. This does not constitute an endorsement by Statistics Canada of this product. [Statistics Canada Open Licence](https://www.statcan.gc.ca/en/terms-conditions/open-licence).

On load the browser requests [Canadian Price Atlas's snapshot](https://coolcode.ca/priceatlas/snapshot.json). Its collector handles the monthly source, so Meal Receipt needs no API keys, separate collector, guard or watchdog dispatch. After two seconds or a failed check, the browser can use the dated local copy. A later update offers a choice before changing prices. The displayed snapshot date is the Price Atlas build date. Each selection names the observation month. Use the linked price table to match a product, geography, vector and month in the original CSV. Whitehorse and Yellowknife are city series with shorter coverage. Not every product is available in every region and month. These averages can reflect different brands, store mixes and promotions.

The fallback comes from the 2026-12-18 Price Atlas build, independently reconciled against all 144,048 source rows, including 144,008 published prices across 1,308 vectors. It retains the full source history. The ingredient picker omits household goods, infant foods and unsupported package units. The initial release supports 104 grocery choices.

## Expand or customize

1. Edit `web/config.mjs` to add recipes, set the starting budget and comparison year, adjust limits or review excluded products. A recipe needs a unique id, display name, whole portions and a list of national product vectors with per-serving amounts. A new product can enter the picker automatically if its unit is supported. Check new count-based labels in `countSizes`. Keep older observations and their missing entries intact.
2. For a backup refresh, download the public snapshot and the matching original Statistics Canada table. Run the reconciliation before replacing the saved file. Stop to review changed coverage or a mismatched edition. The backup writer checks counts, vector uniqueness, month order, precision and pack conversions and refuses a history regression. Recheck the examples and update the reference period and licence notice.
3. Run the offline checks and Chromium smoke test. Inspect phone and desktop output, add regression cases for changed data or controls and review the source diff.

```sh
mkdir -p browser-checks
curl -fsSL https://coolcode.ca/priceatlas/snapshot.json -o browser-checks/candidate.json
curl -fsSL https://www150.statcan.gc.ca/n1/tbl/csv/18100245-eng.zip -o browser-checks/prices.zip
python3 scripts/check_source.py browser-checks/prices.zip --data browser-checks/candidate.json
node scripts/backup.mjs browser-checks/candidate.json
python3 scripts/check_source.py browser-checks/prices.zip
```

## Test and publish

Use Python 3.12 and Node 24. Only the browser checks require an extra package.

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m pip install -r tests/browser-requirements.txt
python3 -m playwright install chromium
python3 tests/browser_smoke.py
python3 -m http.server 8000 --directory dist
```

The local preview at http://localhost:8000/ uses the dated copy when the adjacent Price Atlas site is absent. The build injects SEO, navigation and shared visit controls. Publish only the generated `dist/` artifact. Choose GitHub Actions as the Pages source. Pull requests run checks. Push tested changes to `main` to build and deploy, or rerun the Pages workflow manually. Verify both the live example and source links after publication. Follow the [CoolCode tool lifecycle](https://github.com/jsdyer/jsdyer.github.io/blob/main/docs/tool-lifecycle.md) for catalogue, guide, release monitoring, visitor registry and sitemap updates.
