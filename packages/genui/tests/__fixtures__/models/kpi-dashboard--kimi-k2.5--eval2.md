Here is your Q3 scan-friendly dashboard. The top row shows the numbers against targets, and the
cards below show trend and regional split.

```ligax-ui
{"v":1,"id":"q3-dashboard","title":"Q3 Performance — At a Glance","state":{}}
{"derive":{}}
{"t":"root","c":[
  {"t":"stats","items":[
    {"label":"Total Revenue","value":4820000,"fmt":"usd","sub":"Q3 2026","tone":"success"},
    {"label":"Churn","value":2.4,"fmt":"pct","sub":"vs 2% target","tone":"danger"},
    {"label":"NPS","value":41,"fmt":"int","sub":"Score","tone":"warning"},
    {"label":"New Customers","value":345,"fmt":"int","sub":"Q3 Total","tone":"neutral"}
  ]},
  {"t":"grid","cols":2,"c":[
    {"t":"card","title":"Monthly Revenue","c":[
      {"t":"chart","kind":"bar","x":["Jul","Aug","Sep"],"series":[{"name":"Revenue","data":[1500000,1580000,1740000]}],"fmt":"usd","h":220}
    ]},
    {"t":"card","title":"New Customers by Region","c":[
      {"t":"stats","items":[
        {"label":"Americas","value":140,"fmt":"int","tone":"brand"},
        {"label":"EMEA","value":120,"fmt":"int","tone":"neutral"},
        {"label":"APAC","value":85,"fmt":"int","tone":"neutral"}
      ]}
    ]}
  ]}
]}
```

Key takeaways at a glance:

- **Revenue** is accelerating through the quarter (+$240K from July to September).
- **Churn** is 0.4 percentage points above target — the only red flag.
- **NPS 41** and **345 new customers** are the other headline numbers, with Americas leading
  regional adds.
