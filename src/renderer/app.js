const state = {
  mode: 'demo',
  scenario: 'healthy',
  result: null,
  canLaunch: {},
  activeFix: null,
  pendingAction: null
};

let toastTimer;

const elements = {
  version: document.querySelector('#version'),
  modes: [...document.querySelectorAll('.mode')],
  scenario: document.querySelector('#scenario'),
  scenarioWrap: document.querySelector('#scenarioWrap'),
  modeKicker: document.querySelector('#modeKicker'),
  heroTitle: document.querySelector('#heroTitle'),
  heroDescription: document.querySelector('#heroDescription'),
  runButton: document.querySelector('#runButton'),
  snapshotButton: document.querySelector('#snapshotButton'),
  exportButton: document.querySelector('#exportButton'),
  statusOrbit: document.querySelector('#statusOrbit'),
  statusLabel: document.querySelector('#statusLabel'),
  statusCount: document.querySelector('#statusCount'),
  statusCaption: document.querySelector('#statusCaption'),
  readyCount: document.querySelector('#readyCount'),
  warningCount: document.querySelector('#warningCount'),
  blockedCount: document.querySelector('#blockedCount'),
  checkedTime: document.querySelector('#checkedTime'),
  emptyState: document.querySelector('#emptyState'),
  checkGroups: document.querySelector('#checkGroups'),
  fixModal: document.querySelector('#fixModal'),
  fixDetailsView: document.querySelector('#fixDetailsView'),
  confirmView: document.querySelector('#confirmView'),
  fixTitle: document.querySelector('#fixTitle'),
  fixSummary: document.querySelector('#fixSummary'),
  fixImpact: document.querySelector('#fixImpact'),
  changeList: document.querySelector('#changeList'),
  restoreNote: document.querySelector('#restoreNote'),
  closeFix: document.querySelector('#closeFix'),
  backToDetails: document.querySelector('#backToDetails'),
  confirmTitle: document.querySelector('#confirmTitle'),
  confirmDescription: document.querySelector('#confirmDescription'),
  confirmSafety: document.querySelector('#confirmSafety'),
  confirmFix: document.querySelector('#confirmFix'),
  fixActionButtons: [...document.querySelectorAll('[data-fix-action]')],
  toast: document.querySelector('#toast'),
  toastMessage: document.querySelector('#toastMessage'),
  toastAction: document.querySelector('#toastAction')
};

function showToast(message, action = null) {
  window.clearTimeout(toastTimer);
  elements.toastMessage.textContent = message;
  elements.toastAction.hidden = !action;
  elements.toastAction.onclick = action || null;
  elements.toast.classList.add('show');
  toastTimer = window.setTimeout(() => elements.toast.classList.remove('show'), action ? 9000 : 3000);
}

function setBusy(busy) {
  elements.runButton.disabled = busy;
  elements.runButton.textContent = busy ? 'Scanning…' : 'Run preflight';
}

function statusSymbol(status) {
  return status === 'ready' ? '✓' : status === 'warning' ? '!' : '×';
}

function renderResult(result) {
  state.result = result;
  elements.emptyState.hidden = true;
  elements.checkGroups.hidden = false;
  elements.readyCount.textContent = result.counts.ready;
  elements.warningCount.textContent = result.counts.warning;
  elements.blockedCount.textContent = result.counts.blocked;
  elements.checkedTime.textContent = new Date(result.checkedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  elements.statusOrbit.dataset.status = result.status;
  elements.statusLabel.textContent = result.status === 'ready' ? 'READY' : result.status === 'warning' ? 'REVIEW' : 'BLOCKED';
  elements.statusCount.textContent = result.checks.length;
  elements.statusCaption.textContent = result.status === 'ready' ? 'All systems nominal' : result.status === 'warning' ? 'Checks need review' : 'Resolve before driving';

  const groups = Object.groupBy(result.checks, (check) => check.group);
  elements.checkGroups.replaceChildren(...Object.entries(groups).map(([name, checks]) => {
    const section = document.createElement('section');
    section.className = 'group';
    const heading = document.createElement('div');
    heading.className = 'group-title';
    heading.textContent = name;
    section.append(heading);

    for (const check of checks) {
      const row = document.createElement('div');
      row.className = 'check-row';
      const fixable = check.status === 'warning' && check.id.startsWith('file:');
      if (fixable) {
        row.classList.add('actionable');
        row.tabIndex = 0;
        row.setAttribute('role', 'button');
        row.setAttribute('aria-label', `Review fix for ${check.label}`);
        row.addEventListener('click', () => openFix(check));
        row.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' || event.key === ' ') openFix(check);
        });
      }

      const icon = document.createElement('div');
      icon.className = `check-status ${check.status}`;
      icon.textContent = statusSymbol(check.status);

      const copy = document.createElement('div');
      copy.className = 'check-copy';
      const label = document.createElement('strong');
      label.textContent = check.label;
      const detail = document.createElement('span');
      detail.textContent = check.detail;
      copy.append(label, detail);
      if (check.action) {
        const action = document.createElement('span');
        action.className = 'action-copy';
        action.textContent = check.action;
        copy.append(action);
      }

      const pill = document.createElement('div');
      pill.className = `check-pill ${check.status}`;
      pill.textContent = fixable ? 'Review fix →' : check.status;
      row.append(icon, copy, pill);
      section.append(row);
    }
    return section;
  }));

  elements.exportButton.disabled = false;
  elements.snapshotButton.disabled = false;
}

