function parseIni(content) {
  const values = new Map();
  let section = 'General';
  for (const rawLine of String(content || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith(';') || line.startsWith('#')) continue;
    const sectionMatch = line.match(/^\[([^\]]+)\]$/);
    if (sectionMatch) {
      section = sectionMatch[1];
      continue;
    }
    const separator = line.indexOf('=');
    if (separator === -1) continue;
    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();
    values.set(`${section}.${key}`, { section, key, value });
  }
  return values;
}

function compareIni(beforeContent, afterContent) {
  const before = parseIni(beforeContent);
  const after = parseIni(afterContent);
  const keys = new Set([...before.keys(), ...after.keys()]);
  return [...keys]
    .filter((key) => before.get(key)?.value !== after.get(key)?.value)
    .map((key) => ({
      section: before.get(key)?.section || after.get(key)?.section || 'General',
      setting: before.get(key)?.key || after.get(key)?.key || key,
      before: before.get(key)?.value ?? '(not set)',
      after: after.get(key)?.value ?? '(removed)'
    }));
}

function resolveCheck(result, checkId, detail) {
  const checks = result.checks.map((check) => check.id === checkId
    ? { ...check, status: 'ready', detail, action: null, meta: { ...check.meta, resolved: true } }
    : check);
  const counts = checks.reduce((acc, check) => {
    acc[check.status] += 1;
    return acc;
  }, { ready: 0, warning: 0, blocked: 0 });
  const status = counts.blocked > 0 ? 'blocked' : counts.warning > 0 ? 'warning' : 'ready';
  return { ...result, status, counts, checks };
}

function demoFixDetails(checkId) {
  if (checkId !== 'file:iracing-app') return null;
  return {
    checkId,
    title: 'Review iRacing configuration change',
    summary: 'The audio device setting no longer matches the version you marked as known-good.',
    impact: 'If this device is unavailable, iRacing may start without the expected audio output.',
    changes: [{
      section: 'Audio',
      setting: 'device',
      before: 'default',
      after: 'missing-device-4',
      explanation: 'The selected device appears to reference hardware that is not currently available.'
    }],
    canAccept: true,
    canIgnore: true,
    canRestore: true,
    restoreNote: 'Demo mode will restore the simulated setting to “default.”'
  };
}

module.exports = { compareIni, demoFixDetails, parseIni, resolveCheck };
