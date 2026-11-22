const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow, dialog, ipcMain, net, protocol, shell } = require('electron');
const { createSnapshot, evaluatePreflight, sanitizeDiagnostic } = require('./core/engine.cjs');
const { createProfile } = require('./core/profile.cjs');
const { createDemoObservation, demoBaseline, demoProfile, materializeDemoFiles } = require('./core/demo.cjs');
const { compareIni, demoFixDetails, resolveCheck } = require('./core/fixes.cjs');
const { createLiveObservation } = require('./core/windows.cjs');

protocol.registerSchemesAsPrivileged([{
  scheme: 'simrig',
  privileges: { standard: true, secure: true, supportFetchAPI: true }
}]);

let mainWindow;
let lastLiveObservation = null;
const LIVE_REPAIRS_ENABLED = false;
const ignoredOnce = new Set();
const undoRecords = new Map();
const demoRepair = { resolution: null, previousResolution: null };

function userFile(name) {
  return path.join(app.getPath('userData'), name);
}

function readJson(filePath, fallback = null) {
  try { return JSON.parse(fs.readFileSync(filePath, 'utf8')); } catch { return fallback; }
}

function writeJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function snapshotWithBackups(files, label = 'live') {
  const snapshot = createSnapshot(files);
  const folder = userFile(path.join('config-backups', `${label}-${snapshot.createdAt.replace(/[:.]/g, '-')}`));
  fs.mkdirSync(folder, { recursive: true });
  snapshot.files = snapshot.files.map((entry) => {
    if (!entry.exists) return entry;
    const source = files.find((file) => file.id === entry.id)?.path;
    if (!source) return entry;
    const extension = path.extname(source) || '.cfg';
    const backupPath = path.join(folder, `${entry.id}${extension}`);
    fs.copyFileSync(source, backupPath);
    return { ...entry, backupPath };
  });
  return snapshot;
}

function consumeIgnore(mode, result) {
  for (const check of result.checks) {
    const key = `${mode}:${check.id}`;
    if (!ignoredOnce.has(key)) continue;
    ignoredOnce.delete(key);
    return resolveCheck(result, check.id, 'Ignored for this check only');
  }
  return result;
}

function validateSender(event) {
  const url = event.senderFrame?.url || '';
  if (!url.startsWith('simrig://app/')) throw new Error('Rejected request from an untrusted renderer.');
}

function registerHandler(channel, handler) {
  ipcMain.handle(channel, async (event, payload) => {
    validateSender(event);
    return handler(payload || {});
  });
}

async function runPreflight({ mode = 'demo', scenario = 'healthy' }) {
  if (mode === 'live') {
    const profile = createProfile(os.homedir());
    const observation = await createLiveObservation(profile, os.homedir());
    lastLiveObservation = observation;
    const baseline = readJson(userFile('known-good-live.json'));
    const result = consumeIgnore(mode, evaluatePreflight(profile, observation, baseline));
    return { mode, result, canSnapshot: true, canLaunch: observation.launchers };
  }

  const profile = demoProfile();
  let observation = createDemoObservation(scenario);
  let baseline = demoBaseline();
  if (scenario === 'config-drift' && demoRepair.resolution === 'accepted') {
    baseline = { ...baseline, createdAt: new Date().toISOString(), files: observation.files.map((file) => ({ ...file })) };
  } else if (scenario === 'config-drift' && demoRepair.resolution === 'restored') {
    observation = createDemoObservation('healthy');
  }
  let result = evaluatePreflight(profile, observation, baseline);
  result = consumeIgnore(mode, result);
  if (scenario === 'config-drift' && demoRepair.resolution === 'accepted') {
    result = resolveCheck(result, 'file:iracing-app', 'Accepted as the new known-good setting');
  } else if (scenario === 'config-drift' && demoRepair.resolution === 'restored') {
    result = resolveCheck(result, 'file:iracing-app', 'Restored to the previous known-good setting');
  }
  return { mode: 'demo', scenario, result, canSnapshot: true, canLaunch: {} };
}

async function saveSnapshot({ mode = 'live' }) {
  if (mode === 'demo') {
    const fixtureDirectory = userFile('demo-fixtures');
    const files = materializeDemoFiles(fixtureDirectory);
    const snapshot = createSnapshot(files);
    writeJson(userFile('known-good-demo.json'), snapshot);
    return { ok: true, createdAt: snapshot.createdAt, fileCount: snapshot.files.length };
  }

  const profile = createProfile(os.homedir());
  const snapshot = snapshotWithBackups(profile.configFiles, 'live');
  writeJson(userFile('known-good-live.json'), snapshot);
  return { ok: true, createdAt: snapshot.createdAt, fileCount: snapshot.files.length };
}

