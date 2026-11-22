const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const SEVERITY_ORDER = { ready: 0, warning: 1, blocked: 2 };

function hashBuffer(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function hashFile(filePath) {
  return hashBuffer(fs.readFileSync(filePath));
}

function safeStat(filePath) {
  try {
    const stat = fs.statSync(filePath);
    return { exists: true, size: stat.size, modifiedAt: stat.mtime.toISOString() };
  } catch {
    return { exists: false, size: null, modifiedAt: null };
  }
}

function createSnapshot(files, createdAt = new Date().toISOString()) {
  return {
    version: 1,
    createdAt,
    files: files.map((file) => {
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
    })
  };
}

function makeCheck({ id, group, label, detail, status, action = null, meta = {} }) {
  return { id, group, label, detail, status, action, meta };
}

function evaluatePreflight(profile, observation, baseline = null) {
  const checks = [];

  for (const device of profile.devices || []) {
    const match = (observation.devices || []).find((item) =>
      item.id === device.id || device.matchTerms.some((term) => item.name.toLowerCase().includes(term.toLowerCase()))
    );
    checks.push(makeCheck({
      id: `device:${device.id}`,
      group: 'Devices',
      label: device.label,
      detail: match ? `Detected as ${match.name}` : 'Not detected on this machine',
      status: match ? 'ready' : (device.required === false ? 'warning' : 'blocked'),
      action: match ? null : 'Reconnect the device, then run preflight again.'
    }));
  }

  for (const dependency of profile.dependencies || []) {
    const installed = dependency.installPaths.length === 0 || dependency.installPaths.some((item) => observation.paths?.[item] === true);
    const running = (observation.processes || []).some((name) => dependency.processNames.includes(name.toLowerCase()));
    let status = 'ready';
    let detail = 'Installed and running';
    let action = null;

    if (!installed) {
      status = dependency.required === false ? 'warning' : 'blocked';
      detail = 'Installation not found';
      action = `Install ${dependency.label} or update its location.`;
    } else if (dependency.mustBeRunning && !running) {
      status = dependency.required === false ? 'warning' : 'blocked';
      detail = 'Installed, but not running';
      action = `Start ${dependency.label}, then run preflight again.`;
    } else if (!dependency.mustBeRunning && !running) {
      detail = 'Installed; will start with the session';
    }

    checks.push(makeCheck({ id: `dependency:${dependency.id}`, group: 'Apps', label: dependency.label, detail, status, action }));
  }

  const baselineById = new Map((baseline?.files || []).map((file) => [file.id, file]));
  for (const file of observation.files || []) {
    const previous = baselineById.get(file.id);
    let status = 'ready';
    let detail = 'Present';
    let action = null;

    if (!file.exists) {
      status = file.required === false ? 'warning' : 'blocked';
      detail = 'Configuration file is missing';
      action = 'Launch the simulator once or restore a known-good copy.';
    } else if (!baseline) {
      status = 'warning';
      detail = 'Present, but no known-good snapshot exists';
      action = 'Review the setup, then save a known-good snapshot.';
    } else if (!previous?.exists) {
      status = 'warning';
      detail = 'New file since the known-good snapshot';
      action = 'Review this file before updating the snapshot.';
    } else if (file.hash !== previous.hash) {
      status = 'warning';
      detail = 'Changed since the known-good snapshot';
      action = 'Review the change or restore the known-good copy.';
    } else {
      detail = 'Matches the known-good snapshot';
    }

    checks.push(makeCheck({
      id: `file:${file.id}`,
      group: 'Configuration',
      label: file.label,
      detail,
      status,
      action,
      meta: { size: file.size, modifiedAt: file.modifiedAt }
    }));
  }

  const status = checks.reduce((worst, check) =>
    SEVERITY_ORDER[check.status] > SEVERITY_ORDER[worst] ? check.status : worst, 'ready');
  const counts = checks.reduce((acc, check) => {
    acc[check.status] += 1;
    return acc;
  }, { ready: 0, warning: 0, blocked: 0 });

  return {
    profileId: profile.id,
    profileName: profile.name,
    status,
    counts,
    checkedAt: observation.checkedAt || new Date().toISOString(),
    checks
  };
}

function sanitizeDiagnostic(value, homeDirectory = '') {
  const home = homeDirectory ? path.resolve(homeDirectory) : '';
  const username = home ? path.basename(home) : '';

  function walk(input, key = '') {
    if (Array.isArray(input)) return input.map((item) => walk(item, key));
    if (input && typeof input === 'object') {
      return Object.fromEntries(Object.entries(input)
        .filter(([entryKey]) => !/^(path|absolutePath|installPath)$/i.test(entryKey))
        .map(([entryKey, entryValue]) => [entryKey, walk(entryValue, entryKey)]));
    }
    if (typeof input !== 'string') return input;

    let output = input;
    if (home) output = output.replaceAll(home, '<user-home>').replaceAll(home.replaceAll('\\', '/'), '<user-home>');
    if (username) output = output.replace(new RegExp(username.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '<user>');
    if (/email/i.test(key)) return '<redacted>';
    return output;
  }

  return walk(value);
}

module.exports = {
  createSnapshot,
  evaluatePreflight,
  hashBuffer,
  hashFile,
  safeStat,
  sanitizeDiagnostic
};