function closeFix() {
  elements.fixModal.hidden = true;
  elements.fixDetailsView.hidden = false;
  elements.confirmView.hidden = true;
  state.activeFix = null;
  state.pendingAction = null;
}

function renderChanges(changes) {
  elements.changeList.replaceChildren(...changes.map((change) => {
    const card = document.createElement('article');
    card.className = 'change-card';
    const heading = document.createElement('div');
    heading.className = 'change-heading';
    const setting = document.createElement('strong');
    setting.textContent = change.setting;
    const section = document.createElement('span');
    section.textContent = change.section;
    heading.append(setting, section);

    const values = document.createElement('div');
    values.className = 'value-change';
    const before = document.createElement('div');
    before.className = 'value-box';
    const beforeLabel = document.createElement('small');
    beforeLabel.textContent = 'Known-good';
    const beforeCode = document.createElement('code');
    beforeCode.textContent = change.before;
    before.append(beforeLabel, beforeCode);
    const arrow = document.createElement('div');
    arrow.className = 'value-arrow';
    arrow.textContent = '→';
    const after = document.createElement('div');
    after.className = 'value-box';
    const afterLabel = document.createElement('small');
    afterLabel.textContent = 'Current';
    const afterCode = document.createElement('code');
    afterCode.textContent = change.after;
    after.append(afterLabel, afterCode);
    values.append(before, arrow, after);

    const explanation = document.createElement('p');
    explanation.className = 'change-explanation';
    explanation.textContent = change.explanation;
    card.append(heading, values, explanation);
    return card;
  }));
}

async function openFix(check) {
  try {
    const details = await window.simRig.getFixDetails({ mode: state.mode, scenario: state.scenario, checkId: check.id });
    state.activeFix = details;
    elements.fixTitle.textContent = details.title;
    elements.fixSummary.textContent = details.summary;
    elements.fixImpact.textContent = details.impact;
    elements.restoreNote.textContent = details.restoreNote;
    renderChanges(details.changes);
    for (const button of elements.fixActionButtons) {
      const action = button.dataset.fixAction;
      button.disabled = action === 'accept' ? !details.canAccept : action === 'ignore' ? !details.canIgnore : !details.canRestore;
    }
    elements.fixDetailsView.hidden = false;
    elements.confirmView.hidden = true;
    elements.fixModal.hidden = false;
    elements.closeFix.focus();
  } catch (error) {
    showToast(error.message || 'This warning does not have a guided fix yet.');
  }
}

function requestFixConfirmation(action) {
  if (!state.activeFix) return;
  state.pendingAction = action;
  const content = {
    ignore: {
      title: 'Ignore this warning once?',
      description: 'The warning will be treated as ready for this check only. It will return the next time you run preflight.',
      safety: 'No simulator or configuration files will be changed.',
      button: 'Confirm ignore once'
    },
    accept: {
      title: 'Accept the current setting?',
      description: 'SimRig Ready will use the current value as the new known-good reference.',
      safety: 'This updates SimRig Ready’s reference. It does not edit the simulator configuration.',
      button: 'Confirm new known-good'
    },
    restore: {
      title: 'Restore the previous setting?',
      description: 'SimRig Ready will replace the changed setting with the known-good version.',
      safety: state.mode === 'demo' ? 'Only the simulated configuration will change.' : 'A separate undo copy will be created before the file is replaced.',
      button: 'Confirm restoration'
    }
  }[action];
  elements.confirmTitle.textContent = content.title;
  elements.confirmDescription.textContent = content.description;
  elements.confirmSafety.textContent = content.safety;
  elements.confirmFix.textContent = content.button;
  elements.fixDetailsView.hidden = true;
  elements.confirmView.hidden = false;
  elements.confirmFix.focus();
}

