# Before / after 05B

Status: measured comparison. Raw evidence is immutable; improvement = (Before − After) / Before ×100%. Negative values are regressions.

| Metric | Before | After | Improvement % | Điều kiện đo |
| --- | ---: | ---: | ---: | --- |
| providerStats mean 1000 | 2.066 | 0.228 | 88.968 | ms; identical 05A seed/distribution, WAL/FULL, 30 warmed production wrapper reads; not HTTP |
| unmapped mean 1000 | 2.851 | 0.145 | 94.907 | ms; identical 05A seed/distribution, WAL/FULL, 30 warmed production wrapper reads; not HTTP |
| historySource mean 1000 | 0.999 | 0.418 | 58.137 | ms; identical 05A seed/distribution, WAL/FULL, 30 warmed production wrapper reads; not HTTP |
| engineIngest P95 1000 | 1.998 | 2.887 | -44.531 | ms; 300 actual combo messages, WAL/FULL, in-process engine. Negative improvement is a write-cost regression. |
| providerStats mean 10000 | 31.115 | 0.113 | 99.635 | ms; identical 05A seed/distribution, WAL/FULL, 30 warmed production wrapper reads; not HTTP |
| unmapped mean 10000 | 34.331 | 0.081 | 99.765 | ms; identical 05A seed/distribution, WAL/FULL, 30 warmed production wrapper reads; not HTTP |
| historySource mean 10000 | 13.263 | 0.249 | 98.125 | ms; identical 05A seed/distribution, WAL/FULL, 30 warmed production wrapper reads; not HTTP |
| engineIngest P95 10000 | 1.895 | 2.694 | -42.157 | ms; 300 actual combo messages, WAL/FULL, in-process engine. Negative improvement is a write-cost regression. |
| providerStats mean 100000 | 300.501 | 0.220 | 99.927 | ms; identical 05A seed/distribution, WAL/FULL, 30 warmed production wrapper reads; not HTTP |
| unmapped mean 100000 | 348.278 | 0.140 | 99.960 | ms; identical 05A seed/distribution, WAL/FULL, 30 warmed production wrapper reads; not HTTP |
| historySource mean 100000 | 130.394 | 0.396 | 99.697 | ms; identical 05A seed/distribution, WAL/FULL, 30 warmed production wrapper reads; not HTTP |
| engineIngest P95 100000 | 1.847 | 2.354 | -27.428 | ms; 300 actual combo messages, WAL/FULL, in-process engine. Negative improvement is a write-cost regression. |
| Admin requests overlay-only | 0.000 | 0.000 | unavailable | count/30s window, mean across 3 runs; target10MOCK/s, achieved rates differ and are recorded |
| HTTP ingest window-max P95 overlay-only | 5.415 | 18.442 | -240.555 | ms; max of 3 per-window P95 values, not pooled P95; loopback HTTP+WAL/FULL+WS+harness, same target rate |
| Admin requests overview | 506.000 | 62.000 | 87.747 | count/30s window, mean across 3 runs; target10MOCK/s, achieved rates differ and are recorded |
| HTTP ingest window-max P95 overview | 592.346 | 18.409 | 96.892 | ms; max of 3 per-window P95 values, not pooled P95; loopback HTTP+WAL/FULL+WS+harness, same target rate |
| Admin requests statistics | 507.667 | 58.333 | 88.510 | count/30s window, mean across 3 runs; target10MOCK/s, achieved rates differ and are recorded |
| HTTP ingest window-max P95 statistics | 589.693 | 7.362 | 98.752 | ms; max of 3 per-window P95 values, not pooled P95; loopback HTTP+WAL/FULL+WS+harness, same target rate |
| Admin requests history | 512.000 | 47.000 | 90.820 | count/30s window, mean across 3 runs; target10MOCK/s, achieved rates differ and are recorded |
| HTTP ingest window-max P95 history | 600.911 | 6.996 | 98.836 | ms; max of 3 per-window P95 values, not pooled P95; loopback HTTP+WAL/FULL+WS+harness, same target rate |
| Admin requests mapping | 507.333 | 34.000 | 93.298 | count/30s window, mean across 3 runs; target10MOCK/s, achieved rates differ and are recorded |
| HTTP ingest window-max P95 mapping | 589.724 | 6.869 | 98.835 | ms; max of 3 per-window P95 values, not pooled P95; loopback HTTP+WAL/FULL+WS+harness, same target rate |
| API /provider/stats warm mean | 286.444 | 3.423 | 98.805 | ms; 10 warmed HTTP reads on 100k file ledger, same seed; not isolated SQL |
| API /provider/unmapped?limit=50&offset=0 warm mean | 274.053 | 2.612 | 99.047 | ms; 10 warmed HTTP reads on 100k file ledger, same seed; not isolated SQL |
| API /events?source=tikfinity&limit=50&offset=0 warm mean | 131.013 | 3.119 | 97.619 | ms; 10 warmed HTTP reads on 100k file ledger, same seed; not isolated SQL |
| Core file maximum per-case ingest P95 | 5.697 | 13.504 | -137.053 | ms; full42same rate/storage/repetition cases, max per-case P95 not pooled; engine includes trigger/index costs |
| WebSocket backendToNodeQaProtocolPingPongMs P95 | 0.220 | 0.202 | 8.186 | ms; same full protocol ping/pong scope; not physical viewer/display latency |
| WebSocket fixtureToProviderProtocolPingPongMs P95 | 0.458 | 0.376 | 17.900 | ms; same full protocol ping/pong scope; not physical viewer/display latency |

Counts, tails, samples, query plans, cache conditions and provenance remain in each raw JSON. Do not compare SQL durations with HTTP or cross clocks. Low-sample P99 is descriptive. Overall correctness is reported separately after all selected modules complete.
