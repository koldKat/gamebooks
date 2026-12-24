let previewEnabled = false;
let previewInView = false;

function unloadVideo(video) {
  video.pause();
  video.removeAttribute('src');
  video.load();
}

export function setTutorialPreviewVisible(visible) {
  previewEnabled = visible;
  syncTutorialPreview();
}

function syncTutorialPreview() {
  const preview = document.getElementById('login-promo-video');
  if (!preview) return;
  if (previewEnabled && !preview.hasAttribute('poster')) preview.poster = preview.dataset.poster;
  if (!previewEnabled) preview.removeAttribute('poster');
  const modalOpen = document.getElementById('video-modal')?.classList.contains('active');
  if (previewEnabled && previewInView && !document.hidden && !modalOpen) {
    if (!preview.hasAttribute('src')) {
      preview.muted = true;
      preview.src = preview.dataset.src;
      preview.play().catch(() => {});
    }
  } else if (preview.hasAttribute('src')) {
    unloadVideo(preview);
  }
}

export function initVideoModal() {
  const trigger = document.getElementById('login-video-trigger');
  const preview = document.getElementById('login-promo-video');
  const modal = document.getElementById('video-modal');
  const backdrop = document.getElementById('video-modal-backdrop');
  const closeButton = document.getElementById('video-modal-close');
  const player = document.getElementById('video-modal-player');
  let previousOverflow = '';

  const observer = new IntersectionObserver(([entry]) => {
    previewInView = entry.isIntersecting && entry.intersectionRatio >= 0.1;
    syncTutorialPreview();
  }, { threshold: 0.1 });
  observer.observe(preview);
  document.addEventListener('visibilitychange', syncTutorialPreview);

  trigger.addEventListener('click', () => {
    if (modal.classList.contains('active')) return;
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    modal.classList.add('active');
    syncTutorialPreview();
    player.muted = true;
    player.src = player.dataset.src;
    player.play().catch(() => {});
    closeButton.focus();
  });

  function closeVideoModal() {
    modal.classList.remove('active');
    unloadVideo(player);
    document.body.style.overflow = previousOverflow;
    syncTutorialPreview();
    trigger.focus();
  }

  backdrop.addEventListener('click', closeVideoModal);
  closeButton.addEventListener('click', closeVideoModal);
}
