# Operations — Incident Response Runbook

## Severity Levels
- **SEV-1 (Critical):** Core multiplayer or ledger failure affecting > 10% of active players. Response time: < 15 minutes.
- **SEV-2 (Major):** Campaign AI degraded or non-critical store purchase delays. Response time: < 1 hour.
- **SEV-3 (Minor):** Cosmetic display glitch or localization typo. Response time: Next business sprint.

## Escalation Protocol
1. Alert triggered via PagerDuty / Datadog alert.
2. Incident Commander triages and creates war-room channel.
3. Apply hotfix or rollback to last verified release artifact.
4. Publish player status notice on official channels.
5. Conduct blameless post-mortem within 48 hours.
