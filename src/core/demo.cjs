const fs = require('node:fs');
const path = require('node:path');
const { hashBuffer } = require('./engine.cjs');

const DEMO_CONTENT = {
  app: '[Graphics]\nwindowed=1\n[Audio]\ndevice=default\n',
  controls: 'steering=wheel-axis-x\npit-limiter=button-17\n'
};

function demoProfile() {
  return {
    id: 'demo-iracing-simhub',
    name: 'Demo: iRacing + SimHub rig',
    description: 'A safe simulated rig used to explore preflight behavior.',
    devices: [
      { id: 'wheel', label: 'Simagic Alpha wheelbase', matchTerms: ['simagic alpha'], required: true },
      { id: 'pedals', label: 'Heusinkveld Sprint pedals', matchTerms: ['heusinkveld sprint'], required: true },
      { id: 'button-box', label: 'Stream Deck button box', matchTerms: ['stream deck'], required: false }
    ],
    dependencies: [
      { id: 'iracing', label: 'iRacing', processNames: ['iracingui.exe'], installPaths: ['iracingInstall'], mustBeRunning: false, required: true },
      { id: 'simhub', label: 'SimHub', processNames: ['simhubwpf.exe'], installPaths: ['simHubInstall'], mustBeRunning: true, required: true },
      { id: 'crew-chief', label: 'Crew Chief', processNames: ['crewchiefv4.exe'], installPaths: ['crewChiefInstall'], mustBeRunning: false, required: false }
    ]
  };
}

function demoFiles(scenario = 'healthy') {
  const appContent = scenario === 'config-drift'
    ? DEMO_CONTENT.app.replace('device=default', 'device=missing-device-4')
    : DEMO_CONTENT.app;
  return [
    { id: 'iracing-app', label: 'iRacing app.ini', required: true, exists: true, size: Buffer.byteLength(appContent), modifiedAt: '2026-11-21T18:00:00.000Z', hash: hashBuffer(Buffer.from(appContent)) },
    { id: 'iracing-controls', label: 'iRacing controls.cfg', required: false, exists: scenario !== 'missing-config', size: Buffer.byteLength(DEMO_CONTENT.controls), modifiedAt: '2026-11-21T18:00:00.000Z', hash: scenario === 'missing-config' ? null : hashBuffer(Buffer.from(DEMO_CONTENT.controls)) }
  ];
}

function demoBaseline() {
  return {
    version: 1,
    createdAt: '2026-11-21T17:00:00.000Z',
    files: demoFiles('healthy')
  };
}

function createDemoObservation(scenario = 'healthy') {
  const devices = [
    { id: 'wheel', name: 'Simagic Alpha Wheelbase' },
    { id: 'pedals', name: 'Heusinkveld Sprint Pedals' },
    { id: 'button-box', name: 'Elgato Stream Deck' }
  ];
  if (scenario === 'missing-device') devices.splice(0, 1);

  const processes = ['simhubwpf.exe'];
  if (scenario === 'app-stopped') processes.length = 0;

  return {
    checkedAt: new Date().toISOString(),
    devices,
    processes,
    paths: { iracingInstall: true, simHubInstall: true, crewChiefInstall: true },
    files: demoFiles(scenario)
  };
}

function materializeDemoFiles(targetDirectory) {
  fs.mkdirSync(targetDirectory, { recursive: true });
  const files = [
    { id: 'iracing-app', label: 'iRacing app.ini', path: path.join(targetDirectory, 'app.ini'), required: true, content: DEMO_CONTENT.app },
    { id: 'iracing-controls', label: 'iRacing controls.cfg', path: path.join(targetDirectory, 'controls.cfg'), required: false, content: DEMO_CONTENT.controls }
  ];
  for (const file of files) fs.writeFileSync(file.path, file.content, 'utf8');
  return files.map(({ content, ...file }) => file);
}

module.exports = { createDemoObservation, demoBaseline, demoProfile, materializeDemoFiles, DEMO_CONTENT };