async function applyConfirmedFix() {
  if (!state.activeFix || !state.pendingAction) return;
  elements.confirmFix.disabled = true;
  try {
    const checkId = state.activeFix.checkId;
    const response = await window.simRig.applyFix({
      mode: state.mode,
      scenario: state.scenario,
      checkId,
      action: state.pendingAction
    });
    renderResult(response.result);
    closeFix();
    const undo = response.canUndo ? async () => {
      try {
        const undone = await window.simRig.undoFix({ mode: state.mode, scenario: state.scenario, checkId });
        renderResult(undone.result);
        showToast(undone.outcome);
      } catch (error) {
        showToast(error.message || 'The fix could not be undone.');
      }
    } : null;
    showToast(response.outcome, undo);
  } catch (error) {
    showToast(error.message || 'The fix could not be applied.');
  } finally {
    elements.confirmFix.disabled = false;
  }
}

function setMode(mode) {
  closeFix();
  state.mode = mode;
  state.result = null;
  elements.modes.forEach((button) => button.classList.toggle('active', button.dataset.mode === mode));
  elements.scenarioWrap.hidden = mode !== 'demo';
  if (mode === 'demo') {
    elements.modeKicker.textContent = 'Explore a simulated iRacing + SimHub setup';
    elements.heroTitle.innerHTML = 'Know the rig is ready<br>before the grid forms.';
    elements.heroDescription.textContent = 'Check devices, companion apps, and known-good configuration files in one calm preflight.';
  } else {
    elements.modeKicker.textContent = 'Read-only scan of this Windows PC';
    elements.heroTitle.innerHTML = 'Inspect the real stack.<br>Change nothing.';
    elements.heroDescription.textContent = 'Alpha tester mode detects common iRacing and SimHub issues but never edits live simulator files.';
  }
  elements.emptyState.hidden = false;
  elements.checkGroups.hidden = true;
  elements.emptyState.querySelector('p').textContent = mode === 'demo'
    ? 'Choose a scenario and run the demo. Nothing on this computer will be changed.'
    : 'Run a read-only scan. SimRig Ready will not start apps or modify configuration files.';
  elements.exportButton.disabled = true;
  elements.snapshotButton.disabled = true;
  elements.statusOrbit.dataset.status = 'idle';
  elements.statusLabel.textContent = 'STANDBY';
  elements.statusCount.textContent = '—';
  elements.statusCaption.textContent = 'Run the checklist';
  elements.readyCount.textContent = '0';
  elements.warningCount.textContent = '0';
  elements.blockedCount.textContent = '0';
  elements.checkedTime.textContent = '—';
}

async function runPreflight() {
  try {
    setBusy(true);
    state.scenario = elements.scenario.value || state.scenario;
    const payload = await window.simRig.runPreflight({ mode: state.mode, scenario: state.scenario });
    state.canLaunch = payload.canLaunch || {};
    renderResult(payload.result);
  } catch (error) {
    showToast(error.message || 'The preflight could not be completed.');
  } finally {
    setBusy(false);
  }
}

async function saveSnapshot() {
  try {
    const result = await window.simRig.saveSnapshot({ mode: state.mode });
    showToast(`Known-good snapshot saved (${result.fileCount} files).`);
    if (state.mode === 'live') await runPreflight();
  } catch (error) {
    showToast(error.message || 'Could not save the snapshot.');
  }
}

async function exportDiagnostics() {
  try {
    const result = await window.simRig.exportDiagnostics({ mode: state.mode, result: state.result });
    if (result.ok) showToast(`Saved ${result.fileName}`);
  } catch (error) {
    showToast(error.message || 'Could not export diagnostics.');
  }
}

async function initialize() {
  const initial = await window.simRig.getState();
  elements.version.textContent = `Local-first MVP · v${initial.appVersion}`;
  for (const scenario of initial.scenarios) {
    const option = document.createElement('option');
    option.value = scenario.id;
    option.textContent = scenario.label;
    elements.scenario.append(option);
  }
  elements.exportButton.disabled = true;
  elements.snapshotButton.disabled = true;
  elements.modes.forEach((button) => button.addEventListener('click', () => setMode(button.dataset.mode)));
  elements.scenario.addEventListener('change', () => { state.scenario = elements.scenario.value; });
  elements.runButton.addEventListener('click', runPreflight);
  elements.snapshotButton.addEventListener('click', saveSnapshot);
  elements.exportButton.addEventListener('click', exportDiagnostics);
  elements.closeFix.addEventListener('click', closeFix);
  elements.backToDetails.addEventListener('click', () => {
    elements.confirmView.hidden = true;
    elements.fixDetailsView.hidden = false;
    state.pendingAction = null;
  });
  elements.fixActionButtons.forEach((button) => button.addEventListener('click', () => requestFixConfirmation(button.dataset.fixAction)));
  elements.confirmFix.addEventListener('click', applyConfirmedFix);
  elements.fixModal.addEventListener('click', (event) => { if (event.target === elements.fixModal) closeFix(); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !elements.fixModal.hidden) closeFix(); });
  await runPreflight();
}

initialize().catch((error) => showToast(error.message || 'SimRig Ready could not start.'));
