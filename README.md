# Tariff Bench

[Open the electricity cost calculator](https://coolcode.ca/tariffbench/).

[Compare Ontario electricity plans with Green Button XML, hourly CSV or a sample EV](https://coolcode.ca/tariffbench/ontario/).

Estimate how much your NAS, desktop, heater or other device adds to the household electricity bill. Compare BC Hydro tiered and flat residential service, with optional time-of-day overlays, or calculate Manitoba Hydro, SaskPower and Nova Scotia Power standard residential service. No account, API key, file upload or installation is required.

<!-- coolcode:guide -->
Open Away Watts. The simulated meter steps up 300 W at 02:00 on all ten away mornings. Try a 350 W threshold, then model the original jump as a one-hour device in Tariff Bench.

Choose a provider and open Which fridge costs more? Guess from two labels, then add the more efficient fridge to the bill calculator. Change the price per kWh to compare operating costs, or use the 2016 rating ranges to check an older appliance.

In Ontario, move the November sample car from 5 pm to midnight. Both schedules use 917.56 kWh, but the lowest energy cost changes from Tiered at $102.77 to ultra-low overnight at $98.36. Compare your own complete months with a local Green Button XML or CSV. For BC, Manitoba, Saskatchewan and Nova Scotia, start with household kWh and add measured watts, an ENERGY STAR model or a heating estimate from Heat Bench. Basic charges apply once. Rate reviews are separate from monthly appliance checks.
Choose Manitoba and open Heating costs. Compare a full year of fuel use or try the electric baseboard example. Select the bill comparison to see how the heat pump’s electricity use affects your household bill. The spread over the year is even, so a winter bill can be higher.
<!-- /coolcode:guide -->

## [Heat Bench](https://coolcode.ca/tariffbench/heatbench/)

The [heating calculator](merged/heatbench/README.md) and its [baseboard example](https://coolcode.ca/tariffbench/heatbench/electric-baseboard-heat-pump.html) use local calculations. Update assumptions in `merged/heatbench/config/defaults.json` and check the model tests. The link carries only the selected province in a fragment. Change the example prices to match your bill. The existing one-time transfer sends the province and annual electricity range within the same tab. No scenarios leave the browser. Appliance refresh and rate reviews have separate schedules.

Run `node --test tests/*.test.mjs`, `python3 -m unittest discover -s tests -v` and `python3 scripts/build.py` at the project root. With Playwright and Chromium installed, run `python3 tests/browser_smoke.py`. Repeat the test commands in `merged/heatbench/`. The parent build publishes only generated site files, including the section under `heatbench/`. Push the reviewed changes to main for the parent Pages workflow. Verify the nested canonical URLs, sitemap and bookmarks from `/heatbench/` after publishing. Retain the `heatbench` section counter and the existing parent scheduler.

## [Away Watts](https://coolcode.ca/tariffbench/away-watts/)

Use the Ontario single-meter XML or CSV format. Files stay in the tab. Choose the local clock and mark the first and last mornings away, inclusive. For each date we average midnight through 05:59, skipping incomplete or clock-change windows. A jump compares adjacent whole hours within the same morning. A regular jump can suggest a test but cannot identify a device. A transfer to the bill calculator includes just rounded watts and assumed hours in a fragment. Choose a provider there separately.

Daily lows come from [ECCC GeoMet](https://api.weather.gc.ca/collections/climate-daily?lang=en). Contains information licensed under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada). For each eligible away morning use the closest low within tolerance, with earliest date as tie breaker and reuse allowed. A daily low can occur outside these hours. Unmatched mornings stay in totals and drop out of the paired difference. The sample has 9.57 kWh over 60 hours. At the Ontario example rate of 9.1 cents per kWh that is about 87 cents before taxes and fixed charges.

To add a preset, add its climate ID, name and dated lows in web/away-watts/settings.json. For the November 2026 example [repeat the source query](https://api.weather.gc.ca/collections/climate-daily/items?f=json&CLIMATE_IDENTIFIER=6158731&datetime=2026-11-01%2F2026-11-30&limit=500&sortby=LOCAL_DATE), check LOCAL_DATE and MIN_TEMPERATURE, and use null for missing and flagged observations. Preserve earlier editions. Set the first and last mornings, clock, threshold and tolerance in the same file. To change the example load edit sample in night.mjs and check the counted rises. The on-demand button sends only station ID and full file date range to ECCC. To verify and publish run the tests and Pages steps below, including tests/browser_smoke.py.

## Appliance Plate

[Open Appliance Plate](https://coolcode.ca/tariffbench/applianceplate/). Its source, backup data, documentation and tests live in [merged/applianceplate](merged/applianceplate/). The main build runs that project’s build and publishes its output under `/tariffbench/applianceplate/`, keeping the `applianceplate` metrics ID. Its original source was [jsdyer/applianceplate at 06d322490e](https://github.com/jsdyer/applianceplate/tree/06d322490e8e4b695552d79573d4c521e72ec173).

Run `node --test tests/*.test.mjs` and `python3 -m unittest discover -s tests` in both directories. After the main build, run `python3 tests/browser_smoke.py` in each. The parent test checks the handoff and the nested test covers the backup data.

## Ontario hourly comparison

Try [5 pm](https://coolcode.ca/tariffbench/ontario/#evening) or [midnight](https://coolcode.ca/tariffbench/ontario/#overnight). A fictional home uses 665.56 kWh in November 2026, including 650 W between midnight and 7 am. Add 12 kWh from the wall on each of 21 weekdays for a 917.56 kWh month. Starting the two-hour charge at 5 pm costs $184.04 on ULO. At midnight that drops to $98.36. Tiered stays at $102.77. The prices exclude delivery, regulation, corrections, tax and rebates. They do not establish plan eligibility.

- [OEB residential rates](https://www.oeb.ca/rates-and-your-bill/electricity-rates), [observed holidays](https://www.oeb.ca/rates-and-your-bill/electricity-rates/time-use-holiday-schedule) and [official bill calculator](https://www.oeb.ca/_html/calculator/en/electricity/res/). Apply the November 1, 2026 energy prices to **all** complete selected months. This is a comparison using one tariff edition, including for earlier usage. Tiered allowances reset each calendar month. The utility's cycle can differ.
- [Green Button](https://www.oeb.ca/consumer-information-and-protection/green-button) exports should contain one electricity interval import meter. Unzip before opening. The parser accepts ESPI watt-hours (unit 72) with a power-of-ten multiplier. Reject ambiguous consumption channels, unsupported units, invalid intervals and duplicates. Flag available meter quality codes. Check estimates against the utility’s own records.
- CSV uses interval starts with a UTC offset, Z or Unix seconds, in columns <code>start,kWh</code> or <code>start,Wh</code> followed by an optional <code>duration</code> column in seconds. Default is 3600 seconds. See the [synthetic example](https://coolcode.ca/tariffbench/ontario/sample.csv). Full, aligned shorter intervals are combined into clock hours. The file limit is 32 MiB. Only Toronto local time is supported. The holiday calendar covers 2025–27. Transition months contain 23- or 25-hour days. Months with gaps remain excluded even if missing hours are off-peak. Separate original-hour export retains all complete hours, including complete hours in partial months.
- The EV uses a fixed kWh per session from the wall, divided among actual local hours, with time changes explicitly marked. Selected days include observed holidays. Test real equipment limits separately. Moving use takes a proportional share from 16:00–21:00 on each selected day, capped at available consumption, into the early morning of **that same day**. Changing a scenario never edits the meter file. ULO crossover tests 0.1 kWh increments up to 150 kWh and uses each month's separate tier threshold.
- The public preset links accept <code>#evening&amp;kwh=12.5</code> and <code>#overnight&amp;kwh=12.5</code> for 0.1–150.0 kWh from a public example. No visitor file or adjusted value is put into a link. The companion Ontario car comparison can reuse the same static edition and model. Live meter or account access is never requested.

## Meter and runtime preview

The dial shows the added devices’ share of household electricity use for this billing period. At zero total use there is no share to display. Choose a plan on the meter to see what those devices add to the bill. The full estimate and results export keep all plans for the selected provider.

In the devices panel, choose a row and move the hours slider to see how the household bill would change under the meter’s plan. This uses the same tariff calculation, keeping time-of-day shares and other inputs fixed. The preview leaves your scenario untouched until you select **Use these hours**.

## Rate edition and calculations

`web/rates.json` is the reviewed, versioned source of rates and official source links. It is bundled with the application; a build does **not** fetch rates or change the review timestamp.

| Service | Effective date | Included charges |
| --- | --- | --- |
| BC Hydro tiered (RS 1101) | April 1, 2026 | $0.1187/kWh up to **22.1918 kWh per billing day**, then $0.1408/kWh; $0.2344/day basic charge |
| BC Hydro flat (RS 1151) | April 1, 2026 | $0.1270/kWh and $0.25/day basic charge |
| BC riders (RS 1901 / 1904) | April 1, 2026 | −1.5% deferral rider and 0% trade income rider on base energy plus basic charge |
| BC time of day (RS 2101) | July 1, 2026 | −$0.05/kWh overnight (23:00–07:00), +$0.05/kWh at peak (16:00–21:00), daily in utility local time; other hours unchanged |
| Manitoba Hydro standard residential | January 1, 2026 | $0.09970/kWh; $9.84/month at or below 200 A or $19.68/month above 200 A |
| SaskPower standard residential (E01/E03) | February 1, 2026 | $0.15476/kWh; $31.16/month; municipal surcharges excluded |
| NS standard residential | May 1, 2026 | Published combined customer energy rate $0.19128/kWh; $20.08 per billed month |

**BC riders exclude RS 2101 adjustments**, as specified in the electric tariff. NS's published combined energy price includes its listed fuel, operational and efficiency charges. The raw energy line in the tariff book is a different figure; do not substitute it without accounting for applicable riders, or add riders a second time to the combined price.

The [Manitoba Hydro example](https://coolcode.ca/tariffbench/manitoba-hydro-electricity-cost/) and [SaskPower example](https://coolcode.ca/tariffbench/saskpower-electricity-cost/) calculate 600 kWh plus a 60 W device for 30 days. Use the matching service on your utility bill. Manitoba seasonal and diesel-zone service and Saskatchewan diesel, farm, bulk and other utility rates are outside this edition. The worked examples are generated from the same reviewed tariff fields used by the calculator.

Official sources are linked in `web/rates.json` and in the tool: [BC electric tariff](https://www.bchydro.com/content/dam/BCHydro/customer-portal/documents/corporate/tariff-filings/electric-tariff/bchydro-electric-tariff.pdf), [NS standard rates](https://www.nspower.ca/your-home/residential-rates/standard-residential-service-rate), and [NS tariff book](https://www.nspower.ca/docs/default-source/regulatory/tariff-book-2026.pdf).

- Device kWh = watts ÷ 1000 × daily hours × quantity × billing days. A nameplate is not an average draw; use measurements for cycling loads and distinguish UPS overhead from its downstream devices.
- Added-device cost = whole-house bill with devices − whole-house bill without devices. Fixed charges occur once; devices share one tier. This estimates a change to the household bill, not a standalone service account for each device.
- Time-of-day percentages describe energy, not simply hours. Defaults illustrate constant use across 24 hours. Changes to these shares do not change overall kWh.
- Annualized results apply the same daily use for 365 days, 365 BC daily charges or 12 MB, SK or NS monthly charges, at the displayed rate edition. They are not a future-rate or seasonal-use forecast.
- BC tier/flat crossover includes the fixed-charge difference; identical time-of-day adjustments cancel in that comparison.
- All amounts are CAD. Currency is rounded for display only. Taxes are excluded unless the visitor supplies a simple effective percentage. No tax rate, provincial rebate, special charge, credit or payment adjustment is inferred.
- Use actual utility billing periods. Split estimates at tariff change dates. NS billing months are entered separately from days, including fractional months if applicable to the actual bill.
- Standard service only: NS thermal-storage time-of-day and enrollment-limited time-of-use/critical-peak programs are not modelled. BC meter/account eligibility is not inferred.

## Privacy

Ontario meter files are parsed in tab memory only. Clear the file or reload to reset. The app never requests utility credentials or transmits interval readings. A downloaded hourly CSV contains dates and usage. Treat it as private. The Ontario application loads its static code, illustration, shared site helpers and reviewed electricity rate sheet.

The application fetches its public `rates.json` and `presets.json`, then calculates locally. Private values and imported files stay local. Links to Appliance Plate carry the provider region and public model IDs. A namespaced browser-storage key, `coolcode:tariffbench:scenario:v1`, is written only by **Save on this device**, read only by **Restore saved**, and removed by **Delete saved**. Files you export contain your entered device names and usage. The common CoolCode aggregate visit counter does not receive calculator inputs.

## Expand or customize

For the Ontario page, verify OEB rates, winter/summer periods and all observed holidays before editing <code>web/ontario/edition.json</code>. Keep prior source dates in Git. Match the sample month to its actual calendar, update period logic in <code>web/ontario/model.mjs</code> when needed, then update the worked examples in the page, README, sample CSV and tests together. Check the public sample handoff as well as the bill and chart. The builder adds the Ontario route to the project sitemap. No credentials, scheduled collection, new Worker or external meter connection are needed. The monthly appliance job stays unchanged.

1. Edit `web/presets.json` to add or change suggested devices. Wattages are explicitly editable illustrations. Visitors can already add custom devices without editing this file (up to a defensive 200-row limit).
2. For tariff updates, review the official customer pages **and** applicable tariff schedules/riders. Edit `web/rates.json`; record the true effective dates, a new `edition`, genuine `reviewed_at`, and a conservative `valid_through`. Never refresh these fields merely because a build succeeded. Keep earlier editions accessible in Git history.
3. Update rate examples and coverage here, plus model tests where the tariff structure changes. The UI derives displayed prices from the config. If a plan adds seasonal periods or eligibility rules, implement and test them before adding it to the supported plan list.
4. Run the checks below and inspect both desktop and mobile at a project URL. A push to `main` publishes only after checks pass. PRs build a reviewable artifact without deployment.
5. Update the hub catalogue/guide, audit coverage, generated Worker, sitemap and watchdog registration using [the tool lifecycle](https://github.com/jsdyer/jsdyer.github.io/blob/main/docs/tool-lifecycle.md). Tariffs remain a manual reference. The separate appliance catalogue now refreshes monthly through pages.yml; register that collector and its appliance capture timestamp without treating it as a tariff review. A warning appears after 90 days since review or after the edition's end date; it does not imply rates are verified between reviews.

The 2026 edition ends December 31 because NS has announced 2027 changes. Those future combined charges are not guessed. Confirm the final customer rates and all riders before publishing a new edition.

## Development and checks

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m pip install -r tests/browser-requirements.txt
# Use an installed Chromium-compatible browser, or install Playwright Chromium.
python3 -m playwright install chromium
python3 tests/browser_smoke.py
python3 -m http.server --directory dist 8080
```

The builder is offline and publishes only `web/` with escaped catalogue metadata and search metadata. `dist/` is generated and excluded from Git. Pure math tests cover shared tiers, rider exclusions, exact thresholds, annualization, monthly charges, imports and invalid inputs. The browser smoke test checks live results, invalid states, custom inputs, local persistence, export/import, and mobile overflow at a project subpath. Set `CHROMIUM_PATH` to use a system browser.

## Appliance models and annual energy use

The refrigerator finder uses the [ENERGY STAR residential refrigeration catalogue](https://data.energystar.gov/d/p5st-her9), filtered to records that explicitly list Canada in Markets. The source can include model wildcards and related refrigeration types. It does not represent all appliances sold in Canada or a stock/price check. No certification logo or endorsement is displayed.

Annual kWh is converted to average watts as `annualKwh × 1000 / (365 × 24)` and added at 24 hours/day. The existing tariff engine computes incremental cost using the household's shared tiers. The rating is a test reference; visitors can adjust assumptions. The annual average does not establish a time-of-day load shape or peak power.

Edit `config/appliances.json` to review the export, expected market and minimum coverage. Run `python3 scripts/refresh_appliances.py` or the manual Pages workflow. Monthly collection checks the SODA3 CSV export against a direct count and a second view of the same [ENERGY STAR table](https://data.energystar.gov/resource/p5st-her9.json). Cached column statistics can lag the live catalogue. Before filtering to Canada, the importer checks every unique ID against the brand, model, market, type, annual rating, capacity and certification date. The publisher’s edition must stay the same throughout the download. Appliance Plate reads the same validated snapshot. First publication collects if no snapshot exists. Failed collection prevents deployment; existing published data remains available. Scheduled appliance collection **does not review or advance tariff dates**. The existing tariff validity warning remains active. Register pages.yml cron `31 9 2 * *` and freshness `/tariffbench/data/appliances-status.json` → `capturedAt` with a 45-day tolerance in the watchdog. The separate schedule guard protects this collector only. No key is required.

Appliance Plate links use `#appliance=ENERGY_STAR_ID`. A matching published rating replaces the example load when the calculator is still untouched. Set the household total excluding that appliance and review the time shares.

## Comparing two options

Choose a refrigerator and follow the similar-model link. Appliance Plate opens it as A and suggests a second model if the catalogue has one with the same layout and a capacity within 10%. Bring two models back using the bill comparison link. For example, [compare two 12.1 ft³ labels in Saskatchewan](https://coolcode.ca/tariffbench/?region=sk#first=2359704&second=4005825). Each identifier must match one current record. Recheck both example IDs during catalogue reviews.

Heat Bench can also pass a low and high estimate of annual heating electricity in the same tab. The one-time entry `coolcode:tariffbench:heat-v1` contains a transfer version, timestamp, province and two annual kWh values. The recipient removes it when read and rejects expired, malformed or future-dated transfers. After five minutes, reopen Heat Bench to send another. No consumption enters the URL.

Each option is priced independently against the same household baseline. The estimate spreads annual kWh evenly over 365 days, so actual winter heating costs can differ sharply. Use other household kWh excluding the load under test. Changing the provider or billing assumptions recalculates the comparison. Extra devices, saved scenarios and exports belong to the separate manual estimate.
