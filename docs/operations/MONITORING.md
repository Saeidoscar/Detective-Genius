# Operations — Observability & Monitoring Standards

## 1. Golden Signals
- **Latency:** Match WebSocket round-trip ping (< 80ms p95).
- **Traffic:** Active concurrent WebSocket connections and match count.
- **Errors:** 5xx HTTP rates and unhandled WebSocket exception rates (< 0.01%).
- **Saturation:** Server CPU, memory, and database connection pool utilization.

## 2. Privacy-Safe Telemetry
No player private messages, secret evidence packages, or passwords may be emitted to logs or third-party monitoring services. Correlation IDs must be pseudonymous UUIDs.
