import { readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { benchmarkOptions } from './options.ts';
type Row = Record<string, unknown>;
const row = (value: unknown): Row => value && typeof value === 'object' ? value as Row : {};
const rows = (value: unknown): Row[] => Array.isArray(value) ? value.map(row) : [];
const select = (value: Row, keys: string[]) => Object.fromEntries(keys.map((key) => [key, value[key] ?? null]));
export async function generateReports(output: string, scope?: { full: boolean; modules: string[] }) {
  let manifest: Row = {};
  try { manifest = row(JSON.parse(await readFile(`${output}/run.json`, 'utf8'))); } catch { /* Legacy evidence and unit fixtures have no manifest. */ }
  const available = ['backend','database','websocket','renderer'];
  const manifestModules = Array.isArray(manifest['modules']) && manifest['modules'].length && manifest['modules'].every((name: unknown) => typeof name === 'string' && available.includes(name)) ? manifest['modules'] as string[] : undefined;
  const modules = scope?.modules ?? manifestModules ?? available;
  const data: Record<string, Row> = {};
  for (const name of ['backend','database','websocket','renderer']) {
    if (!modules.includes(name)) { data[name] = { status: 'not tested in this run' }; continue; }
    try { data[name] = row(JSON.parse(await readFile(`${output}/${name}-results.json`, 'utf8'))); }
    catch { data[name] = { status: 'not tested' }; }
  }
  const backend = rows(data['backend']!['runs']); const database = rows(data['database']!['runs']);
  const websocket = data['websocket']!; const renderer = data['renderer']!; const windows = rows(renderer['results']);
  const write = async (name: string, value: unknown) => writeFile(`${output}/${name}.json`, JSON.stringify(value, null, 2));
  const provenanceIds = modules.map((name) => row(data[name]!['provenance'])['runId']);
  const consistentProvenance = typeof provenanceIds[0] === 'string' && provenanceIds.every((id) => id === provenanceIds[0]) && (!manifest['runId'] || manifest['runId'] === provenanceIds[0]);
  const full = scope?.full ?? (manifest['mode'] ? manifest['mode'] === 'full' : basename(output) !== 'quick');
  const complete = consistentProvenance && modules.every((name) => {
    if (name === 'backend') return backend.length === (full ? 42 : 14);
    if (name === 'database') return database.length === 6;
    if (name === 'websocket') return rows(websocket['load']).length === (full ? 21 : 7) && rows(websocket['clientScenarios']).length === 5;
    return windows.length === (full ? 35 : 64) && rows(renderer['dashboard']).length === 6;
  });
  await write('latency-summary', {
    status: complete ? 'measured' : 'partial-or-mixed-provenance',
    clocks: 'Node/browser monotonic clocks are independent; no direct cross-clock subtraction. Nested SQL timings cannot be summed.',
    backend: backend.map((r) => select(r, ['mode','rate','repetition','sentMessages','durationMs','timings','eventLoopDelay'])),
    websocketRtt: websocket['rtt'] ?? { status: 'not tested' },
    fixtureToNode: rows(websocket['load']).map((r) => select(r, ['targetMessagesPerSecond','repetition','localFixtureSendToQaPresentationMs','localFixtureSendToMatchingSnapshotMs'])),
    browser: windows.map((r) => select(r, ['route','viewportWidth','scenario','repetition','browserLatencyMs','firstSampleNodeActionToObservedPostRenderUpperBoundMs'])),
    unavailable: ['Clock-synchronized Node receive to browser one-way', 'Physical display/speaker latency', 'TikTok/OBS audience latency'],
  });
  await write('load-test-results', { backend: backend.map((r) => select(r, ['mode','rate','repetition','plannedMessages','sentMessages','receivedMessages','processedMessages','counts','actualReceivedPerSecond','actualProcessedPerSecond','pendingBacklog'])), websocket: websocket['load'] ?? { status: 'not tested' } });
  await write('resource-results', { scope: 'Node/harness CPU and memory, CDP per-target heap/task metrics; not total application RAM or per-game GPU', backend: backend.map((r) => select(r, ['mode','rate','repetition','cpu','memory','eventLoopDelay','eventLoopUtilization'])), renderer: windows.map((r) => select(r, ['route','viewportWidth','scenario','resources','nodeServerAndHarnessCpuMicroseconds','nodeServerAndHarnessMemory','nodeServerAndHarnessEventLoop'])), dashboard: renderer['dashboard'] ?? { status: 'not tested' }, gpuUtilization: { status: 'not tested', reason: 'No validated attribution counter collected; shared GPU process cannot be assigned to a tab' }, totalBrowserMemory: { status: 'not tested', reason: 'CDP heap is not total browser working set' }, physicalVram: { status: 'unavailable', reason: 'CIM adapter RAM is not a reliable dedicated/shared VRAM measurement' } });
  const cases = [
    ...backend.map((r) => ({ suite: 'backend', ...select(r,['mode','rate','repetition']), check: r['correctness'] })),
    ...database.map((r) => ({ suite: 'database', ...select(r,['mode','size']), check: r['correctness'] })),
    ...(modules.includes('websocket') ? [{ suite: 'websocket', check: websocket['correctness'] ?? { status: 'not tested' } }] : []),
    ...rows(websocket['clientScenarios']).map((r) => ({ suite: 'websocket-clients', check: { pass: r['healthyClientsReceivedAllPresentations'] === true && r['sent'] === r['expected'] && typeof r['sent'] === 'number' && Number(r['sent']) > 0 }, ...select(r,['name','clients','sent','expected']) })),
    ...rows(websocket['load']).map((r) => ({ suite: 'provider-load', ...select(r,['targetMessagesPerSecond','repetition']), check: { ...row(r['correctness']), pass: row(r['correctness'])['pass'] === true && (Number(r['targetMessagesPerSecond']) <= 100 || row(r['protection'])['rateLimitObserved'] === true) } })),
    ...windows.map((r) => ({ suite: 'renderer', ...select(r,['route','viewportWidth','scenario','repetition']), check: r['correctness'] ?? { status: 'not tested' } })),
  ];
  await write('correctness-results', { complete, modules, excludedModules: ['backend','database','websocket','renderer'].filter((name) => !modules.includes(name)), consistentProvenance, status: complete && cases.length && cases.every((r) => row(r.check)['pass'] === true || row(r.check)['valid'] === true) ? 'measured-pass' : 'incomplete-or-failed-checks', cases });
  const disk = database.filter((r) => r['mode'] === 'disk-WAL-FULL');
  const format = (v: unknown) => typeof v === 'number' ? v.toFixed(3) : 'not tested';
  const queryTable = disk.map((r) => `| ${r['size']} | ${format(row(row(r['queries'])['providerStats'])['mean'])} | ${format(row(row(r['queries'])['unmapped'])['mean'])} | ${format(row(row(r['queries'])['historySource'])['mean'])} |`).join('\n');
  if (disk.some((r) => rows(r['queryPlans']).some((p) => String(p['sql']).includes('provider_session_totals')))) {
    await writeFile(`${output}/bottlenecks.md`, `# Query evidence 05B\n\nSQLite file WAL/FULL, mean ms; sample count/P50/P95/P99 và EXPLAIN nằm trong database-results.json. Không suy bottleneck từ tên công nghệ.\n\n| Event rows | Provider stats | Unmapped | History source |\n| --- | --- | --- | --- |\n${queryTable}\n\nProjection đã thay GROUP/JSON trên ledger trong các query P1. Trade-off ghi/index, readpressure thực, event-loop idle/load và target còn thiếu phải đối chiếu comparison.md ở QA05B; không tái dùng kết luận P1 của baseline như kết quả mới. Deep offset vẫn tuyến tính theo số hàng bỏ qua. Các module không nằm trong scope không được coi là đã đo.\n`);
    return;
  }
  await writeFile(`${output}/bottlenecks.md`, `# Bottleneck evidence 05A\n\nCác số sau là mean ms của query thực tế, cùng schema, DB file WAL/FULL. Không cộng các span lồng nhau.\n\n| Event rows | Provider stats | Unmapped | History source |\n| --- | --- | --- | --- |\n${queryTable}\n\n| Ưu tiên | Evidence/module | Điều kiện/ảnh hưởng | Đề xuất và rủi ro | Mốc |\n| --- | --- | --- | --- | --- |\n| P1 | database-results queries/plans; TikfinityProvider.stats/unmapped + useProviderController | JSON aggregate/scan tăng theo ledger; polling1s có thể chặn eventloop khi history lớn. Đây là evidence query, chưa là end-to-end dashboard100k thử tải | Đo API với largeledger, cache/aggregate theo revision; cân nhắc index đúng plan. Rủi ro stale data/migration/write amplification; giữ atomicity |05B |\n| P2 | GameStore.history source/deepoffset + useAdminController | Source filtering/deep offset tăng chi phí; REST batch theo revision có thể lặp aggregate; không suy từ SQLite đồng bộ rằng mọi ingest chậm | Đánh giá indexed/keyset pagination và tách read cadence; giữ API/history semantics, không xóa ledger/dedup |05B |\n| P2 cần đối chiếu frame | renderer-results per scenario/dashboard | Chỉ kết luận CPU/GPU khi có evidence; headless WebGL không đại diện OBS | So sánh cùng scene headed, xem longframe/tween/particle correlation; không giảm chất lượng để làm đẹp số |05C |\n| P3 | GameStore.rules JSON order/tempBtree + statementPrepare | Hiện10rule; chi phí nhỏ phải so với ingest và queries lớn trước | Cache prepared statements/rules có invalidationtransaction; chưa tối ưu trong05A |05B |\n| P2 functional/source | Overview recent dùng m.events phụ thuộc historySource/offset | Hoạt động gần đây là3row trên trang lịch sử hiện tại, không luôn là mới nhất | Tách recent/querycache ở yêu cầu sau; không redesign trong05A |05B/05F |\n\n05D: hiển thị metric với scope/clock/sample count rõ.05E: stress/stability lâu hơn và recovery; không suy từ short run.05F: headed/OBS và release trên Windows. Không xác nhận GPU bottleneck hoặc kiến trúc mới từ suy đoán. P0 chỉ ghi nếu oracle/ledger/security thất bại thực tế; xem correctness-results và regression.\n`);
}
if (process.argv[1]?.endsWith('report.ts')) await generateReports(benchmarkOptions([...process.argv.slice(2), ...(process.argv.includes('--quick') ? [] : ['--full'])]).output);
