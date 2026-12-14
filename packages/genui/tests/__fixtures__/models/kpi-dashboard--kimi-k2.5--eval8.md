Q3 is a growth story with one clear exception: revenue accelerated each month to **$1.74M in
September** and you added **345 new customers**, but **churn came in at 2.4%** — 0.4 percentage
points above target.

```ligax-ui
{"v":1,"id":"q3-dashboard","title":"Q3 Performance Dashboard","state":{"rev_jul":1.50,"rev_aug":1.58,"rev_sep":1.74,"churn":0.024,"churn_target":0.02,"nps":41,"emea":120,"apac":85,"americas":140}}
{"derive":{"total_rev":"rev_jul + rev_aug + rev_sep","total_new":"emea + apac + americas"}}
{"id":"root","t":"stack","c":["title","kpi-row","charts-row","churn-card"],"gap":"md"}
{"id":"title","t":"heading","text":"Q3 at a Glance","level":2,"sub":"July — September 2026"}
{"id":"kpi-row","t":"stats","items":[{"label":"Q3 Revenue","value":"=total_rev","fmt":"num","sub":"$M","tone":"success"},{"label":"Sep Revenue","value":"=rev_sep","fmt":"num","sub":"$M","tone":"success"},{"label":"New Customers","value":"=total_new","fmt":"num","tone":"info"},{"label":"NPS","value":"=nps","fmt":"num","tone":"info"},{"label":"Churn","value":"=churn","fmt":"pct","sub":"Target 2.0%","tone":"=churn > churn_target ? 'warning' : 'success'"}]}
{"id":"charts-row","t":"grid","c":["revenue-chart","region-chart"],"cols":2}
{"id":"revenue-chart","t":"chart","kind":"bar","x":["Jul","Aug","Sep"],"series":[{"name":"Revenue","data":[1.50,1.58,1.74]}],"title":"Monthly Revenue ($M)","h":220}
{"id":"region-chart","t":"chart","kind":"donut","series":[{"name":"EMEA","data":120},{"name":"APAC","data":85},{"name":"Americas","data":140}],"title":"New Customers by Region","h":220}
{"id":"churn-card","t":"card","title":"Churn vs Target","subtitle":"Only red flag this quarter","tone":"warning","c":["churn-progress","churn-callout"]}
{"id":"churn-progress","t":"progress","value":"=churn","max":0.05,"limit":"=churn_target","label":"Actual rate","fmt":"pct"}
{"id":"churn-callout","t":"callout","text":"**0.4 pp above target** — pull forward retention-team review.","tone":"warning"}
```
