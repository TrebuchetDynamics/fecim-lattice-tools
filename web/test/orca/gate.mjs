// Imported only by the private hosted pre-transform. Never send adapter data.
const channel = new BroadcastChannel(__ORCA_CHANNEL__);
// A reload loses the spent IDs. Require Control to echo this document's
// challenge before reserving a trial, even on the same preview channel.
const study = crypto.randomUUID();
const seen = new Set();
let trial;

function setDeadline() {
  trial.deadline = Date.now() + 120_000;
  trial.timer = setTimeout(() => finish(true), 120_000);
}

function finish(invalid) {
  const current = trial;
  if (!current) return;
  trial = undefined;
  clearTimeout(current.timer);
  current.invalid = invalid || Date.now() >= current.deadline;
  // A page being discarded cannot promise a later rejection callback.
  if (current.invalid) channel.postMessage({ type: 'settled', id: current.id, invalid: true });
  current.resume?.();
}

channel.onmessage = ({ data: { type, id, armed, invalid, challenge, echo } }) => {
  if (type === 'arm' && !armed && !challenge && !seen.has(id)) {
    if (!echo) {
      channel.postMessage({ type, id, challenge: study });
      return;
    }
    if (echo !== study) return;
    seen.add(id);
    if (trial) {
      channel.postMessage({ type: 'settled', id, invalid: true });
      return;
    }
    trial = { id };
    setDeadline();
    channel.postMessage({ type: 'arm', id, armed: true });
  } else if (type === 'release' && trial && id === trial.id && (trial.resume || invalid)) {
    finish(invalid === true);
  }
};
window.addEventListener('pagehide', () => finish(true));

export function hold(rejection) {
  if (!trial || trial.resume) return;
  if (Date.now() >= trial.deadline) return finish(true);
  clearTimeout(trial.timer);
  setDeadline();
  // Acknowledge settlement only after the original adapter promise rejects.
  const current = trial;
  rejection.catch(() => {
    if (!current.invalid) channel.postMessage({ type: 'settled', id: current.id });
  });
  return new Promise(resolve => {
    trial.resume = resolve;
    channel.postMessage({ type: 'held', id: trial.id });
  });
}
