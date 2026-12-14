The main swing factor is the **average lease payment across all five years**—including whatever
you’d pay after the first lease ends. With the illustrative assumptions below, buying comes out
about **$2,500 cheaper** over five years. Adjust the inputs to match actual quotes; the result is a
comparison, not a substitute for checking the contract details.

```ligax-ui
{"v":1,"id":"car-lease-buy-5yr","title":"Lease vs. buy — 5-year comparison","state":{"price":40000,"buyApr":6.5,"down":5000,"resale":20000,"buyMaint":150,"leaseMonthly":500,"leaseUpfront":3500,"leaseFees":1000,"leaseMaint":50}}
{"derive":{"buyPayment":"pmt(buyApr/1200,60,price-down)","buyCost":"down+buyPayment*60+buyMaint*60-resale","leaseCost":"leaseUpfront+leaseMonthly*60+leaseFees+leaseMaint*60","difference":"abs(buyCost-leaseCost)","winner":"if(buyCost<leaseCost,\"Buying\",\"Leasing\")","breakEvenLease":"(buyCost-leaseUpfront-leaseFees-leaseMaint*60)/60"}}
{"id":"root","t":"stack","c":["assumptions","buy","lease","result","note"],"gap":"md"}
{"id":"assumptions","t":"callout","title":"Starting assumptions","tone":"info","text":"Five-year horizon; $40,000 purchase price. Illustrative inputs—not market quotes. Compare the lease using its average monthly payment across the full five years, not just the first contract."}
{"id":"buy","t":"section","title":"Buying"}
{"id":"buyInputs","t":"grid","cols":2,"c":["price","buyApr","down","resale","buyMaint"]}
{"id":"price","t":"slider","bind":"price","label":"Car price ($)","min":20000,"max":80000,"step":1000,"fmt":"usd"}
{"id":"buyApr","t":"slider","bind":"buyApr","label":"Loan APR (%)","min":0,"max":15,"step":0.1,"fmt":"pct"}
{"id":"down","t":"slider","bind":"down","label":"Down payment ($)","min":0,"max":20000,"step":500,"fmt":"usd"}
{"id":"resale","t":"slider","bind":"resale","label":"Estimated resale value after 5 years ($)","min":0,"max":40000,"step":500,"fmt":"usd"}
{"id":"buyMaint","t":"slider","bind":"buyMaint","label":"Average maintenance per month ($)","min":0,"max":500,"step":10,"fmt":"usd"}
{"id":"lease","t":"section","title":"Leasing"}
{"id":"leaseInputs","t":"grid","cols":2,"c":["leaseMonthly","leaseUpfront","leaseFees","leaseMaint"]}
{"id":"leaseMonthly","t":"slider","bind":"leaseMonthly","label":"Average lease payment per month across 5 years ($)","min":200,"max":1200,"step":10,"fmt":"usd"}
{"id":"leaseUpfront","t":"slider","bind":"leaseUpfront","label":"Total due at signing / upfront across 5 years ($)","min":0,"max":10000,"step":250,"fmt":"usd"}
{"id":"leaseFees","t":"slider","bind":"leaseFees","label":"Estimated total lease-end / other fees ($)","min":0,"max":5000,"step":100,"fmt":"usd"}
{"id":"leaseMaint","t":"slider","bind":"leaseMaint","label":"Average maintenance per month ($)","min":0,"max":500,"step":10,"fmt":"usd"}
{"id":"result","t":"card","title":"Estimated 5-year cost","c":["resultStats","recommendation","breakEven"]}
{"id":"resultStats","t":"stats","items":[{"label":"Buy","value":"=buyCost","fmt":"usd","sub":"Loan payments + down payment + maintenance − resale"},{"label":"Lease","value":"=leaseCost","fmt":"usd","sub":"Payments + upfront + fees + maintenance"},{"label":"Lower-cost option","value":"=winner","sub":"Estimated difference: {{fmt(difference,\"usd\")}}"}]}
{"id":"recommendation","t":"callout","title":"What the assumptions suggest","tone":"info","text":"Based on these inputs, {{winner}} is estimated to cost {{fmt(difference,\"usd\")}} less over five years."}
{"id":"breakEven","t":"md","text":"At these buying assumptions, the lease would break even at about **{{fmt(breakEvenLease,\"usd\")}} per month**, averaged over five years, with the lease upfront, fees, and maintenance entered above."}
{"id":"note","t":"collapsible","title":"What this estimate leaves out","open":false,"c":["limitations"]}
{"id":"limitations","t":"md","text":"This simplified estimate excludes taxes, registration, insurance, fuel, and the time value of money. It assumes the buy loan is paid off in 60 months and that the car can be sold for the estimated resale value. Lease mileage limits, wear charges, and the cost or terms of a second lease can materially change the result. Use comparable out-the-door purchase and lease quotes, and check the lease’s mileage and end-of-term terms."}
```

With the starting assumptions, buying is estimated at about **$35,000** and leasing at **$37,500**
over five years. The estimate is especially sensitive to resale value and the true five-year average
lease payment.
