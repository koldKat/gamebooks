const pulseName = 'header-alert-pulse';

function syncPulse(pulse) {
  // Use one page-wide phase regardless of when the button becomes active.
  if (pulse && pulse.timeline === document.timeline && pulse.startTime !== 0) pulse.startTime = 0;
}

document.addEventListener('animationstart', event => {
  if (event.animationName !== pulseName) return;
  syncPulse(event.target.getAnimations?.().find(animation => animation.animationName === pulseName));
});

for (const pulse of document.getAnimations?.() ?? []) {
  if (pulse.animationName === pulseName) syncPulse(pulse);
}
