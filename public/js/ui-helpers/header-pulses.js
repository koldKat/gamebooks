const headerPulses = new Set(['notif-pulse', 'bonus-gc-pulse']);

document.addEventListener('animationstart', event => {
  if (!headerPulses.has(event.animationName)) return;
  const pulse = event.target.getAnimations?.().find(animation => animation.animationName === event.animationName);
  // Start late arrivals on the page timeline so they join the current beat.
  if (pulse && pulse.timeline === document.timeline && pulse.startTime !== 0) pulse.startTime = 0;
});
