export function initBannerTools() {
  const stats = document.getElementById('stats-btn');
  const forum = document.getElementById('forum-btn');
  const settings = document.getElementById('display-settings-btn');
  const companions = document.getElementById('collectibles-btn');
  const notifications = document.getElementById('notif-btn');
  const mobile = window.matchMedia('(max-width: 768px)');

  const placeTools = () => {
    if (mobile.matches) {
      forum.before(stats);
      notifications.after(companions);
    } else {
      settings.before(stats);
      notifications.before(companions);
    }
  };
  mobile.addEventListener('change', placeTools);
  placeTools();
}
