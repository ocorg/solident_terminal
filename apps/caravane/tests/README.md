# Caravane tests

End-to-end checks with Playwright against the **portable folder** `dist/Caravane-Solident` (the same build used on the day), each on its own port and its own temporary data folder (`%TEMP%\caravane-tests`). They never touch `apps/caravane/data` or any online service.

```
pnpm test:caravane                          # builds the portable folder, then runs everything (~8 min)
node apps/caravane/tests/run-all.mjs        # same, without rebuilding
SANS_CHARGE=1 node apps/caravane/tests/run-all.mjs   # skip the load test
DUREE=300 node apps/caravane/tests/charge.test.mjs   # longer load test (seconds)
```

Needs `tools/qa` installed (`npm install` there: playwright-core) and Microsoft Edge (`BROWSER_CHANNEL=chrome` to use Chrome).

| File | What it checks |
|---|---|
| `parcours.test.mjs` | registration numbers, duplicates, Zone A, routing, rooms, absents, offline save, orientation (33) |
| `liste-sortie.test.mjs` | eligibility list from several phones, CSV import, exit + basket, double hand-over (26) |
| `coordination.test.mjs` | board, bottleneck, stuck patients, basket undo, anonymous export, wipe, auto-wipe (26) |
| `kit-papier.test.mjs` | paper kit page counts, one A4 per patient sheet, access rules (11) |
| `revue.test.mjs` | audit pass: forged `Host: localhost` refused (laptop key), "Caravane Solident" naming, per-phone PIN lock, Arabic ↔ Latin names, Zone A absent, take-over (Zone A + room), room added / switched off mid-day, connected-phone count, close + reopen, no external requests (31) |
| `charge.test.mjs` | 1000 patients, 1500 list entries, 30 polling phones + 4 working phones: errors, p95 latencies, CPU |

Load test pass criteria: 0 errors, polling p95 < 300 ms, phone actions p95 < 1.5 s, server CPU < 50 % of one core. Run it on the laptop that will be used on the day.

Total: 127 functional checks + the load test. The laptop screens open `/ordinateur?cle=…` first (key read from the test's `data/ordinateur.key`), like the `.bat` does.
