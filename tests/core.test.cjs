const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createSnapshot, evaluatePreflight, sanitizeDiagnostic } = require('../src/core/engine.cjs');
const { createDemoObservation, demoBaseline, demoProfile } = require('../src/core/demo.cjs');
const { parseTaskList } = require('../src/core/windows.cjs');
const { compareIni, demoFixDetails, resolveCheck } = require('../src/core/fixes.cjs');

test('healthy demo rig is ready', () => {
  const result = evaluatePreflight(demoProfile(), createDemoObservation('healthy'), demoBaseline());
  assert.equal(result.status, 'ready');
  assert.equal(result.counts.blocked, 0);
  assert.equal(result.counts.warning, 0);
  assert.ok(result.counts.ready >= 8);
});

test('configuration drift produces a warning without blocking the rig', () => {
  const result = evaluatePreflight(demoProfile(), createDemoObservation('config-drift'), demoBaseline());
  assert.equal(result.status, 'warning');
  const drift = result.checks.find((check) => check.id === 'file:iracing-app');
  assert.equal(drift.status, 'warning');
  assert.match(drift.detail, /Changed/);
});

test('missing required wheelbase blocks the session', () => {
  const result = evaluatePreflight(demoProfile(), createDemoObservation('missing-device'), demoBaseline());
  assert.equal(result.status, 'blocked');
  assert.equal(result.checks.find((check) => check.id === 'device:wheel').status, 'blocked');
});

test('stopped required companion app blocks the session', () => {
  const result = evaluatePreflight(demoProfile(), createDemoObservation('app-stopped'), demoBaseline());
  assert.equal(result.status, 'blocked');
  assert.equal(result.checks.find((check) => check.id === 'dependency:simhub').status, 'blocked');
});

test('snapshot hashes real file contents', (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'simrig-ready-'));
  context.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const filePath = path.join(directory, 'app.ini');
  fs.writeFileSync(filePath, 'device=wheel-1\n', 'utf8');
  const snapshot = createSnapshot([{ id: 'app', label: 'app.ini', path: filePath }], '2026-11-21T00:00:00.000Z');
  assert.equal(snapshot.files[0].exists, true);
  assert.equal(snapshot.files[0].hash.length, 64);
  assert.equal(snapshot.createdAt, '2026-11-21T00:00:00.000Z');
});

test('diagnostic sanitizer removes absolute paths, usernames, and email values', () => {
  const home = 'C:\\Users\\racer';
  const output = sanitizeDiagnostic({
    path: 'C:\\Users\\racer\\Documents\\iRacing\\app.ini',
    detail: 'Read C:\\Users\\racer\\Documents\\iRacing\\app.ini for racer',
    email: 'racer@example.com'
  }, home);
  assert.equal('path' in output, false);
  assert.doesNotMatch(output.detail, /racer/i);
  assert.equal(output.email, '<redacted>');
});

test('tasklist parser extracts lowercase executable names', () => {
  const output = '"SimHubWPF.exe","123","Console","1","42,000 K"\r\n"iRacingUI.exe","456","Console","1","99,000 K"';
  assert.deepEqual(parseTaskList(output), ['simhubwpf.exe', 'iracingui.exe']);
});

test('INI comparison identifies the exact changed setting', () => {
  const changes = compareIni('[Audio]\ndevice=default\nvolume=80\n', '[Audio]\ndevice=missing-device-4\nvolume=80\n');
  assert.deepEqual(changes, [{
    section: 'Audio',
    setting: 'device',
    before: 'default',
    after: 'missing-device-4'
  }]);
});

test('guided demo fix explains the drift and offers protected actions', () => {
  const details = demoFixDetails('file:iracing-app');
  assert.equal(details.changes[0].setting, 'device');
  assert.equal(details.canRestore, true);
  assert.equal(details.canAccept, true);
  assert.equal(details.canIgnore, true);
});

test('resolved check recalculates warning totals and overall status', () => {
  const warning = evaluatePreflight(demoProfile(), createDemoObservation('config-drift'), demoBaseline());
  const resolved = resolveCheck(warning, 'file:iracing-app', 'Restored');
  assert.equal(resolved.status, 'ready');
  assert.equal(resolved.counts.warning, 0);
  assert.equal(resolved.counts.ready, warning.counts.ready + 1);
});
