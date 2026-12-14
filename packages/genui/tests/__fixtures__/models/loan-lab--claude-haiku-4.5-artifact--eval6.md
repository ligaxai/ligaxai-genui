```ligax-ui
{
  "v": 1,
  "id": "loan-underwriting-sim",
  "title": "Indian Retail Personal Loan Underwriting Simulator",
  "display": "panel",
  "state": {
    "monthlyIncome": 100000,
    "existingEMIs": 10000,
    "requestedPrincipal": 600000,
    "tenureMonths": 48,
    "annualRate": 14,
    "creditScore": 590,
    "collateralValue": 0
  },
  "derive": {
    "monthlyRate": "=annualRate / 1200",
    "loanEMI": "=pmt(monthlyRate, tenureMonths, requestedPrincipal)",
    "totalEMI": "=loanEMIs + existingEMIs",
    "foir": "=totalEMI / monthlyIncome",
    "foirPercent": "=foir * 100",
    "ltv": "=if(collateralValue > 0, requestedPrincipal / collateralValue, 0)",
    "ltvPercent": "=ltv * 100",
    "maxEMIAllowed": "=monthlyIncome * 0.5",
    "maxAffordablePrincipal": "=pv(monthlyRate, tenureMonths, -(maxEMIAllowed - existingEMIs))",
    "foirCheck": "=foirPercent <= 50",
    "creditCheck": "=creditScore >= 640",
    "ltvCheck": "=if(collateralValue > 0, ltvPercent <= 80, true)",
    "allChecksPassed": "=foirCheck && creditCheck && ltvCheck",
    "loanEMIs": "=abs(loanEMI)"
  },
  "c": [
    {
      "t": "section",
      "title": "Loan Underwriting Simulator",
      "subtitle": "Indian Retail Personal Loan Policy Checker"
    },
    {
      "t": "grid",
      "cols": 2,
      "c": [
        {
          "t": "card",
          "title": "Applicant Profile",
          "c": [
            {
              "t": "slider",
              "bind": "monthlyIncome",
              "label": "Monthly Eligible Income",
              "min": 20000,
              "max": 500000,
              "step": 5000,
              "fmt": "inr"
            },
            {
              "t": "slider",
              "bind": "existingEMIs",
              "label": "Existing Monthly EMIs",
              "min": 0,
              "max": 50000,
              "step": 1000,
              "fmt": "inr"
            },
            {
              "t": "slider",
              "bind": "creditScore",
              "label": "Credit Bureau Score",
              "min": 300,
              "max": 900,
              "step": 10
            }
          ]
        },
        {
          "t": "card",
          "title": "Loan Request",
          "c": [
            {
              "t": "slider",
              "bind": "requestedPrincipal",
              "label": "Requested Loan Amount",
              "min": 100000,
              "max": 2000000,
              "step": 50000,
              "fmt": "inr"
            },
            {
              "t": "slider",
              "bind": "tenureMonths",
              "label": "Tenure (Months)",
              "min": 12,
              "max": 84,
              "step": 6
            },
            {
              "t": "slider",
              "bind": "annualRate",
              "label": "Annual Interest Rate (%)",
              "min": 8,
              "max": 24,
              "step": 0.5,
              "fmt": "num"
            },
            {
              "t": "slider",
              "bind": "collateralValue",
              "label": "Collateral Value (₹)",
              "min": 0,
              "max": 2000000,
              "step": 50000,
              "fmt": "inr"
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
      "title": "Loan Calculations",
      "c": [
        {
          "t": "stats",
          "items": [
            {
              "label": "Loan EMI",
              "value": "=loanEMIs",
              "fmt": "inr"
            },
            {
              "label": "Total Monthly EMI",
              "value": "=totalEMI",
              "fmt": "inr"
            },
            {
              "label": "FOIR (Debt-to-Income)",
              "value": "=foirPercent",
              "fmt": "num",
              "sub": "{{=round(foirPercent, 1)}}% of monthly income"
            }
          ]
        },
        {
          "t": "grid",
          "cols": 2,
          "c": [
            {
              "t": "card",
              "c": [
                {
                  "t": "stat",
                  "label": "Loan-to-Value Ratio",
                  "value": "=if(collateralValue > 0, ltvPercent, 0)",
                  "fmt": "num",
                  "sub": "{{=if(collateralValue > 0, round(ltvPercent, 1) + '%', 'No collateral')}}"
                }
              ]
            },
            {
              "t": "card",
              "c": [
                {
                  "t": "stat",
                  "label": "Max Affordable Loan",
                  "value": "=maxAffordablePrincipal",
                  "fmt": "inr",
                  "sub": "At current EMIs & policy limits"
                }
              ]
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
      "title": "Policy Compliance Checks",
      "subtitle": "Bank Policy: Max FOIR 50% | Min Credit Score 640 | Max LTV 80% (secured)",
      "c": [
        {
          "t": "checklist",
          "items": [
            {
              "text": "**FOIR Breach**: Total EMI exceeds 50% of monthly income (Current: {{=round(foirPercent, 1)}}%)",
              "when": "=!foirCheck",
              "tone": "danger"
            },
            {
              "text": "**Credit Score Fail**: Score below minimum 640 (Current: {{=creditScore}})",
              "when": "=!creditCheck",
              "tone": "danger"
            },
            {
              "text": "**LTV Breach**: Collateral loan-to-value exceeds 80% (Current: {{=round(ltvPercent, 1)}}%)",
              "when": "=!ltvCheck",
              "tone": "danger"
            }
          ],
          "pass": "✓ All policy checks passed. Loan is eligible for approval."
        }
      ]
    },
    {
      "t": "divider"
    },
    {
      "t": "card",
      "title": "Decision Summary",
      "tone": "=allChecksPassed ? 'success' : 'danger'",
      "c": [
        {
          "t": "kv",
          "items": [
            {
              "label": "Underwriting Status",
              "value": "=allChecksPassed ? '✓ ELIGIBLE FOR APPROVAL' : '✗ POLICY VIOLATIONS DETECTED'"
            },
            {
              "label": "Checks Passed",
              "value": "={{=(foirCheck ? 1 : 0) + (creditCheck ? 1 : 0) + (ltvCheck ? 1 : 0)}}/3"
            },
            {
              "label": "Recommended Action",
              "value": "=allChecksPassed ? 'Proceed to final underwriting' : (foirPercent > 50 ? 'Reduce loan amount or increase income' : (creditScore < 640 ? 'Request updated credit report or higher guarantor' : 'Increase collateral value'))"
            }
          ]
        }
      ]
    }
  ]
}
```
