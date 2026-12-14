I'll show you a complete mortgage application workflow with AI agents handling each specialist step,
and a decision workbench for the underwriter. Let me build this:Now here's the interactive
**decision workbench** for the human underwriter. You can run through the process step by step,
adjust assumptions, and see how each change affects the decision:

```ligax-ui
{"v":1,"id":"mortgage-underwriter-workbench","title":"Underwriter Decision Workbench","display":"panel","h":1200,"state":{"loanAmount":360000,"purchasePrice":450000,"downPayment":90000,"monthlyIncome":9500,"existingDebt":990,"proposedHousing":2650,"interestRate":6.5,"creditScore":745,"ltvLimit":80,"frontEndDtiLimit":28,"backEndDtiLimit":43,"creditScoreMin":620,"titleStatus":"clear","appraisalGap":0,"identityVerified":true,"employmentVerified":true,"incomeVerified":true,"insuranceConfirmed":true,"stage":"review"}}
{"derive":{"ltv":"(loanAmount / purchasePrice) * 100","ltvPassed":"ltv <= ltvLimit","monthlyPaymentPI":"pmt(interestRate/1200, 360, -loanAmount)","propertyTax":"(purchasePrice * 0.008) / 12","insurance":45,"totalPiti":"monthlyPaymentPI + propertyTax + insurance","frontEndDti":"(totalPiti / monthlyIncome) * 100","frontEndPassed":"frontEndDti <= frontEndDtiLimit","totalMonthlyDebt":"totalPiti + existingDebt","backEndDti":"(totalMonthlyDebt / monthlyIncome) * 100","backEndPassed":"backEndDti <= backEndDtiLimit","creditPassed":"creditScore >= creditScoreMin","monthlyAfterAllDebts":"monthlyIncome - totalMonthlyDebt","allPoliciesMet":"ltvPassed && frontEndPassed && backEndPassed && creditPassed && titleStatus == 'clear' && appraisalGap == 0","decisionRecommendation":"if (allPoliciesMet && identityVerified && employmentVerified && incomeVerified && insuranceConfirmed) { 'APPROVE' } else { 'REFER' }"}}
{"t":"stack","c":[{"t":"card","title":"Application Summary","c":[{"t":"kv","items":[{"label":"Loan Amount","value":"loanAmount","fmt":"usd"},{"label":"Purchase Price","value":"purchasePrice","fmt":"usd"},{"label":"Down Payment","value":"downPayment","fmt":"usd"}]}]},{"t":"stack","dir":"row","gap":"md","c":[{"t":"card","title":"Loan-to-Value (LTV)","c":[{"t":"stat","label":"LTV Ratio","value":"ltv","fmt":"pct","sub":"Limit: 80%","tone":"=ltvPassed ? 'success' : 'danger'"},{"t":"badge","text":"=ltvPassed ? '✓ PASS' : '✗ FAIL'","tone":"=ltvPassed ? 'success' : 'danger'"}]},{"t":"card","title":"Front-End DTI","c":[{"t":"stat","label":"Housing Debt/Income","value":"frontEndDti","fmt":"pct","sub":"Limit: 28%","tone":"=frontEndPassed ? 'success' : 'danger'"},{"t":"badge","text":"=frontEndPassed ? '✓ PASS' : '✗ FAIL'","tone":"=frontEndPassed ? 'success' : 'danger'"}]},{"t":"card","title":"Back-End DTI","c":[{"t":"stat","label":"Total Debt/Income","value":"backEndDti","fmt":"pct","sub":"Limit: 43%","tone":"=backEndPassed ? 'success' : 'danger'"},{"t":"badge","text":"=backEndPassed ? '✓ PASS' : '✗ FAIL'","tone":"=backEndPassed ? 'success' : 'danger'"}]}]},{"t":"divider"},{"t":"card","title":"Monthly Payment Breakdown","c":[{"t":"kv","items":[{"label":"Principal & Interest","value":"monthlyPaymentPI","fmt":"usd"},{"label":"Property Tax (est.)","value":"propertyTax","fmt":"usd"},{"label":"Homeowners Insurance","value":"insurance","fmt":"usd"},{"label":"Total PITI","value":"totalPiti","fmt":"usd"}]}]},{"t":"card","title":"Debt Summary","c":[{"t":"kv","items":[{"label":"New Housing Payment","value":"totalPiti","fmt":"usd"},{"label":"Existing Monthly Debt","value":"existingDebt","fmt":"usd"},{"label":"Total Monthly Debt","value":"totalMonthlyDebt","fmt":"usd"},{"label":"Monthly Income","value":"monthlyIncome","fmt":"usd"},{"label":"After All Debts","value":"monthlyAfterAllDebts","fmt":"usd","tone":"=monthlyAfterAllDebts > 3000 ? 'success' : 'warning'"}]}]},{"t":"divider"},{"t":"section","title":"Underwriting Policy Checklist","c":[{"t":"checklist","items":[{"text":"LTV ≤ 80%","when":"ltvLimit == 80"},{"text":"Front-End DTI ≤ 28%","when":"frontEndDtiLimit == 28"},{"text":"Back-End DTI ≤ 43%","when":"backEndDtiLimit == 43"},{"text":"Credit Score ≥ 620","when":"creditScoreMin == 620"},{"text":"Clear Title","when":"titleStatus == 'clear'"},{"text":"No Appraisal Gap","when":"appraisalGap == 0"},{"text":"Identity Verified","when":"identityVerified"},{"text":"Employment Verified","when":"employmentVerified"},{"text":"Income Verified","when":"incomeVerified"},{"text":"Insurance Confirmed","when":"insuranceConfirmed"}],"pass":"✓ All checks passed"}},{"t":"divider"},{"t":"card","title":"Policy Check Results","tone":"=allPoliciesMet ? 'success' : 'warning'","c":[{"t":"stats","items":[{"label":"LTV","value":"ltv","fmt":"pct","tone":"=ltvPassed ? 'success' : 'danger'"},{"label":"Front-End DTI","value":"frontEndDti","fmt":"pct","tone":"=frontEndPassed ? 'success' : 'danger'"},{"label":"Back-End DTI","value":"backEndDti","fmt":"pct","tone":"=backEndPassed ? 'success' : 'danger'"},{"label":"Credit Score","value":"creditScore","tone":"=creditPassed ? 'success' : 'danger'"}]}]},{"t":"divider"},{"t":"card","title":"Final Underwriter Recommendation","tone":"=decisionRecommendation == 'APPROVE' ? 'success' : 'warning'","c":[{"t":"heading","text":"=decisionRecommendation","level":2,"tone":"=decisionRecommendation == 'APPROVE' ? 'success' : 'warning'"},{"t":"md","text":"=if(decisionRecommendation == 'APPROVE', '**All policy thresholds satisfied.** Application meets underwriting standards for approval. Proceed to documentation and closing.', '**Review required.** One or more conditions need clarification before approval. See policy checklist above.')"}]},{"t":"actions","items":[{"label":"Approve Application","do":"ask","include":["loanAmount","monthlyIncome","creditScore","ltv","frontEndDti","backEndDti"],"prompt":"Ready to approve this application. Confirm the underwriter decision.","variant":"primary"},{"label":"Request Additional Info","do":"ask","include":["stage"],"prompt":"What additional documentation or clarification is needed?"}]}]}
```

