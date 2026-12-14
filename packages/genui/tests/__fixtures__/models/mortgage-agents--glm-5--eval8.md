I'll create an interactive workflow showing the home-loan application journey through specialist AI
agents, with step-by-step execution and an underwriter decision workbench.

```ligax-ui
{"v":1,"id":"home-loan-flow","title":"Home Loan Application Workflow","state":{"loan_amount":360000,"home_value":450000,"monthly_income":9500,"housing_expense":2650,"applicant_name":"Sarah Mitchell","app_id":"HL-2026-1124","other_debt":450,"down_payment":90000},"display":"panel"}
{"derive":{"ltv":"=loan_amount/home_value","dti":"=housing_expense/monthly_income","dti_full":"=(housing_expense+other_debt)/monthly_income","ltv_pct":"=round(ltv*100,1)","dti_pct":"=round(dti*100,1)","dti_full_pct":"=round(dti_full*100,1)","loan_decision":"=ltv<=0.8 && dti_full<=0.43 ? 'Approve' : ltv<=0.9 && dti_full<=0.5 ? 'Review' : 'Decline'","decision_tone":"=loan_decision=='Approve'?'success':loan_decision=='Review'?'warning':'danger'"}}
{"t":"root","c":[{"t":"stack","dir":"col","gap":"lg","c":["app-header","main-flow","underwriter-bench"]}]}
{"id":"app-header","t":"card","tone":"brand","c":[{"t":"stack","dir":"row","gap":"lg","c":[{"t":"kv","items":[{"label":"Applicant","value":"{{applicant_name}}"},{"label":"Application ID","value":"{{app_id}}"}]},{"t":"kv","items":[{"label":"Loan Amount","value":"{{loan_amount}}","fmt":"usd"},{"label":"Home Value","value":"{{home_value}}","fmt":"usd"},{"label":"Down Payment","value":"{{down_payment}}","fmt":"usd"}]},{"t":"kv","items":[{"label":"Monthly Income","value":"{{monthly_income}}","fmt":"usd"},{"label":"Housing Expense","value":"{{housing_expense}}","fmt":"usd"},{"label":"Other Debt","value":"{{other_debt}}","fmt":"usd"}]}]}]}
{"id":"main-flow","t":"flow","title":"Mortgage Application Agent Pipeline","run":"manual","delay":1200,"src":"flowchart TD\n    A[\"Application Intake<br/>AI Agent\"]:::agent\n    B[\"Identity & Document<br/>Verification Agent\"]:::agent\n    C[\"Income & Employment<br/>Verification Agent\"]:::agent\n    D[\"Credit & Liabilities<br/>Analysis Agent\"]:::agent\n    E[\"Affordability<br/>Calculator Agent\"]:::ai\n    F[\"Property Appraisal<br/>Valuation Agent\"]:::agent\n    G[\"Title & Insurance<br/>Verification Agent\"]:::agent\n    H[\"Underwriting Policy<br/>Check Agent\"]:::ai\n    I[\"Underwriter Report<br/>& Decision\"]:::human\n    A --> B --> C --> D --> E --> F --> G --> H --> I\n    classDef agent fill:#e8f4fd,stroke:#2563eb,stroke-width:2px\n    classDef ai fill:#fef3c7,stroke:#d97706,stroke-width:2px\n    classDef human fill:#dcfce7,stroke:#16a34a,stroke-width:2px","d":{"A":{"text":"Receives application, validates completeness, assigns tracking ID","in":["SSN","Employment info","Property address","Loan amount"],"out":["Application ID","Completeness score","Missing docs list"],"agent":"Application Intake Agent","tone":"info"},"B":{"text":"Verifies identity against government databases, validates document authenticity","in":["Government ID","SSN verification","Address history"],"out":["Identity verified","Doc authenticity score","Fraud flags"],"agent":"ID Verification Agent","tone":"info"},"C":{"text":"Confirms employment status, validates income claims with employers and tax records","in":["Pay stubs","Tax returns","Employer contact"],"out":["Employment confirmed","Income verified","Employment stability score"],"agent":"Income Verification Agent","tone":"info"},"D":{"text":"Pulls credit reports, analyzes debt obligations, calculates creditworthiness","in":["Credit bureau auth","Existing debts","Payment history"],"out":["Credit score","Total liabilities","Debt obligations"],"agent":"Credit Analysis Agent","tone":"info"},"E":{"text":"Calculates LTV, DTI ratios, determines affordability thresholds","in":["Loan amount","Home value","Income","Debts"],"out":["LTV ratio","DTI ratio","Affordability score","Risk tier"],"agent":"Affordability Calculator","tone":"warning"},"F":{"text":"Orders appraisal, validates property value, checks condition and comparables","in":["Property address","Purchase agreement"],"out":["Appraised value","Property condition","Market comparables"],"agent":"Property Appraisal Agent","tone":"info"},"G":{"text":"Verifies clear title, validates insurance requirements, checks for liens","in":["Property address","Title company"],"out":["Title clear","Insurance quotes","Lien check result"],"agent":"Title & Insurance Agent","tone":"info"},"H":{"text":"Applies underwriting guidelines, checks policy compliance, flags exceptions","in":["All verification data","LTV","DTI","Credit score"],"out":["Policy compliance","Exception flags","Risk rating","Recommendation"],"agent":"Policy Check Agent","tone":"warning"},"I":{"text":"Human underwriter reviews all findings and makes final decision","in":["Full application package","AI recommendation","Risk assessment"],"out":["Final decision","Conditions","Approval letter"],"agent":"Human Underwriter","tone":"success"}}}
{"id":"underwriter-bench","t":"section","title":"Underwriter Decision Workbench","c":["risk-metrics","decision-panel","conditions-check"]}
{"id":"risk-metrics","t":"card","subtitle":"Key Risk Indicators","c":[{"t":"grid","cols":4,"c":[{"t":"stat","label":"Loan-to-Value (LTV)","value":"{{ltv_pct}}","fmt":"pct","sub":"Target: ≤80%","tone":"=ltv<=0.8?'success':ltv<=0.9?'warning':'danger'"},{"t":"stat","label":"Front-End DTI","value":"{{dti_pct}}","fmt":"pct","sub":"Housing only","tone":"=dti<=0.28?'success':dti<=0.36?'warning':'danger'"},{"t":"stat","label":"Back-End DTI","value":"{{dti_full_pct}}","fmt":"pct","sub":"All debts • Max 43%","tone":"=dti_full<=0.43?'success':dti_full<=0.5?'warning':'danger'"},{"t":"stat","label":"Credit Score","value":"742","sub":"Excellent (740+)","tone":"success"}]}]}
{"id":"decision-panel","t":"card","c":[{"t":"stack","dir":"row","gap":"lg","c":[{"t":"stack","dir":"col","gap":"sm","c":[{"t":"heading","text":"AI Recommendation","level":3},{"t":"badge","text":"{{loan_decision}}","tone":"{{decision_tone}}"},{"t":"md","text":"Based on automated underwriting guidelines:\n- **LTV {{ltv_pct}}%**: {{=ltv<=0.8?'Within conforming limits':'Requires PMI or additional equity'}}\n- **DTI {{dti_full_pct}}%**: {{=dti_full<=0.43?'Within acceptable range':'Elevated risk - manual review required'}}\n- **Credit 742**: Strong credit profile, low default probability"}]}]}]}
{"id":"conditions-check","t":"card","subtitle":"Standard Conditions Checklist","c":[{"t":"checklist","pass":"All standard conditions met","items":[{"text":"Identity verified with government-issued ID","tone":"success"},{"text":"Employment confirmed with 2+ years stability","tone":"success"},{"text":"Income verified through tax returns and pay stubs","tone":"success"},{"text":"Credit report pulled, no adverse findings","tone":"success"},{"text":"Property appraisal supports loan amount","tone":"success","when":"=ltv<=0.9"},{"text":"Title search shows clear title","tone":"success"},{"text":"Hazard insurance binder received","tone":"success"}]}]}
```

---

## How to Use This Workflow

**Run the Process:** Click the **Run** button on the flow to watch the application move through each
specialist AI agent step by step. Each stage shows:

- The **agent** responsible
- **Inputs** it receives
- **Outputs** it produces
- **Status** and findings

## Key Metrics for This Application

| Metric                  | Value   | Assessment                                    |
| ----------------------- | ------- | --------------------------------------------- |
| **LTV (Loan-to-Value)** | 80.0%   | ✅ At conforming loan limit — no PMI required |
| **Front-End DTI**       | 27.9%   | ✅ Housing expense well within 28% guideline  |
| **Back-End DTI**        | 32.6%   | ✅ All debts within 43% threshold             |
| **Down Payment**        | $90,000 | 20% equity — strong position                  |

## Underwriter Decision Workbench

The bottom panel provides:

1. **Risk Metrics Dashboard** — LTV and DTI ratios with threshold indicators
2. **AI Recommendation** — Automated underwriting verdict based on policy rules
3. **Conditions Checklist** — Standard items that must be cleared before closing

This application meets all conventional loan guidelines — the human underwriter would typically
approve with standard conditions (verification of employment, clear title, insurance binder).
