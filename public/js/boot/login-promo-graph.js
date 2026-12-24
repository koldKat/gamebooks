// Animate only the branch currently being drawn or erased. Completed branches
// have no animation timelines, avoiding perpetual SVG style and paint work.
export function initLoginPromoGraph() {
  const graph = document.querySelector('.login-promo-graph');
  if (!graph) return;

  const markup = graph.innerHTML;
  let branches = [];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false;
  let running = false;
  let timer;
  let index = 0;
  let drawing = true;
  const animations = new Set();

  function animate(element, frames, options) {
    const animation = element.animate(frames, options);
    animations.add(animation);
    animation.onfinish = () => animations.delete(animation);
  }

  function setBranchVisibility(branch, show) {
    branch.line.style.opacity = show ? '1' : '0';
    branch.node.style.opacity = show ? '1' : '0';
  }

  function advance() {
    if (!running) return;
    const branch = branches[index];
    const offset = String(branch.length);
    branch.line.style.strokeDasharray = offset;
    setBranchVisibility(branch, drawing);
    if (drawing) {
      animate(branch.line, [{ strokeDashoffset: offset }, { strokeDashoffset: '0' }], {
        duration: 480, easing: 'steps(10, end)',
      });
      animate(branch.node, [{ opacity: 0, transform: 'scale(1.7)' }, { opacity: 1, transform: 'scale(1)' }], {
        duration: 180, delay: 480, fill: 'backwards', easing: 'steps(4, end)',
      });
    } else {
      animate(branch.line, [{ strokeDashoffset: '0', opacity: 1 }, { strokeDashoffset: offset, opacity: 1 }], {
        duration: 560, easing: 'steps(12, end)',
      });
      animate(branch.node, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(2)' }], {
        duration: 560, easing: 'steps(12, end)',
      });
    }

    index += drawing ? 1 : -1;
    let delay = 720;
    if (index === branches.length) {
      drawing = false;
      index = branches.length - 1;
      delay = 4500;
    } else if (index < 0) {
      drawing = true;
      index = 0;
      delay = 6000;
    }
    timer = setTimeout(advance, delay);
  }

  function synchronize() {
    const promoActive = document.body.classList.contains('promo-active');
    if (promoActive && !branches.length) {
      graph.innerHTML = markup;
      branches = [...graph.querySelectorAll('.login-promo-graph-lines line')].map(line => ({
        line,
        node: graph.querySelector(`.login-promo-graph-nodes .${line.classList[0]}`),
        length: line.getTotalLength(),
      }));
    }
    const active = promoActive && branches.length > 0 && visible && !document.hidden && !reducedMotion.matches;
    if (!promoActive) {
      running = false;
      clearTimeout(timer);
      for (const animation of animations) animation.cancel();
      animations.clear();
      branches = [];
      graph.replaceChildren();
      return;
    }
    if (active === running) return;
    running = active;
    clearTimeout(timer);
    for (const animation of animations) animation.cancel();
    animations.clear();
    for (const branch of branches) setBranchVisibility(branch, !active);
    if (active) {
      index = 0;
      drawing = true;
      advance();
    }
  }

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    synchronize();
  });
  observer.observe(graph);
  new MutationObserver(synchronize).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', synchronize);
  reducedMotion.addEventListener('change', synchronize);
  synchronize();
}
