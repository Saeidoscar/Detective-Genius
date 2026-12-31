# REL-01: where the test can run, and what it may cost

**Decision record. Not a deployment.**

| | |
| --- | --- |
| Decision | **No public cloud host is selected.** The release work proceeds on the Docker-free lane (`scripts/rel01/`, [`NATIVE_DEPLOY.md`](NATIVE_DEPLOY.md)), which runs on a machine the project already has. |
| Cost | **$0.** Nothing was created, nothing was billed, no credit was redeemed, no DNS record was touched. |
| Owner gate | Any provider action needs an explicit, per-operation authorisation naming **provider, region, maximum cost and duration** — see §4. None has been given. |
| Re-verification | The candidate table in §2 records the assessment in the REL-01 brief. It was **not re-checked against provider pages in this session**: doing so would require creating accounts or starting billing flows, which the brief forbids without the owner's word. Treat every row as "as assessed, not re-proven today". |
| Date | 2026-12-17 |

---

## 1. What the host has to satisfy

All four, at once. Three out of four is not a candidate.

1. **Legally and practically eligible for this owner.** A free tier that requires a
   card, a verified identity in a country, or a residence the owner does not have
   is not free — it is a blocked signup with a support ticket attached. Using
   another account, a VPN or a misstated residence to get past that is out of
   bounds, and no workaround here pretends otherwise.
2. **Genuinely zero cash, not zero for now.** A 12-month trial, a credit grant that
   converts to a bill, or a free tier that silently becomes paid when the account
   ages is a future charge with a delay. For a 4–10-player invite test the right
   shape is either a permanently free tier or an owner-authorised, capped spend —
   never a trial nobody is watching.
3. **Able to run this backend.** Java 21, ~512 MB heap, 2 vCPU / 2–4 GB RAM, 25–40
   GB disk, inbound 80/443 for TLS, and a long-lived process. That rules out
   request-scoped function runtimes and anything that scales to zero on idle: the
   match hub holds sockets, and presence lives in the process (`ONL-15`).
4. **A real public address with TLS.** Not a tunnel, not a preview URL, not a CI
   artifact host. A game server at a URL that changes when a job ends is not a
   server; the brief excludes a temporary CI URL by name.

## 2. Candidates, as assessed

| Candidate | What it would give | Why it is not confirmed | Status |
| --- | --- | --- | --- |
| Oracle Cloud "Always Free" ARM/x86 | the closest thing to a permanently free VM with a public IP | signup eligibility and card verification have been the recurring blocker for this owner; an unverified account is not a host | **UNRESOLVED** |
| Azure free account | 12 months of a small VM | a 12-month trial is not "free"; it is a bill with a one-year fuse, and a card is required at signup | **BLOCKED** (not zero-cash by rule 2) |
| Google Cloud free tier | an `e2-micro`-class instance | card required, and the free tier's terms attach to an account/billing profile this owner does not have confirmed | **UNRESOLVED** |
| Render / Koyeb-class PaaS free plans | a managed process and a URL | the free plans sleep, cap hours, or want a container; a JVM service starts cold in tens of seconds, which the socket clients treat as a dead table; and the plan is not permanent | **BLOCKED** for this use |
| Supabase / managed Postgres free tier | a database | no JVM. It could hold the database for a host elsewhere, which does not answer this question on its own | **NOT APPLICABLE alone** |
| Arvan Cloud | an Iran-region provider that would suit the audience | on compliance hold following a 2023 designation; not a lawful/stable basis for a test | **BLOCKED** |
| ParsPack | a regional provider | possibly viable **only** if the owner already holds credits there; that is a fact only the owner can confirm, and it was not confirmed | **UNRESOLVED** |
| GitHub Actions | already available, already zero-cost for this repository's private/public usage | ephemeral, no inbound address, no long-lived process. Perfect for the test lane, impossible as a game server | **NOT A HOST** (used for CI only) |
| Cloudflare Tunnel / ngrok-class tunnels | a URL in front of a machine | explicitly excluded as a substitute public game server by the brief; also couples the game to a third party's policy | **EXCLUDED** |
| The owner's own machine (WSL2/LAN) | everything the software needs | not public, unless the owner decides the table is a LAN table. Zero cost, and it is the one option that needs nobody's permission | **AVAILABLE** |

Nothing in that table is a recommendation to sign up. Two of the rows are one
message from the owner away from becoming viable (credits already held; an
account that turns out to be verifiable), and neither is worth guessing at.

## 3. Plan A, and why it is enough for now

**Plan A — native, on hardware the project already has.** `scripts/rel01/`
builds a checksummed artifact, `systemd` supervises it, PostgreSQL and Caddy come
from the distribution, and the smoke test exercises the real protocol including
the WebSocket upgrade. Run on a laptop and a second machine on the same network,
it is a genuine 4–10-seat table with zero marginal cost and no eligibility
question. Run against `127.0.0.1` it validates every release step except the
public certificate.

That satisfies the part of REL-01 that was ever in the release engineer's hands:
**a Docker-free automated lane and a portable Linux package, at $0.** It does not
satisfy "reachable from the internet at a stable address", and no document here
claims it does.

**Plan B — an owner-authorised VM.** Same artifacts, same runbook, one authorised
purchase. Sizing: 2 vCPU / 4 GB / 25–40 GB, one IPv4, egress that a text protocol
will not notice.

**Plan C — stop before spending.** If neither A (as a public table) nor B is
acceptable, the honest outcome is a public-test blocker with the work delivered
around it. That is what this record is.

## 4. The authorisation this needs, and its shape

To move to Plan B, the owner states — in one message, before anything is created:

```
provider:      <name>
region:        <city/region code>
max cost:      <amount> <currency> per month, hard cap
duration:      <start date> to <end date>, teardown on <date>
resources:     <instance size>, <disk>, <IPv4>, <DNS name>
```

Then, and only then, in this order: create the smallest instance that meets §1,
create nothing that is not on that list, put the cost cap and a billing alert on
before the first boot, deploy from §5–§6 of [`NATIVE_DEPLOY.md`](NATIVE_DEPLOY.md),
run the matrix, and tear down on the stated date with the billing page copied into
the release record (§11 of the same page).

Two rules that do not bend:

- **A credit grant is not $0.** If the plan spends a credit that converts to a
  charge, the spend is the charge, and it needs the cap.
- **A trial that renews is not free.** Date the renewal and treat it as the end
  date of the test, whether or not the test is finished.

## 5. What would change this decision

| Trigger | Effect |
| --- | --- |
| Owner confirms existing credits at a regional provider (e.g. ParsPack) | candidate becomes viable; still needs the §4 authorisation and a teardown date |
| A provider confirms eligibility for this owner in writing | re-assess against §1, then §4 |
| Owner authorises a capped paid VM | Plan B; the zero-cash target is then explicitly waived for the stated window |
| Owner decides the table is LAN-only for this round | Plan A is complete as it stands; §12's T12/T14 change meaning, and T14 becomes a LAN test |
| A provider's free tier changes to allow long-lived JVM processes with inbound 443 | re-assess; the runbook needs no change |

## 6. What was not done

No account was created, no card entered, no credit redeemed, no region selected,
no instance started, no DNS record added or changed, no certificate issued, no
signing key used, no paid CI minutes spent, and no repository setting changed to
make any of that easier. The only artifacts of this decision are this page, the
runbook beside it and the tooling they describe.