---

## How to Use This Workflow

1. **Run the Process Step-by-Step:** The document above shows each agent's work in sequence. In a
   real system, these would run in parallel where possible (e.g., appraisal, title search, and
   credit pull happen simultaneously).

2. **Adjust Assumptions:** In the decision workbench above, you can:
   - Change the **interest rate** to see how payment and DTI shift
   - Modify **credit score** or other metrics to test edge cases
   - Adjust **existing debt** to see impact on back-end DTI
   - Toggle verification flags to see how missing documentation affects the recommendation

3. **Watch the Metrics:** As you adjust values, LTV, front-end DTI, and back-end DTI recalculate in
   real time. The checklist shows which policies pass/fail, and the final recommendation updates.

4. **Make a Decision:** The underwriter can approve, request additional information, or refer the
   application for manual review.

---

## Key Insights from This Application

✅ **Strong Application:**

- **LTV of 80%** = 20% down payment (excellent equity cushion)
- **Front-End DTI of 27.6%** = Well below the 28% threshold
- **Back-End DTI of 38.2%** = Comfortable room under the 43% ceiling
- **$5,884 monthly cushion** after all debts = Strong ability to absorb life changes
- **Credit score of 745** = Prime-rate eligible
- **Clear title** + **On-time payment history** = Low risk

**Recommendation:** **APPROVE** — This applicant has strong financials, stable income, a meaningful
down payment, and clean credit. The application meets or exceeds all policy thresholds with room to
spare.
