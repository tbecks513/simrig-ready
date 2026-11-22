const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { hashFile, safeStat } = require('./engine.cjs');

const execFileAsync = promisify(execFile);

function candidatePaths(homeDirectory = os.homedir()) {
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
  const programFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  return {
    iracingInstall: [
      path.join(programFilesX86, 'iRacing', 'ui', 'iRacingUI.exe'),
      path.join(programFiles, 'iRacing', 'ui', 'iRacingUI.exe')
    ],
    simHubInstall: [
      path.join(programFilesX86, 'SimHub', 'SimHubWPF.exe'),
      path.join(programFiles, 'SimHub', 'SimHubWPF.exe')
    ],
    crewChiefInstall: [
      path.join(programFilesX86, 'Britton IT Ltd', 'CrewChiefV4', 'CrewChiefV4.exe'),
      path.join(homeDirectory, 'AppData', 'Local', 'CrewChiefV4', 'CrewChiefV4.exe')
    ]
  };
}

function discoverInstallations(homeDirectory = os.homedir()) {
  const candidates = candidatePaths(homeDirectory);
  const found = {};
  const launchers = {};
  for (const [key, paths] of Object.entries(candidates)) {
    const executable = paths.find((candidate) => fs.existsSync(candidate));
    found[key] = Boolean(executable);
    launchers[key] = executable || null;
  }
  return { found, launchers };
}

function parseTaskList(output) {
  return output.split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const match = line.match(/^"([^"]+)"/);
      return match ? match[1].toLowerCase() : null;
    })
    .filter(Boolean);
}

async function listProcesses() {
  try {
    const { stdout } = await execFileAsync('tasklist.exe', ['/fo', 'csv', '/nh'], { windowsHide: true, timeout: 10000 });
    return parseTaskList(stdout);
  } catch {
    return [];
  }
}

async function listDevices() {
  const command = [
    "$items = Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue |",
    "Where-Object { $_.FriendlyName -and ($_.Class -in @('HIDClass','Media','USB','AudioEndpoint')) } |",
    "Select-Object @{N='name';E={$_.FriendlyName}}, @{N='id';E={$_.InstanceId}};",
    "$items | ConvertTo-Json -Compress"
  ].join(' ');
  try {
    const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], { windowsHide: true, timeout: 15000, maxBuffer: 2 * 1024 * 1024 });
    if (!stdout.trim()) return [];
    const parsed = JSON.parse(stdout);
    return (Array.isArray(parsed) ? parsed : [parsed]).map((item) => ({ id: item.id, name: item.name }));
  } catch {
    return [];
  }
}

function inspectFiles(configFiles) {
  return configFiles.map((file) => {
    const stat = safeStat(file.path);
    return {
      id: file.id,
      label: file.label,
      path: file.path,
      required: file.required !== false,
      exists: stat.exists,
      size: stat.size,
      modifiedAt: stat.modifiedAt,
      hash: stat.exists ? hashFile(file.path) : null
    };
  });
}

async function createLiveObservation(profile, homeDirectory = os.homedir()) {
  const [{ found, launchers }, processes, devices] = await Promise.all([
    Promise.resolve(discoverInstallations(homeDirectory)),
    listProcesses(),
    listDevices()
  ]);
  return {
    checkedAt: new Date().toISOString(),
    devices,
    processes,
    paths: found,
    launchers,
    files: inspectFiles(profile.configFiles)
  };
}

module.exports = {
  candidatePaths,
  createLiveObservation,
  discoverInstallations,
  inspectFiles,
  listDevices,
  listProcesses,
  parseTaskList
};
