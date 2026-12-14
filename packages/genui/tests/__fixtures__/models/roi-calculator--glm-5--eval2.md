Here's a what-if calculator for your paid ads campaign. Drag any slider to see how the numbers move
— the break-even table underneath tells you exactly which lever to fix when the campaign runs red.

```ligax-ui
{"v":1,"id":"ads-roi","title":"Paid Ads ROI Calculator","h":720,"display":"panel","state":{"budget":20000,"cpc":1.20,"conv":0.03,"aov":85,"margin":0.40}}
{"derive":{"clicks":"budget / cpc"}}
{"derive":{"orders":"clicks * conv"}}
{"derive":{"revenue":"orders * aov"}}
{"derive":{"productGross":"revenue * margin"}}
{"derive":{"grossProfit":"productGross - budget"}}
{"derive":{"roi":"grossProfit / budget"}}
{"derive":{"cpa":"budget / orders"}}
{"derive":{"beConv":"cpc / (aov * margin)"}}
{"derive":{"beAov":"cpc / (conv * margin)"}}
{"derive":{"beCpc":"conv * aov * margin"}}
{"derive":{"beMargin":"cpc / (conv * aov)"}}
{"derive":{"profitTone":"grossProfit >= 0 ? 'success' : 'danger'"}}
{"derive":{"statusText":"grossProfit >= 0 ? 'Profitable campaign' : 'Campaign running at a loss'"}}
{"id":"root","t":"stack","c":[
{"id":"inputs-card","t":"card","title":"Campaign inputs","c":[
{"id":"inputs-grid","t":"grid","cols":2,"c":[
{"id":"s-budget","t":"slider","bind":"budget","label":"Monthly ad budget","min":1000,"max":100000,"step":500,"fmt":"usd"},
{"id":"s-cpc","t":"slider","bind":"cpc","label":"Cost per click","min":0.10,"max":10,"step":0.05,"fmt":"usd"},
{"id":"s-conv","t":"slider","bind":"conv","label":"Conversion rate","min":0.001,"max":0.20,"step":0.001,"fmt":"pct"},
{"id":"s-aov","t":"slider","bind":"aov","label":"Average order value","min":5,"max":500,"step":5,"fmt":"usd"},
{"id":"s-margin","t":"slider","bind":"margin","label":"Gross margin","min":0.05,"max":0.90,"step":0.01,"fmt":"pct"}
]}]},
{"id":"funnel-stats","t":"stats","items":[
{"label":"Clicks","value":"=clicks","fmt":"int"},
{"label":"Orders","value":"=orders","fmt":"int"},
{"label":"Revenue","value":"=revenue","fmt":"usd"}
]},
{"id":"profit-stats","t":"stats","items":[
{"label":"Gross profit (after ads)","value":"=grossProfit","fmt":"usd","tone":"=profitTone"},
{"label":"ROI on ad spend","value":"=roi","fmt":"pct","tone":"=profitTone"},
{"label":"Cost per order","value":"=cpa","fmt":"usd"}
]},
{"id":"result-callout","t":"callout","title":"{{statusText}}","text":"{{fmt(orders,'int')}} orders generate {{fmt(revenue,'usd')}} in revenue. Product gross profit is {{fmt(productGross,'usd')}}; after {{fmt(budget,'usd')}} in ad spend, the campaign nets {{fmt(grossProfit,'usd')}} — a {{fmt(roi,'pct')}} return on ad spend.","tone":"=profitTone"},
{"id":"be-section","t":"section","title":"Break-even levers","subtitle":"Move any one lever to its break-even value (holding the others constant) to cover ad spend","c":[
{"id":"be-md","t":"md","text":"| Lever | Break-even | Current |\n|---|---|---|\n| **Conversion rate** | {{fmt(beConv,'pct')}} | {{fmt(conv,'pct')}} |\n| **Cost per click** | {{fmt(beCpc,'usd')}} | {{fmt(cpc,'usd')}} |\n| **Avg order value** | {{fmt(beAov,'usd')}} | {{fmt(aov,'usd')}} |\n| **Gross margin** | {{fmt(beMargin,'pct')}} | {{fmt(margin,'pct')}} |"}
]},
{"id":"presets","t":"presets","label":"Quick scenarios","options":[
{"label":"Starting point","note":"$20K budget, 3% conv, 40% margin","set":{"budget":20000,"cpc":1.20,"conv":0.03,"aov":85,"margin":0.40}},
{"label":"Break-even","note":"Lift conversion to ~3.5%","set":{"budget":20000,"cpc":1.20,"conv":0.0353,"aov":85,"margin":0.40}},
{"label":"Profitable","note":"5% conv, $1 CPC, $95 AOV, 45% margin","set":{"budget":20000,"cpc":1.00,"conv":0.05,"aov":95,"margin":0.45}},
{"label":"Lean & efficient","note":"$5K budget, 4% conv, $120 AOV, 50% margin","set":{"budget":5000,"cpc":0.80,"conv":0.04,"aov":120,"margin":0.50}}
]}
]}
```

**How the math works**

- **Clicks** = budget ÷ CPC
- **Orders** = clicks × conversion rate
- **Revenue** = orders × AOV
- **Gross profit (after ads)** = revenue × margin − ad spend — this is what's left after paying for
  both the product and the traffic
- **ROI** = gross profit ÷ ad spend

**The starting numbers are actually unprofitable.** At $20,000 budget, $1.20 CPC, 3% conversion, $85
AOV and 40% margin, the campaign generates $42,500 in revenue but only $17,000 in product gross
profit — which doesn't cover the $20,000 ad spend. You end up **−$3,000** (a −15% ROI).

The **break-even table** shows the fix: you'd need to lift conversion from 3% to 3.53%, or drop CPC
from $1.20 to $1.02, or raise AOV from $85 to $100, or raise margin from 40% to 47% — any _one_ of
those moves gets you to break-even. Try the "Profitable" or "Lean & efficient" preset to see a
healthy campaign, then drag the sliders to find your own threshold.
