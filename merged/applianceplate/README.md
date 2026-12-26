# Appliance Plate

Part of [Tariff Bench](../../README.md). [Open the integrated tool](https://coolcode.ca/tariffbench/applianceplate/). [Original source revision](https://github.com/jsdyer/applianceplate/tree/06d322490e8e4b695552d79573d4c521e72ec173). Run the parent build for deployment.

[Open Appliance Plate](https://coolcode.ca/tariffbench/applianceplate/)

<!-- coolcode:guide -->
Which fridge uses more electricity, a mini fridge or one with 2.68 times the space? Pick a door, see both annual ratings and try your price per kWh. Use Compare costs to carry the pair into the calculator, or find two fridges by model and quiz a friend. Check layout, dimensions and features before buying. The two Frigidaire FFHT1820V records show why the ice maker matters. You can also explore 2016 labels, compare bills in Tariff Bench or try a repair quote in Repair Receipt.
<!-- /coolcode:guide -->

Appliance Plate reads Tariff Bench’s Canadian-market ENERGY STAR refrigeration catalogue and compares published ratings at a price you choose. A small dated sample is available if the catalogue cannot load.

The main dataset is fetched from the same site at /tariffbench/data/appliances.json. Its existing monthly collector owns retrieval. The small fallback in web/sample.json comes from that catalogue and is labelled separately. Use the refresh procedure below to update the sample. Adjust the defaults and matching tolerance in web/settings.json. Verify both model links. No search or price inputs are stored. The share fragment carries IDs and assumptions only.

## Which fridge uses more electricity?

[Play the first round](https://coolcode.ca/tariffbench/applianceplate/#fridge=2399464,4518603&view=play) or [open the answer](https://coolcode.ca/tariffbench/applianceplate/#fridge=2399464,4518603&view=answer). The 4.4 ft³ Hisense is rated at 329 kWh/year and the 11.8 ft³ LG at 285. That 44 kWh gap costs $6.60 at an illustrative 15¢/kWh. They differ in type and size. The game compares annual ratings alone. Illustration height follows the cube root of capacity, and the bars scale from zero to the higher rating. The drawings do not represent actual dimensions.

The seven rounds use public record IDs in `web/settings.json`. Keep the IDs in order and verify any feature clues against the exact configurations. A catalogue refresh can remove a record. In that case the round is skipped and a shared link offers a fresh question with a warning. Surprise me draws two distinct fridge IDs from the loaded edition. A game link includes the IDs and whether to show the answer. It omits guesses and rates. Compare costs starts the calculator with equal purchase prices and your selected rate.

## Four fridge buying comparisons

- [Frigidaire FFHT1820V](https://coolcode.ca/tariffbench/applianceplate/compare/frigidaire-ffht1820v/) has two certified configurations. Check the ice maker and label kWh to tell the records apart.
- [4.4 ft³ mini fridges](https://coolcode.ca/tariffbench/applianceplate/compare/mini-fridge-4-4/) compare a freezer compartment with an all-refrigerator model. Height can determine which one fits.
- [Fisher & Paykel RF210](https://coolcode.ca/tariffbench/applianceplate/compare/fisher-paykel-rf210/) shows why the J in a model code matters for a ten-year comparison.
- [25.6 ft³ side-by-sides](https://coolcode.ca/tariffbench/applianceplate/compare/side-by-side-25-6/) illustrate a 6.4-inch width difference between models with identical volume.

The static pages count Canadian-market ENERGY STAR IDs with the same type and exact total volume in the dated sample. A model pattern can cover several IDs. Each page links to the two source records, explains fit and feature differences, and opens both labels in the calculator at four example rates. Check local availability and the installation drawing before buying.

### Refresh the reviewed records

Download the [Tariff Bench Canadian catalogue](https://coolcode.ca/tariffbench/data/appliances.json) and the [ENERGY STAR CSV](https://data.energystar.gov/api/v3/views/p5st-her9/export.csv). Run the following with the date you checked them.

```sh
python3 scripts/refresh_labels.py /tmp/appliances.json /tmp/refrigerators.csv YYYY-MM-DD
python3 scripts/build.py
```

The refresh retains existing fallback IDs, checks every rating in the four groups against the publisher and saves the eight comparison records’ additional fields with the CSV checksum. If an ID disappears or the two sources disagree, investigate before replacing any examples. If a comparison record changes, check the copy, calculations and links against the original labels before updating REVIEWED_LABELS in scripts/comparisons.py with the new digest reported by the build.

## Check and publish

Run `node --test tests/*.test.mjs`, `python3 -m unittest discover -s tests` and `python3 scripts/build.py`. Serve `dist/` locally with `python3 -m http.server -d dist`. Install the browser test requirements and Playwright Chromium, then run `python3 tests/browser_smoke.py`. Push reviewed files to main. The existing Pages workflow tests and publishes the static build. No secrets or additional scheduled collector are needed.

## Comparing household bill impact

[Try two 12.1 ft³ models](https://coolcode.ca/tariffbench/applianceplate/?region=sk#a=2359704&b=4005825). Choose the provider and compare both under a single household baseline. The Tariff Bench links carry just the provider region and public model numbers. The separate share link includes your assumptions. Prices stay behind during the bill comparison, so use the browser's Back button to revisit them.

The [similar-model link](https://coolcode.ca/tariffbench/applianceplate/?region=ns#compare=2359704) from Tariff Bench selects the exact public ID as A. B has the closest capacity within the 10% filter and the same layout. A tie favours lower annual kWh and then a stable identifier. This is a starting point for comparison. Check exact product suffixes and installation dimensions. If a model is missing from the current edition or fallback sample, choose again. Verify both linked IDs after refreshing the sample and the full catalogue.

## Repair or replacement

[Start with two fridge labels](https://coolcode.ca/tariffbench/applianceplate/#a=2359704&b=4005825). In the December 2026 catalogue, ENERGY STAR IDs 2359704 and 4005825 use 439 and 298 kWh/year respectively. The difference is 141 kWh/year. At 15 Canadian cents per kWh this is $21.15 per year. Check dimensions, installation, actual energy use and expected remaining life.

Use **Repair or replace?** to jump to the comparison. The [Repair Receipt example](https://coolcode.ca/repairreceipt/#a=2359704&b=4005825&oldKwh=439&newKwh=298) uses A as the existing appliance and B as its replacement. The fragment contains only public IDs and rated kWh/year. Prices, provider, rate, years, searches and user inputs stay behind. Enter an actual quote and the full replacement price on the next page. Check the label values, since someone sharing a URL can change them. A missing, identical or invalid pair has no repair link.

## Expand or customize

Set `a` and `b` in `web/settings.json` to distinct public IDs present in both the catalogue and saved sample. For instance, compare 2359704 with 4518603. Set `rate` in cents per kWh, `years` from 1 to 40 and `extra` in dollars for B minus A. A `tolerance` of 0.10 means within 10% of A’s volume. The filter label follows that setting. Keep the original date and ID strings when updating the sample. Run the checks above, including the same-model, swapped-price, fallback and invalid-input cases, before publishing. Test both destinations from the published page.

## 2016 historical energy ratings

The [historical range explorer](https://coolcode.ca/tariffbench/applianceplate/benchmarks/) uses 137 numeric ranges covering 11 appliance categories, including 71 refrigerator classes. ECCC supplied the 2016 numerical data on December 22, 2026, with data-only use permission; the original PDF, name and logo are not reproduced. The JSON preserves class identifiers, lower and upper annual kWh, printed page and unchanged-year notes when marked. It is not a model-level catalogue, legal limit or distribution. The explorer calculates annual cost and compares a manually entered rating only against the class endpoints. No new API or secret is required.
