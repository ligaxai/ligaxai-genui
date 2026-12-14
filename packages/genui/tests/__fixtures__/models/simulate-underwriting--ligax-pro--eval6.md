Here's a runnable simulation. Press **Run** to play it step by step, then click any step to see what
that agent found. I made up everything except the credit score so the run has something to show, and
I set every other check to pass. That way the result depends only on the credit score.

```ligax-ui
{"v":1,"id":"loan-underwriting-sim","title":"Personal loan underwriting — agent simulation","state":{"score":590,"minScore":640,"referBand":20}}
{"derive":{"gap":"minScore - score","outcome":"score >= minScore ? 'Approve' : (score >= minScore - referBand ? 'Refer' : 'Decline')","outcomeTone":"score >= minScore ? 'success' : (score >= minScore - referBand ? 'warning' : 'danger')"}}
{"id":"root","t":"stack","gap":"md","c":["kpis","inputs","flow1","note"]}
{"id":"kpis","t":"stats","items":[{"label":"Credit score","value":"=score","fmt":"int","tone":"=outcomeTone"},{"label":"Policy minimum","value":"=minScore","fmt":"int"},{"label":"Shortfall","value":"=max(gap,0)","fmt":"int","sub":"points below minimum","tone":"=outcomeTone"},{"label":"Policy outcome","value":"=outcome","tone":"=outcomeTone"}]}
{"id":"inputs","t":"grid","cols":2,"c":["s1","s2"]}
{"id":"s1","t":"slider","bind":"score","label":"Applicant credit score (what-if)","min":300,"max":850,"step":5,"fmt":"int"}
{"id":"s2","t":"slider","bind":"referBand","label":"Refer band below minimum (points)","min":0,"max":60,"step":5,"fmt":"int"}
{"id":"flow1","t":"flow","title":"Application LN-2026-11-0042","run":"manual","delay":900,"src":"flowchart TD\n  intake[\"Intake agent<br/>Validate application\"]:::agent\n  intake --> docs[\"Document agent<br/>Verify uploads\"]:::agent\n  intake --> kyc[\"KYC agent<br/>Identity & sanctions\"]:::agent\n  intake --> credit[\"Credit agent<br/>Bureau pull\"]:::agent\n  intake --> income[\"Income agent<br/>Affordability\"]:::agent\n  docs --> policy{\"Policy check<br/>Rules engine\"}:::guard\n  kyc --> policy\n  credit --> policy\n  income --> policy\n  policy -->|Approve| approve[\"Approved<br/>Offer issued\"]:::ok\n  policy -->|Refer| refer[\"Referred<br/>Manual underwriter\"]:::warn\n  policy -->|Decline| decline[\"Declined<br/>Adverse action notice\"]:::bad","path":{"policy":"=outcome"},"d":{"intake":{"text":"Application received and complete. Routed to four verification agents in parallel.","in":"Personal loan · $15,000 · 36 months · debt consolidation","kv":[{"label":"Fields complete","value":"24 / 24"},{"label":"Duplicate check","value":"None found"},{"label":"Product eligibility","value":"Eligible"}],"log":["Schema validated","Applicant de-duplicated","Fan-out to docs, KYC, credit, income"],"ms":700},"docs":{"text":"All required documents present, legible and consistent with the application.","kv":[{"label":"Payslips (2)","value":"Verified"},{"label":"Bank statements (3 mo)","value":"Verified"},{"label":"Photo ID","value":"Verified"},{"label":"Tamper detection","value":"No anomalies"}],"out":"PASS","ms":1100},"kyc":{"text":"Identity confirmed; no sanctions, PEP or fraud hits.","kv":[{"label":"ID match","value":"98% confidence"},{"label":"Address","value":"Confirmed"},{"label":"Sanctions / PEP","value":"Clear"},{"label":"Device / fraud score","value":"Low risk"}],"out":"PASS","ms":1300},"credit":{"text":"Bureau score {{score}} vs minimum {{minScore}} — {{gap > 0 ? gap + ' points short' : 'meets minimum'}}.","kv":[{"label":"Credit score","value":"={{score}}"},{"label":"Policy minimum","value":"={{minScore}}"},{"label":"Recent delinquencies","value":"1 × 30-day late (14 mo ago)"},{"label":"Utilisation","value":"68%"},{"label":"Hard inquiries (6 mo)","value":"3"}],"out":"=score >= minScore ? 'PASS' : 'FAIL — below minimum'","fail":"=score < minScore","ms":1500},"income":{"text":"Income verified; affordability within limits.","kv":[{"label":"Verified monthly income","value":"$5,200"},{"label":"DTI after new loan","value":"34% (limit 40%)"},{"label":"Employment","value":"Full-time, 3.5 yrs"}],"out":"PASS","ms":1200},"policy":{"text":"Rules evaluated. Docs, KYC and income pass. Credit score {{score}} against minimum {{minScore}} with a {{referBand}}-point refer band → {{outcome}}.","kv":[{"label":"Hard rule: min score","value":"=score >= minScore ? 'Met' : 'Not met'"},{"label":"Refer band floor","value":"=minScore - referBand"},{"label":"Decision","value":"=outcome"}],"log":["R1 documents: pass","R2 KYC: pass","R3 affordability: pass","R4 credit score ≥ minimum: evaluated","Outcome selected"],"ms":800},"approve":{"text":"Offer generated and sent to the applicant."},"refer":{"text":"Queued for a human underwriter with the full agent findings attached."},"decline":{"text":"Declined on credit score. Adverse action notice issued with the principal reason (score below minimum) and bureau details."}}}
{"id":"note","t":"callout","tone":"=outcomeTone","title":"Result: {{outcome}}","text":"Score {{score}} vs minimum {{minScore}}. Scores from {{minScore - referBand}} to {{minScore - 1}} get referred to a human underwriter. Lower scores are declined."}
```

**Result: declined.** A 590 score is 50 points below the 640 minimum. Every other check passes, so
the credit score alone decides it.

How it works:

- **Intake** checks the application, then sends it to the **document, KYC, credit and income
  agents**, which run in parallel.
- **Policy check** combines what they found. The score minimum is a hard rule. I added an optional
  "refer band", set to 20 points by default: scores from 620 to 639 go to a human underwriter
  instead of being declined. 590 is below that band too.
- Use the sliders to try other scenarios. For example, at a score of 625 the result changes to
  **Refer**, and at 640 or higher it's **Approve**.

These underwriting agents don't exist in this workspace yet, so this is only a model. If you want
real ones, ask me to "Create an agent that…" or "Create a space for loan underwriting", and give me
your real policy rules (refer band, debt-to-income limit, required documents) so I can build them
in.