async function getFixDetails({ mode = 'demo', scenario = 'healthy', checkId }) {
  if (mode === 'demo') {
    const details = demoFixDetails(checkId);
    if (!details || scenario !== 'config-drift') throw new Error('This demo warning does not have a guided fix yet.');
    return details;
  }

  const profile = createProfile(os.homedir());
  const fileId = String(checkId || '').replace(/^file:/, '');
  const target = profile.configFiles.find((file) => file.id === fileId);
  const current = lastLiveObservation?.files?.find((file) => file.id === fileId);
  const baseline = readJson(userFile('known-good-live.json'));
  const knownGood = baseline?.files?.find((file) => file.id === fileId);
  if (!target || !current) throw new Error('Run a live preflight before reviewing this warning.');

  let changes = [];
  if (current.exists && knownGood?.backupPath && fs.existsSync(knownGood.backupPath) && path.extname(target.path).toLowerCase() === '.ini') {
    changes = compareIni(fs.readFileSync(knownGood.backupPath, 'utf8'), fs.readFileSync(target.path, 'utf8'));
  }
  if (changes.length === 0) {
    changes = [{
      section: 'File',
      setting: target.label,
      before: knownGood?.hash ? knownGood.hash.slice(0, 12) : 'No saved fingerprint',
      after: current.hash ? current.hash.slice(0, 12) : 'Missing',
      explanation: 'The file fingerprint changed. A semantic explanation is not available for this format yet.'
    }];
  }
  return {
    checkId,
    title: `Review ${target.label}`,
    summary: 'The current configuration differs from the version marked as known-good.',
    impact: 'Review the differences before accepting or restoring them.',
    changes,
    canAccept: LIVE_REPAIRS_ENABLED && Boolean(current.exists),
    canIgnore: true,
    canRestore: LIVE_REPAIRS_ENABLED && Boolean(knownGood?.backupPath && fs.existsSync(knownGood.backupPath)),
    restoreNote: 'Alpha tester mode: accepting and restoring live files are disabled. Try these actions safely in Demo rig.'
  };
}

async function applyFix({ mode = 'demo', scenario = 'healthy', checkId, action }) {
  if (!['accept', 'ignore', 'restore'].includes(action)) throw new Error('Unsupported fix action.');
  if (!String(checkId || '').startsWith('file:')) throw new Error('This check does not support guided repair.');

  if (mode === 'demo') {
    if (checkId !== 'file:iracing-app' || scenario !== 'config-drift') throw new Error('This demo warning does not support that fix.');
    demoRepair.previousResolution = demoRepair.resolution;
    if (action === 'ignore') ignoredOnce.add(`${mode}:${checkId}`);
    if (action === 'accept') demoRepair.resolution = 'accepted';
    if (action === 'restore') demoRepair.resolution = 'restored';
    if (action !== 'ignore') undoRecords.set(`${mode}:${checkId}`, { action, previousResolution: demoRepair.previousResolution });
    return {
      ...(await runPreflight({ mode, scenario })),
      outcome: action === 'accept' ? 'New setting accepted as known-good.' : action === 'restore' ? 'Known-good setting restored.' : 'Warning ignored for this check only.',
      canUndo: action !== 'ignore'
    };
  }

  if (!lastLiveObservation) throw new Error('Run a live preflight before applying a fix.');
  if (action === 'ignore') {
    ignoredOnce.add(`${mode}:${checkId}`);
    return { ...(await runPreflight({ mode, scenario })), outcome: 'Warning ignored for this check only.', canUndo: false };
  }
  if (!LIVE_REPAIRS_ENABLED) throw new Error('Live Accept and Restore are disabled in this alpha tester build.');

  const profile = createProfile(os.homedir());
  const fileId = checkId.replace(/^file:/, '');
  const target = profile.configFiles.find((file) => file.id === fileId);
  const current = lastLiveObservation.files.find((file) => file.id === fileId);
  if (!target || !current?.exists) throw new Error('The current configuration file is unavailable.');
  const baselinePath = userFile('known-good-live.json');
  const previousBaseline = readJson(baselinePath);

  if (action === 'accept') {
    const accepted = snapshotWithBackups([target], `accepted-${fileId}`);
    const otherFiles = (previousBaseline?.files || []).filter((file) => file.id !== fileId);
    writeJson(baselinePath, { version: 1, createdAt: accepted.createdAt, files: [...otherFiles, ...accepted.files] });
    undoRecords.set(`${mode}:${checkId}`, { action, previousBaseline });
    return { ...(await runPreflight({ mode, scenario })), outcome: 'Current setting accepted as known-good.', canUndo: true };
  }

  const knownGood = previousBaseline?.files?.find((file) => file.id === fileId);
  if (!knownGood?.backupPath || !fs.existsSync(knownGood.backupPath)) throw new Error('No restorable known-good copy exists yet.');
  const busyProcesses = new Set(lastLiveObservation.processes || []);
  if (['iracingui.exe', 'irsdkserver64.exe', 'simhubwpf.exe', 'simhub.exe'].some((name) => busyProcesses.has(name))) {
    throw new Error('Close iRacing and SimHub before restoring this file.');
  }
  const undoFolder = userFile(path.join('undo', new Date().toISOString().replace(/[:.]/g, '-')));
  fs.mkdirSync(undoFolder, { recursive: true });
  const undoPath = path.join(undoFolder, `${fileId}${path.extname(target.path) || '.cfg'}`);
  fs.copyFileSync(target.path, undoPath);
  fs.copyFileSync(knownGood.backupPath, target.path);
  undoRecords.set(`${mode}:${checkId}`, { action, undoPath, targetPath: target.path });
  return { ...(await runPreflight({ mode, scenario })), outcome: 'Known-good configuration restored.', canUndo: true };
}

