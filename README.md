# Label Compare

A public browser tool for comparing food labels by barcode. [Open Label Compare](https://coolcode.ca/labelcompare/).

<!-- coolcode:guide -->
Enter any food barcode to compare nutrition, including reported vitamins and minerals, ingredients and allergens. Inspect original label photos and additional product details. Switch between source-normalized 100 g/mL and each product’s own serving, then save a dated JSON receipt to reopen later; missing fields never become zero or an allergy-free claim.
You can also transcribe actual receipts into a private dated price/package ledger, compare compatible unit prices over time, and export/import the same history in Basket Math or Label Compare. History is saved only on request.
Compare the earliest and latest matching receipts in Price Atlas to separate a price change from a package change.
Check the barcode on a package locally. Try Nutella B-ready to compare the same GTIN on Open Food Facts and NutriGraphAPI. They can share source data.
<!-- /coolcode:guide -->

## Use it

The opening comparison contains real, dated Open Food Facts beverage records, including a Diet Pepsi record listing Canada. These are convenient starting points, not an allowlist. Enter an 8–14 digit barcode from your own package and choose **Find & add product**. Spaces and hyphens are accepted; UPC leading-zero aliases refer to the same product. Remove a label to free a comparison slot. **Look up current record** refreshes a selected label from the provider.

Switch the nutrition basis to compare the source’s normalized 100 g/mL values or its published serving values. Millilitres and grams stay distinct. When the record does not establish the basis, it is labelled unknown. Different serving sizes are explicitly identified. Values use the unprepared `nutriments` fields; there is no invented density, portion or prepared-food calculation. Sodium, cholesterol and minerals are converted from standardized grams to milligrams; vitamins A, D and B12 use micrograms. Additional nutrient rows appear only when a selected record supplies a per-100 or serving value. Missing values remain “Not reported”; no daily-value percentages are invented. Empty allergen/trace fields mean no data was listed, not absence of allergens. Always check the actual package.

Use **Compare one nutrient** to see values without scrolling across a table. In the 100 g / 100 mL view, choose a product row as your reference. Each comparable row shows its reported amount minus the reference amount, calculated before rounding. Matching units and values without qualifiers are required. A missing amount, unknown unit or different unit is flagged instead of subtracted. The serving view shows the reported portions without calculating differences. Your reference and nutrient selections stay in the current tab and do not change the order or contents of a download.

Jump to the nutrition comparison for a visual comparison on a phone or desktop. Each nutrient uses a separate scale. Bars require two or more reported amounts, matching known units, no qualifiers, and a positive maximum. The serving view shows numbers only. Each column links to the product record and identifies its barcode. Small positive amounts retain significant digits even below 0.01.

Open **Compare ingredients, allergens and traces side by side** above the product cards to line up the same fields across labels. Each column links to the source and shows when it was retrieved. Missing tags say “Not reported” even if the ingredient text names an allergen. Check the package directly.

Expand **More label details & photos** on a product card for source categories, label claims, ingredient origins, manufacturing places, stores and packaging. These are reported fields, not independently verified claims. Empty fields remain “Not reported”. Links open the provider’s front, ingredients and nutrition photographs where available, so you can inspect the label itself. A Canada market tag is not proof of Canadian origin. Older receipts may lack these new metadata fields; use **Look up current record** to retrieve them.

**Save receipt JSON** preserves the exact selected source responses and retrieval dates. **Open receipt** reads that file locally. **Export nutrition CSV** uses the selected basis and includes sources, dates and units. The tool keeps comparisons and a temporary lookup cache in memory only; reload starts with the configured defaults. Product names and other source text are rendered as text, not HTML.

## Expand or customize

Edit [`web/config.json`](web/config.json). The application and collector read this same file; no fixed product count is embedded in the UI, tests or validation.

```json
{
  "maxProducts": 6,
  "exampleBarcodes": ["069000019832", "04963406", "5000112519945", "3017620422003"],
  "initialBarcodes": ["069000019832", "04963406", "3017620422003"],
  "requestIntervalMs": 5000,
  "requestsPerMinute": 12
}
```

- `maxProducts`: number of simultaneous comparison slots, from 2–24. Four is the initial default, not a fixed data-coverage limit.
- `exampleBarcodes`: editable saved-label shortcuts. Any barcode outside this list still works in live lookup. The example collector is capped at 100 records because the provider asks larger consumers to use bulk downloads.
- `initialBarcodes`: labels to open by default; use a subset of `exampleBarcodes` within your comparison capacity.
- `requestIntervalMs`: minimum spacing between live requests; at least 4200 ms. Keep the default 5000 ms unless making it slower.
- `requestsPerMinute`: tab-local budget, no more than 12; the provider limit currently says 15 product reads/minute/IP. Other tabs/apps sharing an IP also count toward its limit.

Changing capacity is effective on the next deployment. Changing saved records requires a refresh:

1. Edit and commit `web/config.json`.
2. In GitHub **Actions → Label Compare · Check and publish → Run workflow**, select **Refresh the saved labels listed in web/config.json**.
3. The workflow fetches every configured example, validates/tests/builds, and publishes only after successful checks. A failed fetch leaves the previous saved data intact. Refresh the website after the deploy job succeeds.

Or locally:

```sh
python3 scripts/refresh_examples.py
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
```

Commit the config and `web/data/examples.json` with any relevant code changes; do not commit `dist/`. A normal push rebuilds the saved data; live barcode lookups always fetch on demand. There is no automatic example-refresh schedule. Empty `exampleBarcodes` and `initialBarcodes` are supported for a blank starting desk. Add nutrient rows in `web/model.mjs` (`NUTRIENTS`) and add their source fields if necessary; monetary-style rounding or cross-product health scores are not applied.

## API, registration and privacy

No API key or secret is needed for Open Food Facts **read** requests. The application uses the current `/api/v3/product/{barcode}` endpoint and requests only relevant fields. CORS was checked against the production endpoint. Browser requests identify the app using the documented `User-Agent` query parameter because browsers do not reliably allow a custom User-Agent header. The Python collector sends an identifying User-Agent header. The app does not make product writes.

Open Food Facts asks app developers to create an app account and fill in its [API usage form](https://docs.google.com/forms/d/e/1FAIpQLSdIE3D8qvjC_zRJw1W8OmuHhsWJ_NSckiiniAHlfaVwUZCziQ/viewform). This is an owner setup task, not a visitor requirement, and no credentials belong in this repository. Suggested description: “Label Compare at https://coolcode.ca/labelcompare/ is a free public browser comparison of food nutrition, ingredients, reported allergens and missing data. Visitors request individual barcodes; responses are cached in the current tab, requests are spaced at least five seconds apart, and the tab budget is twelve reads per minute. No writes, advertising profiles or bulk crawling. Open Food Facts attribution and reuse licences are displayed and retained in receipts.”

Only an explicitly looked-up barcode and ordinary connection information go to Open Food Facts. Product pictures are requested from its image service when displayed. Imports stay in the browser. No health profile, account details, API keys or passwords are stored. The optional receipt ledger stores purchase history on this device only when you select Save history. Downloads are under the visitor’s control. Existing CoolCode aggregate visit counting follows the hub’s preferences.

## Data sources and reuse

- [Open Food Facts API documentation](https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/) and [v3 product lookup](https://openfoodfacts.github.io/documentation/docs/Product-Opener/v3/products/get-api-v3-product-code/).
- Product database: [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/); individual contents: [Database Contents License](https://opendatacommons.org/licenses/dbcl/1-0/). Dated saved records and exported receipts retain those terms.
- Product images: Open Food Facts contributors, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Images are displayed without alteration; packaging may contain separately protected material. Every card links to its original record.
- [Provider reuse guidance](https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/tutorials/license-be-on-the-legal-side/).

Data is community-contributed, not independently verified. A record may describe another market or formulation. Source edit dates and retrieval dates have different meanings. The starter records are not a representative Canadian grocery sample.

Related tools: [Canadian Price Atlas](https://coolcode.ca/priceatlas/) and [Pantry Prices](https://coolcode.ca/pantryprices/).

## Build and test

Uses standard Python and browser JavaScript; no runtime dependencies. The default build is offline. CI runs the Node model tests, Python build/collector tests and a browser check at a project subpath, then publishes `dist/` to GitHub Pages. Browser tests intercept provider calls with retained real source responses, so external API availability cannot mask an application defect.

## Receipt-backed price and package history

Use the new history form to transcribe actual purchase records: comparison group, optional barcode, date, store, package quantity, purchased pack count, total paid, tax basis and optional evidence/promotion reference. Confirm the entry came from an actual receipt. No receipt images or personal payment data are uploaded. The tool normalizes compatible mass/volume/count units and compares the earliest/latest observations within the same group and tax basis. Smaller packages are labelled as recorded observations, not proof of a manufacturer-wide change; flavours, formats, stores and promotions can differ. Zero-price records do not produce misleading percentage increases.

History is retained only on explicit Save, using `coolcode:labelcompare:receipt-history:v1`. Load, remove, clear, export and import are separate actions; removal from the current session does not overwrite stored history until saved. The JSON schema `coolcode-receipt-history-v1` is interoperable between Basket Math and Label Compare, validates up to 5,000 records and merges by record ID. This local history requires no API, key, schedule or Worker change.

### Keeping purchases separate

The saved list uses the explicit key `coolcode:labelcompare:receipt-history:v1`. Early releases shared `coolcode:undefined:receipt-history:v1` across two tools. No older purchases are loaded on startup or by Save, Load or Delete. Choose Recover older receipts to read that separate shared list into this session. Save only after reviewing entries. Neither recovery nor deletion of a per-tool list alters the shared copy. If another list already replaced it, an older export may still be available on your device.

Confirm variants with mismatched barcodes before comparing them. The optional [Price Atlas comparison](https://coolcode.ca/priceatlas/shrinkflation/) uses a one-time tab handoff of two records, limited to dates, comparison group, barcode, size, unit, pack count, CAD total, tax basis and confirmation. It excludes store, evidence notes and IDs. The receiver removes the tab payload when opened and rejects transfers older than two minutes. Use Export history JSON before navigating away to keep unsaved data. No server, schedule or API change is required.

## Checking a second source

Try GTIN 8000500227848 on the saved shelf. The local check uses alternating weights 3 and 1 from the rightmost data digit. Eight digits are checked as GTIN-8. A compact UPC-E, store code or transcription can fail this test even when a product record exists, as with the saved Coke example. A correct check digit can still identify a different package. Compare the [public NutriGraphAPI page](https://www.nutrigraphapi.com/food/nutella-b-ready-8000500227848/) with the [Open Food Facts record](https://world.openfoodfacts.org/product/8000500227848). The shelf, downloads and normal lookups use only Open Food Facts. A second source may reuse its data.

Opening the panel checks availability without submitting a product. The optional live button appears only if the [CoolCode gateway](https://github.com/jsdyer/jsdyer.github.io/tree/main/services/cloudflare-visitor) reports labelcompare enabled at /api/status. Its encrypted Worker secret is NUTRIGRAPH_API_KEY. Keep the value out of the project and browser. Each deliberate POST to /api/labelcompare/check sends one barcode. No automatic retry or batch requests. The shared limits count attempts, including failures. Provider limits can be lower. CoolCode stores no NutriGraphAPI response in a database, downloadable receipt or price history. The provider retains API usage metadata, including the queried barcode, for 90 days. Results clear on input changes, close, page exit or after ten minutes. A failed lookup leaves existing labels untouched.

Data by [NutriGraphAPI](https://nutrigraphapi.com). Contains information from [Open Food Facts](https://world.openfoodfacts.org/) under [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). The [API guide](https://www.nutrigraphapi.com/docs.html) describes analysed flags. Only positive flags are displayed, with ingredient evidence where supplied. The map can omit soy. Always read the actual package. Follow the [terms](https://www.nutrigraphapi.com/legal.html) when changing display, caching or export behaviour.
