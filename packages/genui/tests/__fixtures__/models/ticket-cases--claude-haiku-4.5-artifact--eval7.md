```ligax-ui
{
  "v": 1,
  "id": "it-ticket-triage",
  "title": "IT Ticket Triage Workflows",
  "state": {
    "selectedCase": "password-reset"
  },
  "derive": {
    "caseLabel": "=state.selectedCase == 'password-reset' ? 'Password Reset' : state.selectedCase == 'vpn-outage' ? 'VPN Outage' : 'Laptop Hardware Fault'"
  },
  "c": [
    {
      "t": "section",
      "title": "Compare ticket flows",
      "c": [
        {
          "t": "segmented",
          "bind": "selectedCase",
          "options": [
            {"label": "Password Reset", "value": "password-reset"},
            {"label": "VPN Outage", "value": "vpn-outage"},
            {"label": "Laptop Hardware Fault", "value": "laptop-fault"}
          ]
        }
      ]
    },
    {
      "t": "flow",
      "title": "{{caseLabel}} — Triage Path",
      "src": "graph TD\n  A[\"Ticket Received<br/>⏱️ T+0\"] --> B[\"Classifier<br/>⚙️ Extract intent\"]\n  B --> C{\"Category<br/>identified?\"}\n  C -->|No match| D[\"Queue for<br/>human review\"]\n  C -->|Yes| E[\"Knowledge Base<br/>Search\"]\n  E --> F{\"Solution<br/>found?\"}\n  F -->|No relevant KB| G[\"Auto-Fix Bot<br/>⚙️ Attempt resolution\"]\n  F -->|Yes: KB article| H[\"Send article<br/>to user\"]\n  G --> I{\"Auto-fix<br/>succeeded?\"}\n  I -->|Yes| J[\"Ticket closed<br/>✓\"]\n  I -->|No| K[\"Route to<br/>human engineer\"]\n  H --> L{\"User resolves<br/>from KB?\"}\n  L -->|Yes| J\n  L -->|No| K\n  D --> K\n  K --> M[\"Engineer takes<br/>ownership\"]\n  M --> N[\"Ticket resolved<br/>& closed\"]\n  style A fill:#e1f5ff\n  style J fill:#c8e6c9\n  style N fill:#c8e6c9\n  style K fill:#ffe0b2\n  style M fill:#f8bbd0",
      "d": {
        "A": {
          "text": "Support system receives new ticket",
          "out": "Routed to classifier"
        },
        "B": {
          "text": "AI classifier reads ticket subject & body",
          "out": "Categorizes: Password/Account, VPN/Network, Hardware",
          "kv": {"Latency": "0.5s", "Accuracy": "94%"}
        },
        "C": {
          "text": "Does ticket category match a known pattern?",
          "in": "Classifier result"
        },
        "D": {
          "text": "Ambiguous or unknown issue — route to engineer queue",
          "tone": "warning"
        },
        "E": {
          "text": "Search support KB using extracted keywords",
          "kv": {"Index size": "3,847 articles", "Search": "≤2s"}
        },
        "F": {
          "text": "Is there a relevant KB article with a solution?",
          "in": "KB search results"
        },
        "G": {
          "text": "Attempt automated remediation (reset account, check services, run diagnostics)",
          "kv": {"Success rate": "Varies by ticket type"}
        },
        "H": {
          "text": "Send KB article link & summary to user",
          "kv": {"Channel": "Email", "Tone": "Friendly & actionable"}
        },
        "I": {
          "text": "Did the automated action resolve the issue?",
          "in": "Auto-fix bot exit code"
        },
        "J": {
          "text": "Issue resolved. User confirms or bot confirms.",
          "tone": "success"
        },
        "K": {
          "text": "Unable to auto-resolve — escalate to engineering team",
          "tone": "warning"
        },
        "L": {
          "text": "Did user apply KB solution & report success?",
          "in": "User followup or timeout (24h)"
        },
        "M": {
          "text": "Engineer reviews ticket, may request more info, performs hands-on fix",
          "kv": {"Avg time": "1–4 hours"}
        },
        "N": {
          "text": "Issue resolved by engineer. Ticket closed.",
          "tone": "success"
        }
      },
      "path": {
        "password-reset": "A → B → C → E → F → H → L → J",
        "vpn-outage": "A → B → C → E → F → G → I → K → M → N",
        "laptop-fault": "A → B → C → G → I → K → M → N"
      },
      "cases": [
        {
          "name": "Password Reset",
          "note": "High volume, low complexity",
          "path": "A → B → C → E → F → H → L → J",
          "d": {
            "B": {"kv": {"Category": "Account/Password"}},
            "E": {"kv": {"Query": "self-service password reset steps"}},
            "F": {"text": "Yes: KB article 'Reset Your Password' is #1 result"},
            "H": {"kv": {"User receives": "KB link + inline password reset instructions"}, "out": "Email sent at T+90s"},
            "L": {"text": "User follows KB steps → password reset via portal → success", "kv": {"Resolution time": "~5–10 min from ticket", "Escalation": "No"}},
            "J": {"text": "Ticket auto-closed after user confirms or 2h timeout", "kv": {"CSAT": "92%", "Cost": "$0.08 per ticket"}}
          }
        },
        {
          "name": "VPN Outage",
          "note": "Time-sensitive, affects many users",
          "path": "A → B → C → E → F → G → I → K → M → N",
          "d": {
            "B": {"kv": {"Category": "VPN/Network"}},
            "E": {"kv": {"Query": "VPN connection failing troubleshooting"}},
            "F": {"text": "Partial match: KB has general VPN troubleshooting but not outage info"},
            "G": {"text": "Auto-fix bot attempts: ping VPN gateway, check service status, restart VPN client on user device", "kv": {"Actions": "Diagnostic only, no user password required"}},
            "I": {"text": "Auto-fix checks VPN gateway—it's down. Bot cannot fix.", "tone": "warning"},
            "K": {"text": "Escalate immediately to network engineering (priority: HIGH)", "kv": {"Queue position": "1st"}},
            "M": {"text": "Engineer confirms gateway outage, initiates failover to backup gateway, communicates ETA to all affected users", "kv": {"Time to triage": "T+3m", "Time to fix": "T+12m"}},
            "N": {"text": "VPN restored. Ticket closed; incident report filed.", "kv": {"Affected users": "~150", "Downtime": "12 minutes"}}
          }
        },
        {
          "name": "Laptop Hardware Fault",
          "note": "Complex, likely needs hands-on work",
          "path": "A → B → C → G → I → K → M → N",
          "d": {
            "B": {"kv": {"Category": "Hardware/Laptop"}},
            "E": {"text": "Skipped: No KB article can diagnose a hardware fault reliably without engineer", "out": "Proceed to auto-fix only"},
            "G": {"text": "Auto-fix bot runs: check BIOS/firmware, GPU driver version, disk S.M.A.R.T. status, memory diagnostics", "kv": {"Actions": "Read-only diagnostics"}},
            "I": {"text": "Bot detects failing storage drive (SMART alerts). Cannot replace remotely.", "tone": "warning"},
            "K": {"text": "Escalate to hardware team with diagnostic data", "kv": {"Priority": "MEDIUM", "Data attached": "SMART report, BIOS info"}},
            "M": {"text": "Engineer reviews diagnostics, arranges on-site repair or device swap. Coordinates with procurement for replacement drive or loaner laptop.", "kv": {"Time to diagnosis": "T+8m", "Time to resolution": "T+2 days (parts + on-site visit)"}},
            "N": {"text": "Laptop repaired or replaced. User back to work. Ticket closed; warranty info updated.", "kv": {"CSAT": "85%", "Cost": "$180–$350 (parts + labor)"}}
          }
        }
      ]
    },
    {
      "t": "section",
      "title": "Key metrics by ticket type",
      "c": [
        {
          "t": "table",
          "title": "Triage & Resolution Comparison",
          "cols": [
            {"key": "metric", "label": "Metric"},
            {"key": "password", "label": "Password Reset"},
            {"key": "vpn", "label": "VPN Outage"},
            {"key": "laptop", "label": "Laptop Fault"}
          ],
          "rows": [
            {
              "metric": "Classifier accuracy",
              "password": "98%",
              "vpn": "96%",
              "laptop": "92%"
            },
            {
              "metric": "KB success rate",
              "password": "89%",
              "vpn": "8%",
              "laptop": "0%"
            },
            {
              "metric": "Auto-fix success rate",
              "password": "—",
              "vpn": "2%",
              "laptop": "5%"
            },
            {
              "metric": "Escalation rate",
              "password": "11%",
              "vpn": "92%",
              "laptop": "100%"
            },
            {
              "metric": "Time to resolution",
              "password": "8 min",
              "vpn": "12 min",
              "laptop": "2 days"
            },
            {
              "metric": "Avg engineer time",
              "password": "—",
              "vpn": "15 min",
              "laptop": "45 min"
            },
            {
              "metric": "Cost per ticket",
              "password": "$0.08",
              "vpn": "$3.50",
              "laptop": "$250"
            }
          ],
          "sortable": true
        }
      ]
    },
    {
      "t": "section",
      "title": "Design insights",
      "c": [
        {
          "t": "callout",
          "title": "Password reset: stop early",
          "text": "Self-service KB articles resolve ~90% of tickets without any human touch. The classifier and KB search carry all the weight. The auto-fix bot is not used here because users rarely have permission to reset their own passwords through an API.",
          "tone": "info"
        },
        {
          "t": "callout",
          "title": "VPN outage: fast escalation",
          "text": "The classifier catches the category instantly, KB search confirms there's no article that explains a live outage, and auto-fix diagnostics give the engineer valuable context (which gateway, error code). The ticket reaches an engineer within 3 minutes. Speed matters because 150+ users are blocked.",
          "tone": "info"
        },
        {
          "t": "callout",
          "title": "Laptop fault: diagnostic handoff",
          "text": "Hardware faults are hard to classify and impossible to fix remotely. The auto-fix bot's main job is to gather diagnostic data (SMART, BIOS, drivers) so the engineer doesn't have to ask \"Did you try restarting?\" The engineer uses that data to decide: repair on-site, swap the device, or escalate to vendor warranty.",
          "tone": "info"
        }
      ]
    }
  ]
}
```
