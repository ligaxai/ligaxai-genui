```ligax-ui
{
  "v": 1,
  "id": "ads-campaign-whatif",
  "title": "Paid Ads Campaign What-If Calculator",
  "state": {
    "budget": 20000,
    "cpc": 1.20,
    "conversionRate": 3,
    "aov": 85,
    "margin": 40
  },
  "derive": {
    "clicks": "=budget / cpc",
    "orders": "=clicks * (conversionRate / 100)",
    "revenue": "=orders * aov",
    "cogs": "=revenue * (1 - margin / 100)",
    "grossProfit": "=revenue - cogs",
    "adSpend": "=budget",
    "netProfit": "=grossProfit - adSpend",
    "roi": "=(netProfit / adSpend) * 100"
  },
  "root": {
    "c": [
      {
        "t": "section",
        "title": "Campaign Inputs",
        "c": [
          {
            "t": "grid",
            "cols": 2,
            "c": [
              {
                "t": "slider",
                "bind": "budget",
                "label": "Ad Budget",
                "min": 5000,
                "max": 100000,
                "step": 1000,
                "fmt": "usd"
              },
              {
                "t": "slider",
                "bind": "cpc",
                "label": "Cost Per Click",
                "min": 0.25,
                "max": 5,
                "step": 0.05,
                "fmt": "usd"
              },
              {
                "t": "slider",
                "bind": "conversionRate",
                "label": "Conversion Rate",
                "min": 0.5,
                "max": 15,
                "step": 0.1,
                "fmt": "pct"
              },
              {
                "t": "slider",
                "bind": "aov",
                "label": "Average Order Value",
                "min": 25,
                "max": 500,
                "step": 5,
                "fmt": "usd"
              },
              {
                "t": "slider",
                "bind": "margin",
                "label": "Gross Margin %",
                "min": 10,
                "max": 80,
                "step": 1,
                "fmt": "pct"
              }
            ]
          }
        ]
      },
      {
        "t": "divider"
      },
      {
        "t": "section",
        "title": "Campaign Performance",
        "c": [
          {
            "t": "stats",
            "items": [
              {
                "label": "Clicks",
                "value": "=round(clicks, 0)",
                "fmt": "int"
              },
              {
                "label": "Orders",
                "value": "=round(orders, 0)",
                "fmt": "int"
              },
              {
                "label": "Revenue",
                "value": "=revenue",
                "fmt": "usd"
              },
              {
                "label": "Gross Profit",
                "value": "=grossProfit",
                "fmt": "usd"
              }
            ]
          }
        ]
      },
      {
        "t": "divider"
      },
      {
        "t": "section",
        "title": "Profitability",
        "c": [
          {
            "t": "grid",
            "cols": 2,
            "c": [
              {
                "t": "kv",
                "title": "Financials",
                "items": [
                  {
                    "label": "Ad Spend",
                    "value": "=adSpend",
                    "fmt": "usd"
                  },
                  {
                    "label": "Gross Profit",
                    "value": "=grossProfit",
                    "fmt": "usd"
                  },
                  {
                    "label": "Net Profit",
                    "value": "=netProfit",
                    "fmt": "usd",
                    "tone": "=if(netProfit >= 0, 'success', 'danger')"
                  }
                ]
              },
              {
                "t": "stat",
                "label": "ROI",
                "value": "=round(roi, 1)",
                "fmt": "pct",
                "tone": "=if(roi >= 0, 'success', 'danger')"
              }
            ]
          }
        ]
      }
    ]
  }
}
```
