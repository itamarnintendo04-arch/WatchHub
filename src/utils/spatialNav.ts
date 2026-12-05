/**
 * Lightweight spatial navigation for TV remotes / D-pads / keyboards:
 * arrow keys move focus to the nearest focusable element in that direction,
 * Back/Escape navigates back.
 */
const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

type Dir = 'left' | 'right' | 'up' | 'down';
const KEYS: Record<string, Dir> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

function visible(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
}

function findNext(from: HTMLElement, dir: Dir): HTMLElement | null {
  const a = from.getBoundingClientRect();
  const ax = a.left + a.width / 2;
  const ay = a.top + a.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  document.querySelectorAll<HTMLElement>(FOCUSABLE).forEach((el) => {
    if (el === from || !visible(el)) return;
    const b = el.getBoundingClientRect();
    const bx = b.left + b.width / 2;
    const by = b.top + b.height / 2;
    const dx = bx - ax;
    const dy = by - ay;
    let main: number;
    let cross: number;
    switch (dir) {
      case 'left':
        if (b.right > a.left + 1) return;
        main = -dx;
        cross = Math.abs(dy);
        break;
      case 'right':
        if (b.left < a.right - 1) return;
        main = dx;
        cross = Math.abs(dy);
        break;
      case 'up':
        if (b.bottom > a.top + 1) return;
        main = -dy;
        cross = Math.abs(dx);
        break;
      case 'down':
        if (b.top < a.bottom - 1) return;
        main = dy;
        cross = Math.abs(dx);
        break;
    }
    const score = main + cross * 2;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  });
  return best;
}

export function installSpatialNav(onBack: () => void) {
  const handler = (e: KeyboardEvent) => {
    const target = document.activeElement as HTMLElement | null;
    const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
    if ((e.key === 'Escape' || e.key === 'GoBack' || e.key === 'BrowserBack') && !typing) {
      e.preventDefault();
      onBack();
      return;
    }
    if (e.key === 'Backspace' && !typing) {
      e.preventDefault();
      onBack();
      return;
    }
    const dir = KEYS[e.key];
    if (!dir) return;
    if (typing && (dir === 'left' || dir === 'right')) return;
    if (target?.closest('[data-nav-ignore]')) return;
    if (!target || target === document.body) {
      const first = document.querySelector<HTMLElement>('main ' + FOCUSABLE.split(',')[0]);
      first?.focus();
      e.preventDefault();
      return;
    }
    const next = findNext(target, dir);
    if (next) {
      e.preventDefault();
      next.focus();
      next.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    }
  };
  window.addEventListener('keydown', handler);
  return () => window.removeEventListener('keydown', handler);
}
