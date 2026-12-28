# Heat Bench

Compare oil, natural gas, propane, electric-resistance and heat-pump operating scenarios from actual annual consumption. A local calculator, with no API key or scheduled collector.

<!-- coolcode:guide -->
Start with a complete year of bills and separate space heating from hot water, cooking and other electricity use. Enter your own marginal prices, equipment efficiency, seasonal COP range and backup share. Results show delivered heat, annual costs, savings ranges and simple payback. Initial values are clearly labelled examples, not current utility tariffs. Choose a province or territory to look up heat-pump programs. In BC, Manitoba, Saskatchewan or Nova Scotia, send estimated electricity use to Tariff Bench to see how the power bill might change. This tool does not size heating equipment or establish rebate eligibility.
<!-- /coolcode:guide -->

## Read the cost comparison

Enter your billed units and unit price for the selected fuel. Changing the source keeps your numbers, so review both fields before comparing costs. A chart shows the current system, heat pump at each end of the seasonal COP range and electric resistance on one scale. The two pump bars merge when the COP values are equal.

Choose Monthly average to divide annual operating costs and savings by twelve. Individual monthly bills will vary. Heat demand stays annual, simple payback stays in years, and annual exports and transfers use the original values. The navigation above the form jumps between the inputs, results, bill comparison and saved scenarios.

## Method and limits

NRCan's [Air-source Heat Pump Sizing and Selection Guide, Table 8](https://publications.gc.ca/collections/collection_2021/rncan-nrcan/M154-138-2020-eng.pdf) supplies higher-heating-value factors: oil 10.61 kWh/L, natural gas 10.36 kWh/m³, propane 7.03 kWh/L. Delivered heat equals recorded use × factor × heating share × efficiency × weather adjustment. Heat-pump electricity is its allocated heat share divided by seasonal COP; backup costs and additional annual maintenance are added. Both ends of the COP range are calculated.

COP is a seasonal assumption, not an instantaneous mild-weather rating. [NRCan explains the distinction and climate sensitivity](https://natural-resources.canada.ca/energy-efficiency/energy-star/heating-cooling-heat-pump). Fixed charges, financing, cooling, fuel-price escalation, replacement cycles and equipment life are excluded. Simple payback may not occur and is not a forecast. Electricity from a whole-home bill must not all be treated as heating.

## Expand or customize

Edit `config/defaults.json` for documented starting assumptions and source references. Keep `fuelKwh` consistent with the reviewed constants in `web/model.mjs` if changing supported fuels. The builder copies the default settings into the site. Visitors can enter values beyond all defaults, label and save any number of scenarios, load them again and export CSV. No account or remote database is used.

## Develop and publish

Run `node --test tests/*.test.mjs`, `python3 -m unittest discover -s tests -v` and `python3 scripts/build.py` here for local checks. Publish through the [Tariff Bench build](../../README.md) at the repository root. It sets the final URLs for both calculator pages. Keep the `heatbench` section ID and saved scenario keys.

Bills, prices and scenarios stay in the browser. Explicitly saved scenarios use `coolcode:heatbench:scenarios:v1`; clearing site storage removes them. The standard visit counter never receives scenario values. Reference factors reviewed 2026-11-26 UTC.

## Ready-to-use example

[Electric Baseboard vs Heat Pump Cost Calculator](https://coolcode.ca/tariffbench/heatbench/electric-baseboard-heat-pump.html) opens this scenario in the same tool. Start with 12,000 kWh of electric baseboard heating a year at an example $0.18 per kWh. The heat-pump comparison uses a range of seasonal efficiencies. Enter the heating portion of your electricity bill and your own price.

## Check the bill and rebates

Choose an area after editing the heating scenario. Rebate Routes receives a province or territory and the heat-pump project filter. Tenure stays open. Confirm intake and eligibility with the program.

The Tariff Bench button sends the province and low and high annual kWh only after you click. The transfer uses same-tab session storage under `coolcode:tariffbench:heat-v1`, with a version and timestamp. Tariff Bench removes the entry when read and rejects transfers over five minutes old. Prices, raw bills and scenario names stay here. Only the fixed fragment `#heating` appears in the destination URL.

For each seasonal COP, divide the heat supplied by the pump by that COP. Add any heat delivered by electric resistance backup one for one. Fuel backup contributes no electricity to this figure. With delivered heat and an unspecified existing backup source, enter the actual fuel or select electric backup before comparing. Tariff Bench spreads use evenly over 365 days and compares both options against the same other household use. This is an average, so allow for higher winter use.
