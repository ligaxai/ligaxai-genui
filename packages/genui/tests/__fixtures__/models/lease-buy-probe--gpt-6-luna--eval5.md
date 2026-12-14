The key unknowns are the actual lease quote and what the car will be worth after five years. With
the illustrative assumptions below, **buying comes out cheaper**—but use your real quotes and resale
estimate before deciding. The comparison excludes taxes, insurance, fuel, and any difference in
maintenance.

```ligax-ui
{"v":1,"id":"car-lease-vs-buy-5yr","title":"Lease or buy a $40,000 car?","state":{"price":40000,"down":8000,"apr":6.5,"resale":18000,"leaseMonthly":500,"leaseDue":3000}}
{"derive":{"loan":40000-down,"buyPayment":"pmt(apr/1200,60,loan)","buyNet5":"down+60*buyPayment-resale","leaseTotal5":"leaseDue+60*leaseMonthly","difference":"leaseTotal5-buyNet5","breakEvenResale":"down+60*buyPayment-leaseTotal5","winner":"if(difference>0,\"Buying is cheaper on these assumptions\",\"Leasing is cheaper on these assumptions\")"}}
{"id":"root","t":"stack","c":["intro","inputs","results","caveats"],"gap":"md"}
{"id":"intro","t":"callout","title":"Illustrative comparison","text":"Assumes a 60-month loan and 60 lease payments at the same monthly quote. Replace the defaults with your actual financing, lease, and resale estimates; lease contracts are often shorter than five years.","tone":"info"}
{"id":"inputs","t":"card","title":"Adjust the assumptions","c":["down","apr","resale","leaseMonthly","leaseDue"]}
{"id":"down","t":"slider","bind":"down","label":"Down payment when buying","min":0,"max":16000,"step":500,"fmt":"usd"}
{"id":"apr","t":"slider","bind":"apr","label":"Loan APR","min":0,"max":15,"step":0.25,"fmt":"pct"}
{"id":"resale","t":"slider","bind":"resale","label":"Estimated resale value after 5 years","min":8000,"max":30000,"step":500,"fmt":"usd"}
{"id":"leaseMonthly","t":"slider","bind":"leaseMonthly","label":"Lease payment per month","min":250,"max":900,"step":10,"fmt":"usd"}
{"id":"leaseDue","t":"slider","bind":"leaseDue","label":"Lease cash due at signing","min":0,"max":8000,"step":250,"fmt":"usd"}
{"id":"results","t":"card","title":"Five-year estimated cost","c":["winner","stats","breakEven","comparison"]}
{"id":"winner","t":"badge","text":"={{winner}}","tone":"=if(difference>0,\"success\",\"warning\")"}
{"id":"stats","t":"stats","items":[{"label":"Buy: net cost after resale","value":"=buyNet5","fmt":"usd","sub":"Down payment + 60 loan payments − resale value"},{"label":"Lease: payments + due at signing","value":"=leaseTotal5","fmt":"usd","sub":"Assumes 60 payments at the entered amount"},{"label":"Difference (lease minus buy)","value":"=difference","fmt":"usd","sub":"Positive means buying costs less"}]}
{"id":"breakEven","t":"md","text":"**Break-even resale value:** {{fmt(breakEvenResale,\"usd\")}}. If the car is worth more than that after five years, buying is cheaper under these assumptions; if it is worth less, leasing is cheaper."}
{"id":"comparison","t":"table","title":"Cost components","cols":[{"key":"option","label":"Option"},{"key":"upfront","label":"Upfront"},{"key":"payments","label":"Payments over 5 years"},{"key":"end","label":"Value at year 5"}],"rows":[{"option":"Buy","upfront":"=down","payments":"=60*buyPayment","end":"=resale"},{"option":"Lease","upfront":"=leaseDue","payments":"=60*leaseMonthly","end":"$0 assumed"}]}
{"id":"caveats","t":"callout","title":"Check before deciding","text":"A five-year lease may involve more than one contract, so the payment and fees may change. Include taxes, acquisition/disposition fees, mileage limits, excess-wear charges, and any down payment in the actual quote. Buying leaves you with an asset to sell; leasing generally means no car to sell at the end. Also compare maintenance coverage and how much you value flexibility.","tone":"warning"}
```

A useful rule of thumb: **buying tends to suit you if you’ll keep the car, drive a lot, and want
resale value; leasing tends to suit you if you want a newer car regularly and the mileage and
condition limits work for you.** The figures above are an estimate, not a quote.
