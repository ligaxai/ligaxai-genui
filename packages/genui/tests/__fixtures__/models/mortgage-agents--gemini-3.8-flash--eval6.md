### Loan Snapshot & Ratios

| Metric                        | Target Loan Value              | Conforming Benchmark               | Underwriting Impact                                        |
| ----------------------------- | ------------------------------ | ---------------------------------- | ---------------------------------------------------------- |
| **Home Purchase Price**       | **$450,000**                   | —                                  | Contract of sale verified                                  |
| **Base Loan Amount**          | **$360,000**                   | Baseline Conforming Limit ($726k+) | Conventional 30-Year Fixed                                 |
| **Down Payment**              | **$90,000 (20.00%)**           | Min. 3.0%–5.0%                     | Strong borrower equity                                     |
| **Loan-to-Value (LTV)**       | **80.00%**                     | $\le 80.00\%$                      | **No Private Mortgage Insurance (PMI)** required           |
| **Monthly Gross Income**      | **$9,500.00**                  | Documented & Verified              | Stable 2-year base salary ($114,000/yr)                    |
| **Proposed Housing PITI**     | **$2,650.00**                  | —                                  | Principal, Interest, Property Taxes & Homeowners Insurance |
| **Front-End DTI (Housing)**   | **27.89%**                     | Standard threshold: $\le 28.00\%$  | **Pass** — Well within prime conforming guidelines         |
| **Back-End DTI (Total Debt)** | **34.74%** _(with $650 debts)_ | Standard threshold: $\le 43.00\%$  | **Pass** — 8.26% buffer below automated underwriting cap   |

---

### Specialist Agent Architecture & Pipeline Workflow

1. **Intake & POS Orchestrator Agent**: Ingests Fannie Mae Form 1003, digital disclosures, and loan
   estimate acknowledgments.
2. **Identity & Document Forensics Agent**: Performs CIP/KYC, cross-checks SSA-89 and LexisNexis,
   and conducts forensic fraud scans on uploaded PDFs for manipulation.
3. **Income & VOE Specialist Agent**: Connects to payroll APIs (Day-1 Certainty) and reconciles
   W-2s, 1040s, and IRS 4506-C transcripts to determine qualifying monthly gross income ($9,500.00).
4. **Credit & Liabilities Auditor Agent**: Pulls tri-merge credit (Equifax, Experian, TransUnion),
   isolates mid-score (750), scrubs inquiries, and identifies revolving and installment obligations
   ($650/mo).
5. **Affordability & Ratios Engine Agent**: Calculates baseline LTV (80.00%), front-end DTI
   (27.89%), back-end DTI (34.74%), and verifies liquid reserves post-closing ($32,400).
6. **Collateral & Valuation Specialist Agent**: Evaluates Automated Valuation Model (AVM) confidence
   scores, appraisal report Form 1004 ($455,000 valuation), flood zone certifications, and property
   condition ratings.
7. **Title, Escrow & Insurance Agent**: Verifies preliminary title commitment (Schedule A & B-II
   liens), ensures clear title without encumbrances, and validates the HOI binder.
8. **Automated Underwriting System (AUS) Engine Agent**: Packages the Loan Application Dataset
   (MISMO 3.4) and executes Fannie Mae Desktop Underwriter (DU) / Freddie Mac Loan Product Advisor
   (LPA) rules.
9. **Synthesis & Underwriting Dossier Agent**: Generates Fannie Mae Form 1008 (Transmittal Summary),
   flags risk factors, drafts prior-to-doc conditions, and populates the **Human Underwriter
   Decision Workbench**.

---

