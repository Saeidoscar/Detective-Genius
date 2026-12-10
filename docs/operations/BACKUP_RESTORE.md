# Operations — Backup & Disaster Recovery Guide

## 1. Backup Strategy
- **PostgreSQL Database:** Automated continuous WAL archiving with daily full snapshots retained for 30 days.
- **RTO (Recovery Time Objective):** < 30 minutes.
- **RPO (Recovery Point Objective):** < 5 minutes of transactional ledger data.

## 2. Restore Drills
Quarterly automated restore drills into isolated staging sandboxes to verify data integrity and point-in-time recovery workflows.
