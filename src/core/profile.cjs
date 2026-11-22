const path = require('node:path');

function createProfile(homeDirectory) {
  const documents = path.join(homeDirectory, 'Documents');
  return {
    id: 'iracing-simhub-starter',
    name: 'iRacing + SimHub starter rig',
    description: 'A conservative preflight for a common Windows sim-racing stack.',
    devices: [
      { id: 'wheel', label: 'Wheel or wheelbase', matchTerms: ['wheel', 'fanatec', 'moza', 'simagic', 'thrustmaster', 'logitech g'], required: true },
      { id: 'pedals', label: 'Pedals', matchTerms: ['pedal', 'heusinkveld'], required: true },
      { id: 'button-box', label: 'Button box', matchTerms: ['button box', 'stream deck'], required: false }
    ],
    dependencies: [
      { id: 'iracing', label: 'iRacing', processNames: ['iracingui.exe', 'irsdkserver64.exe'], installPaths: ['iracingInstall'], mustBeRunning: false, required: true },
      { id: 'simhub', label: 'SimHub', processNames: ['simhubwpf.exe', 'simhub.exe'], installPaths: ['simHubInstall'], mustBeRunning: true, required: true },
      { id: 'crew-chief', label: 'Crew Chief', processNames: ['crewchiefv4.exe'], installPaths: ['crewChiefInstall'], mustBeRunning: false, required: false }
    ],
    configFiles: [
      { id: 'iracing-app', label: 'iRacing app.ini', path: path.join(documents, 'iRacing', 'app.ini'), required: true },
      { id: 'iracing-controls', label: 'iRacing controls.cfg', path: path.join(documents, 'iRacing', 'controls.cfg'), required: false }
    ]
  };
}

module.exports = { createProfile };