```ligax-ui
{"v":1,"id":"mortgage-underwriting-system","title":"Autonomous Mortgage Underwriting & Human Decision Workbench","display":"panel","state":{"loanAmount":360000,"propertyValue":450000,"monthlyIncome":9500,"housingExpense":2650,"otherDebts":650,"creditScore":750,"appraisedValue":455000,"reserves":32500,"decisionNotes":"Clear to close pending final verification of employment within 10 days of funding."}}
{"derive":{"downPayment":"propertyValue - loanAmount"}}
{"derive":{"ltv":"round((loanAmount / propertyValue) * 100, 2)"}}
{"derive":{"frontDti":"round((housingExpense / monthlyIncome) * 100, 2)"}}
{"derive":{"totalDebt":"housingExpense + otherDebts"}}
{"derive":{"backDti":"round((totalDebt / monthlyIncome) * 100, 2)"}}
{"derive":{"ltvTone":"ltv <= 80 ? 'success' : (ltv <= 90 ? 'warning' : 'danger')"}}
{"derive":{"frontTone":"frontDti <= 28 ? 'success' : (frontDti <= 35 ? 'warning' : 'danger')"}}
{"derive":{"backTone":"backDti <= 36 ? 'success' : (backDti <= 43 ? 'warning' : 'danger')"}}
{"derive":{"creditTone":"creditScore >= 740 ? 'success' : (creditScore >= 680 ? 'info' : 'warning')"}}
{"derive":{"pmiStatus":"ltv <= 80 ? 'Waived (0.00% PMI)' : 'Required (PMI applies)'"}}
{"derive":{"ausStatus":"ltv <= 80 && backDti <= 43 && creditScore >= 680 ? 'Approve / Eligible' : (backDti <= 50 ? 'Refer with Caution' : 'Ineligible')"}}
{"derive":{"ausTone":"ausStatus == 'Approve / Eligible' ? 'success' : (ausStatus == 'Refer with Caution' ? 'warning' : 'danger')"}}
{"id":"root","t":"stack","c":["kpi-stats","main-tabs"],"gap":"md"}
{"id":"kpi-stats","t":"stats","items":[{"label":"Loan-to-Value (LTV)","value":"=ltv","fmt":"pct","sub":"Target: <= 80%","tone":"=ltvTone"},{"label":"Front-End DTI","value":"=frontDti","fmt":"pct","sub":"Housing PITI / Income","tone":"=frontTone"},{"label":"Back-End DTI","value":"=backDti","fmt":"pct","sub":"Total Debts / Income","tone":"=backTone"},{"label":"Mid Credit Score","value":"=creditScore","fmt":"num","sub":"Equifax / Exp / TU","tone":"=creditTone"},{"label":"AUS Finding","value":"=ausStatus","sub":"Fannie Mae DU Engine","tone":"=ausTone"}]}
{"id":"main-tabs","t":"tabs","tabs":[{"label":"1. Autonomous Agent Pipeline","c":["pipeline-card"]},{"label":"2. What-If Stress Testing Workbench","c":["workbench-grid"]},{"label":"3. Underwriter Decision & Stips","c":["decision-card"]}]}
{"id":"pipeline-card","t":"card","title":"Specialist Agent Execution Trace","subtitle":"Click any node to inspect inputs, outputs, verification logs, and confidence scores. Click 'Run' to simulate live execution.","c":["agent-flow"]}
{"id":"agent-flow","t":"flow","title":"Autonomous Mortgage Pipeline (MISMO 3.4 Standards)","run":"manual","delay":650,"src":"graph TD\n  A[\"1. Intake Agent<br/>1003 & disclosures\"]:::agent --> B[\"2. Identity Agent<br/>KYC & forensic checks\"]:::agent\n  B --> C[\"3. Income/VOE Agent<br/>Day-1 certainty\"]:::agent\n  C --> D[\"4. Credit Agent<br/>Tri-merge analysis\"]:::agent\n  D --> E[\"5. Affordability Agent<br/>LTV & DTI engine\"]:::agent\n  E --> F[\"6. Valuation Agent<br/>Collateral risk\"]:::agent\n  F --> G[\"7. Title & Ins Agent<br/>Title & HOI binder\"]:::agent\n  G --> H[\"8. AUS Policy Engine<br/>Fannie Mae DU\"]:::agent\n  H --> I[\"9. Synthesis Agent<br/>1008 Underwriting memo\"]:::agent\n  I --> J[\"Human Underwriter<br/>Decision workbench\"]:::human","d":{"A":{"text":"Ingested digital Fannie Mae 1003 URLA application via Encompass POS. Borrower signed e-disclosures.","in":"Borrower: Marcus Vance | Property: 742 Evergreen Terrace, Springfield","out":"Encompass Loan File #LN-2026-9481 created; 24 fields normalized.","log":"[09:14:02] Digital URLA parsed successfully.\n[09:14:03] Electronic Consent & E-Sign audit trail verified (IP & timestamp logged).","kv":[{"label":"Channel","value":"Retail Digital"},{"label":"Loan Purpose","value":"Purchase"},{"label":"Amortization","value":"30-Year Fixed"}]},"B":{"text":"Conducted CIP/KYC check, SSA-89 digital validation, and forensic scans on bank statement PDFs.","in":"SSN, Driver's License, 2 months Chase statement PDFs","out":"Identity Confidence: 99.8%. Zero signs of PDF metadata tampering or font mismatch.","log":"[09:14:04] SSA-89 match confirmed with Social Security Master File.\n[09:14:06] OCR Forensic Layer check: 0 document manipulation artifacts detected.","kv":[{"label":"Identity Score","value":"99.8%"},{"label":"OFAC List","value":"Clear"},{"label":"Fraud Score","value":"Low Risk (1/99)"}]},"C":{"text":"Verified W-2 history, year-to-date paystubs, and 2-year IRS 4506-C electronic tax transcripts.","in":"The Boeing Company (Senior Systems Engineer), 4 years tenure","out":"Base Salary: $114,000/yr -> $9,500.00 verified monthly qualifying gross income.","log":"[09:14:08] Plaid Payroll API handshake successful.\n[09:14:09] 24-month continuous employment validated without gaps.","kv":[{"label":"Qualifying Income","value":"$9,500.00/mo"},{"label":"Tenure","value":"4 yrs, 2 mos"},{"label":"Income Type","value":"W-2 Base Salary"}]},"D":{"text":"Pulled tri-merge credit report: Equifax 752, Experian 748, TransUnion 750.","in":"Borrower Credit File","out":"Qualifying Mid-Score: 750. Monthly liabilities scrubbed: $650 ($420 auto + $230 student).","log":"[09:14:11] Tri-merge report ingested.\n[09:14:12] 0 late payments in 36 months; credit utilization 11.2%.","kv":[{"label":"Mid-Score","value":"750"},{"label":"Active Tradelines","value":"14"},{"label":"Total Debt Obligations","value":"$650.00/mo"}]},"E":{"text":"Computed standard conforming lending ratios, down payment percentage, and cash-to-close.","in":"Price: $450,000 | Loan: $360,000 | Income: $9,500 | Housing PITI: $2,650","out":"LTV: 80.00% | Front DTI: 27.89% | Back DTI: 34.74% | PMI: Not Required ($0).","log":"[09:14:13] Front-end ratio calculation: $2,650 / $9,500 = 27.89%.\n[09:14:14] Back-end ratio calculation: ($2,650 + $650) / $9,500 = 34.74%.\n[09:14:15] Liquid post-closing reserves: $32,500 (12.2 mos PITI).","kv":[{"label":"LTV","value":"80.00%"},{"label":"Front DTI","value":"27.89%"},{"label":"Back DTI","value":"34.74%"},{"label":"Post-Close Reserves","value":"$32,500.00"}]},"F":{"text":"Evaluated Form 1004 appraisal report, market conditions addendum, and AVM parity.","in":"Appraisal Report from First National AMC | Appraiser: R. Hernandez (License #4912)","out":"Appraised Value: $455,000 (+$5,000 over purchase contract). Collateral risk rating: Low.","log":"[09:14:16] Appraisal parsed: 3 comparable sales within 0.8 miles settled in last 60 days.\n[09:14:17] Property Condition Rating: C2 (No deferred maintenance). Flood Zone X (unshaded).","kv":[{"label":"Appraised Value","value":"$455,000.00"},{"label":"Contract Price","value":"$450,000.00"},{"label":"Condition","value":"C2 Prime"}]},"G":{"text":"Examined title commitment Schedule A & B-II, recorded easements, and homeowner insurance binder.","in":"Chicago Title Company | Commitment #CT-88301 & State Farm HOI Binder","out":"Clear Title. No tax liens, mechanic liens, or delinquent encumbrances. Insurance coverage verified.","log":"[09:14:18] Municipal lien search cleared.\n[09:14:19] HOI Hazard policy verified with $460,000 dwelling replacement coverage.","kv":[{"label":"Title Status","value":"Clear"},{"label":"Hazard Insurance","value":"Active ($1,450/yr)"},{"label":"Flood Requirement","value":"None"}]},"H":{"text":"Submitted MISMO 3.4 package to Fannie Mae Desktop Underwriter (DU) decision engine.","in":"Full Loan Dataset","out":"AUS Finding: Approve/Eligible. Automated underwriting conditions attached.","log":"[09:14:20] DU Version 11.4 executed.\n[09:14:21] Credit & collateral risk algorithms passed; DU Recommendation: APPROVE/ELIGIBLE.","kv":[{"label":"Recommendation","value":"Approve / Eligible"},{"label":"Submission ID","value":"DU-9938210"},{"label":"Standard Stips","value":"3 Prior-to-Funding"}]},"I":{"text":"Synthesized complete Fannie Mae 1008 Transmittal Summary and underwriter risk briefing.","in":"All verification artifacts & AUS findings","out":"Comprehensive Underwriting Dossier published for human credit review and approval.","log":"[09:14:22] Form 1008 Transmittal Summary populated.\n[09:14:23] Underwriting Memo compiled with automated condition checklist.","kv":[{"label":"Dossier Status","value":"Ready for Review"},{"label":"Confidence Score","value":"98.4%"},{"label":"Escalation Flags","value":"None"}]},"J":{"text":"Human underwriter verifies exceptional items, validates AUS stips, and executes final approval.","in":"Underwriting Dossier #LN-2026-9481","out":"Status: Approved with standard closing conditions. Ready for Closing Disclosure (CD).","log":"[09:14:25] Underwriter sign-off pending or active.","kv":[{"label":"Action","value":"Clear to Close"},{"label":"Review Tier","value":"Standard"}]}}}
{"id":"workbench-grid","t":"grid","cols":2,"c":["controls-card","impact-card"]}
{"id":"controls-card","t":"card","title":"Interactive Loan Parameters","subtitle":"Adjust parameters to see how changing terms, income, or debt impact LTV and DTI in real time.","c":["ctrl-stack"]}
{"id":"ctrl-stack","t":"stack","gap":"sm","c":["sl-property","sl-loan","sl-income","sl-housing","sl-debt","sl-credit"]}
{"id":"sl-property","t":"slider","bind":"propertyValue","label":"Property Purchase Price ($)","min":300000,"max":800000,"step":5000,"fmt":"usd"}
{"id":"sl-loan","t":"slider","bind":"loanAmount","label":"Mortgage Loan Amount ($)","min":200000,"max":700000,"step":5000,"fmt":"usd"}
{"id":"sl-income","t":"slider","bind":"monthlyIncome","label":"Gross Monthly Qualifying Income ($)","min":5000,"max":20000,"step":250,"fmt":"usd"}
{"id":"sl-housing","t":"slider","bind":"housingExpense","label":"Proposed Monthly Housing PITI ($)","min":1500,"max":5000,"step":50,"fmt":"usd"}
{"id":"sl-debt","t":"slider","bind":"otherDebts","label":"Other Monthly Debt Obligations ($)","min":0,"max":3000,"step":50,"fmt":"usd"}
{"id":"sl-credit","t":"slider","bind":"creditScore","label":"Borrower Mid Credit Score","min":620,"max":820,"step":5,"fmt":"num"}
{"id":"impact-card","t":"card","title":"Real-Time Underwriting Assessment","subtitle":"Dynamic policy compliance against Fannie Mae / Freddie Mac guidelines.","c":["impact-stack"]}
{"id":"impact-stack","t":"stack","gap":"md","c":["metrics-kv","ltv-progress","dti-progress","policy-checklist"]}
{"id":"metrics-kv","t":"kv","title":"Derived Financial Positions","items":[{"label":"Down Payment Equity","value":"=downPayment","fmt":"usd"},{"label":"Private Mortgage Insurance (PMI)","value":"=pmiStatus"},{"label":"Total Monthly Commitments","value":"=totalDebt","fmt":"usd"},{"label":"Reserve Cushion","value":"=reserves","fmt":"usd"}]}
{"id":"ltv-progress","t":"progress","value":"=ltv","max":100,"limit":80,"label":"Loan-to-Value (Limit: 80.00%)","fmt":"pct","tone":"=ltvTone"}
{"id":"dti-progress","t":"progress","value":"=backDti","max":55,"limit":43,"label":"Back-End DTI (Standard Limit: 43.00%)","fmt":"pct","tone":"=backTone"}
{"id":"policy-checklist","t":"checklist","title":"Automated Policy Verification Rules","items":[{"text":"LTV exceeds 80% — Borrower will require monthly Private Mortgage Insurance (PMI) escrow.","when":"=ltv > 80","tone":"warning"},{"text":"Front-End DTI exceeds 28% conforming benchmark — requires compensating factors.","when":"=frontDti > 28","tone":"warning"},{"text":"Back-End DTI exceeds 43% standard qualified mortgage limit.","when":"=backDti > 43","tone":"danger"},{"text":"Credit score is below prime threshold (< 680) — interest rate adjustment or secondary pricing hit.","when":"=creditScore < 680","tone":"warning"}],"pass":"All major conforming underwriting benchmarks satisfied (LTV <= 80%, DTI <= 43%, Credit >= 680)."}
{"id":"decision-card","t":"card","title":"Human Underwriter Decision Workbench","subtitle":"Senior Underwriter Credit Memo, Verification Sign-Off & Closing Conditions (Stips)","c":["memo-stack"]}
{"id":"memo-stack","t":"stack","gap":"md","c":["memo-callout","memo-table","conditions-card","underwriter-actions"]}
{"id":"memo-callout","t":"callout","title":"AI Senior Underwriter Synthesis","tone":"success","text":"The subject loan application demonstrates pristine credit character (Mid-Score: 750), solid equity position (20.0% down, 80.0% LTV), and conservative debt coverage (Back-End DTI: 34.74%). The collateral appraised at $455,000, providing an immediate $5,000 equity cushion over the purchase price. Automated Underwriting recommendation is **Approve / Eligible** with standard closing conditions."}
{"id":"memo-table","t":"table","title":"Credit File Audit Matrix","cols":[{"key":"domain","label":"Underwriting Domain"},{"key":"finding","label":"Agent Verification Finding"},{"key":"status","label":"Status"},{"key":"rule","label":"Rule / Standard"}],"rows":[{"domain":"Identity & Integrity","finding":"CIP & SSN verified via SSA-89; zero PDF tampering detected","status":"PASS","rule":"USA PATRIOT Act & Red Flags"},{"domain":"Income Capacity","finding":"$9,500/mo verified base salary with Boeing; 4-year stable tenure","status":"PASS","rule":"Fannie Mae Day-1 Certainty"},{"domain":"Liabilities","finding":"$650/mo total obligations ($420 auto + $230 student loans)","status":"PASS","rule":"Tri-merge Equifax/Exp/TU"},{"domain":"Ratios & Affordability","finding":"LTV: 80.00% | Front DTI: 27.89% | Back DTI: 34.74%","status":"PASS","rule":"CFPB Qualified Mortgage"},{"domain":"Collateral Valuation","finding":"$455,000 Form 1004 appraisal; C2 prime condition rating","status":"PASS","rule":"FIRREA / Interagency Guidelines"},{"domain":"Title & Encumbrance","finding":"Clean preliminary title; no tax liens; HOI binder active","status":"PASS","rule":"ALTA Title Standard"}]}
{"id":"conditions-card","t":"card","title":"Prior-to-Closing Stipulations (Stips)","subtitle":"Conditions that must be cleared prior to issuing final Closing Disclosure (CD):","c":["stips-table"]}
{"id":"stips-table","t":"table","cols":[{"key":"id","label":"Condition ID"},{"key":"type","label":"Stipulation Type"},{"key":"desc","label":"Required Verification Action"},{"key":"party","label":"Assigned To"}],"rows":[{"id":"PTD-01","type":"Prior to Docs","desc":"Final Verbal Verification of Employment (VVOE) within 10 business days of note date.","party":"Loan Processor"},{"id":"PTD-02","type":"Prior to Docs","desc":"Provide paid receipt for first year homeowners insurance hazard policy binder ($1,450.00).","party":"Escrow / Title"},{"id":"PTF-01","type":"Prior to Funding","desc":"Final credit refresh soft pull (LQE) within 48 hours of closing to ensure no new debt.","party":"Automated Agent"}]}
{"id":"underwriter-actions","t":"actions","items":[{"label":"Approve & Issue Commitment Letter","do":"ask","prompt":"The underwriter has approved loan #LN-2026-9481 with standard conditions. Generate the official Loan Commitment Letter and Closing Disclosure checklist.","variant":"primary"},{"label":"Request Additional Stips / Documents","do":"ask","prompt":"The underwriter requires additional documentation for loan #LN-2026-9481. Outline what items are needed.","variant":"secondary"},{"label":"Suspend Application","do":"ask","prompt":"The loan has been suspended. Detail the non-conforming items and compensating factors needed.","variant":"destructive"}]}
```

---

### Key Takeaways for the Human Underwriter

- **No Private Mortgage Insurance (PMI)**: With the loan set at exactly 80.00% LTV ($360,000 on
  $450,000), the borrower avoids PMI entirely, saving approximately $120–$180 per month compared to
  higher LTV loans.
- **Housing Ratio (Front DTI)**: At **27.89%**, the proposed PITI payment sits just below the
  conservative 28.00% conforming benchmark.
- **Total Debt Ratio (Back DTI)**: At **34.74%**, the total debt package leaves an **8.26% safety
  margin** under the 43.00% Qualified Mortgage (QM) ceiling, confirming strong residual income.
- **Collateral Cushion**: The appraisal arrived at **$455,000**, meaning the true loan-to-value
  based on appraised market value is **79.12%**, further mitigating lender loss-severity risk.