async function undoFix({ mode = 'demo', scenario = 'healthy', checkId }) {
  const key = `${mode}:${checkId}`;
  const record = undoRecords.get(key);
  if (!record) throw new Error('There is no fix to undo.');

  if (mode === 'demo') {
    demoRepair.resolution = record.previousResolution;
  } else if (record.action === 'accept') {
    writeJson(userFile('known-good-live.json'), record.previousBaseline);
  } else if (record.action === 'restore') {
    if (!fs.existsSync(record.undoPath)) throw new Error('The undo copy is unavailable.');
    fs.copyFileSync(record.undoPath, record.targetPath);
  }
  undoRecords.delete(key);
  return { ...(await runPreflight({ mode, scenario })), outcome: 'The previous state has been restored.' };
}

async function exportDiagnostics({ result, mode }) {
  if (!result) throw new Error('Run a preflight before exporting diagnostics.');
  const diagnostic = sanitizeDiagnostic({
    schemaVersion: 1,
    appVersion: app.getVersion(),
    platform: { os: process.platform, release: os.release(), architecture: process.arch },
    mode,
    preflight: result
  }, os.homedir());
  const suggestedName = `simrig-ready-diagnostic-${new Date().toISOString().slice(0, 10)}.json`;
  const selection = await dialog.showSaveDialog(mainWindow, {
    title: 'Export sanitized diagnostics',
    defaultPath: path.join(app.getPath('documents'), suggestedName),
    filters: [{ name: 'JSON diagnostic', extensions: ['json'] }]
  });
  if (selection.canceled || !selection.filePath) return { ok: false, canceled: true };
  writeJson(selection.filePath, diagnostic);
  return { ok: true, fileName: path.basename(selection.filePath) };
}

async function launchDependency({ id }) {
  const keyById = { iracing: 'iracingInstall', simhub: 'simHubInstall', 'crew-chief': 'crewChiefInstall' };
  const executable = lastLiveObservation?.launchers?.[keyById[id]];
  if (!executable) return { ok: false, message: 'Run a live scan and confirm the app is installed first.' };
  const error = await shell.openPath(executable);
  return error ? { ok: false, message: error } : { ok: true };
}

function registerIpc() {
  registerHandler('state:get', async () => ({
    appVersion: app.getVersion(),
    scenarios: [
      { id: 'healthy', label: 'Healthy rig' },
      { id: 'config-drift', label: 'Configuration drift' },
      { id: 'missing-device', label: 'Missing wheelbase' },
      { id: 'app-stopped', label: 'SimHub stopped' },
      { id: 'missing-config', label: 'Optional config missing' }
    ]
  }));
  registerHandler('preflight:run', runPreflight);
  registerHandler('snapshot:save', saveSnapshot);
  registerHandler('fix:details', getFixDetails);
  registerHandler('fix:apply', applyFix);
  registerHandler('fix:undo', undoFix);
  registerHandler('diagnostics:export', exportDiagnostics);
  registerHandler('dependency:launch', launchDependency);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 800,
    minWidth: 900,
    minHeight: 650,
    backgroundColor: '#09110f',
    title: 'SimRig Ready',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  mainWindow.removeMenu();
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('simrig://app/')) event.preventDefault();
  });
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.loadURL('simrig://app/index.html');

  const captureArgument = process.argv.find((argument) => argument.startsWith('--capture='));
  if (captureArgument) {
    const capturePath = path.resolve(captureArgument.slice('--capture='.length));
    mainWindow.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        const image = await mainWindow.webContents.capturePage();
        fs.mkdirSync(path.dirname(capturePath), { recursive: true });
        fs.writeFileSync(capturePath, image.toPNG());
        app.quit();
      }, 1000);
    });
  }
}

app.whenReady().then(() => {
  protocol.handle('simrig', (request) => {
    const url = new URL(request.url);
    const relativePath = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    const rendererRoot = path.join(__dirname, 'renderer');
    const resolved = path.resolve(rendererRoot, relativePath);
    if (!resolved.startsWith(rendererRoot)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(resolved).toString());
  });
  registerIpc();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
