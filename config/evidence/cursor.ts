/**
 * Runs inside the page (Playwright serialises it — keep it self-contained, no outer references).
 *
 * A headless Playwright video has no mouse pointer, so a viewer cannot see what was clicked.
 * This draws one and a ripple ring on every mousedown. It is page content, so it is in the video
 * and the screenshots. Look (arrow, colours, ripple) follows webapp-evidence's cursor.js.
 *
 * - The pointer follows the real mouse events and glides to its target (CSS transition).
 * - It lives under <html> together with its own <style>, and a MutationObserver puts it back if an
 *   app (Turbo, htmx, an SPA) swaps the document's children.
 * - The last position survives SPA swaps (window) and full reloads (sessionStorage).
 * - Runs in every frame: a frame that has not received the mouse yet keeps its pointer hidden, so
 *   the video never shows a motionless pointer next to the one that is operating.
 */
export function drawCursor(): void {
  const ID = '__ev_cursor';
  const STORE = '__evidence_cursor__';
  const w = window as unknown as { __evCursorInstalled?: boolean; __evCursorPos?: { x: number; y: number } };
  if (w.__evCursorInstalled) return;
  w.__evCursorInstalled = true;

  const css = `
    #${ID} {
      position: fixed; z-index: 2147483647; top: 0; left: 0;
      width: 30px; height: 30px; pointer-events: none; opacity: 0;
      transform: translate(-2px, -2px);
      transition: transform 280ms ease-out, opacity 120ms;
      filter: drop-shadow(0 2px 3px rgba(0, 0, 0, .28));
    }
    .__ev_ripple {
      position: fixed; z-index: 2147483646; pointer-events: none;
      width: 18px; height: 18px; margin: -9px 0 0 -9px;
      border-radius: 50%; background: rgba(198, 106, 66, .35);
      border: 2px solid rgba(198, 106, 66, .95);
      animation: __ev_ripple 800ms ease-out forwards;
    }
    @keyframes __ev_ripple {
      from { transform: scale(.6); opacity: 1; }
      to   { transform: scale(3.4); opacity: 0; }
    }`;
  const arrow =
    '<svg width="30" height="30" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">' +
    '<path d="M5 2.5 L5 19.4 L9.4 15.4 L12.4 21.6 L15.4 20.2 L12.4 14 L18.5 14 Z" ' +
    'fill="#ffffff" stroke="#c66a42" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></svg>';

  const place = (el: HTMLElement, x: number, y: number) => {
    el.style.opacity = '1';
    el.style.transform = `translate(${x - 2}px, ${y - 2}px)`;
  };

  const install = () => {
    const root = document.documentElement;
    if (!root || document.getElementById(ID)) return;
    const cursor = document.createElement('div');
    cursor.id = ID;
    cursor.innerHTML = `<style>${css}</style>${arrow}`;
    root.appendChild(cursor);

    let pos = w.__evCursorPos;
    if (!pos) {
      try {
        const saved = sessionStorage.getItem(STORE);
        if (saved) {
          const [x, y] = saved.split(',').map(Number);
          pos = { x, y };
        }
      } catch {
        /* storage blocked — the pointer stays hidden until the first mouse move */
      }
    }
    if (pos) {
      cursor.style.transition = 'none'; // restoring is not a movement
      place(cursor, pos.x, pos.y);
      void cursor.offsetWidth;
      cursor.style.transition = '';
    }
  };

  window.addEventListener(
    'mousemove',
    (e) => {
      w.__evCursorPos = { x: e.clientX, y: e.clientY };
      install();
      const cursor = document.getElementById(ID);
      if (cursor) place(cursor, e.clientX, e.clientY);
      try {
        sessionStorage.setItem(STORE, `${e.clientX},${e.clientY}`);
      } catch {
        /* ignore */
      }
    },
    true
  );

  window.addEventListener(
    'mousedown',
    (e) => {
      install();
      const ripple = document.createElement('div');
      ripple.className = '__ev_ripple';
      ripple.style.left = `${e.clientX}px`;
      ripple.style.top = `${e.clientY}px`;
      document.documentElement.appendChild(ripple);
      setTimeout(() => ripple.remove(), 850);
    },
    true
  );

  const start = () => {
    install();
    // Children of <html> only (not the whole tree): cheap even while an SPA renders continuously.
    new MutationObserver(() => install()).observe(document.documentElement, { childList: true });
    ['turbo:load', 'turbo:render', 'pageshow'].forEach((name) => document.addEventListener(name, install, true));
  };
  if (document.documentElement) start();
  else document.addEventListener('readystatechange', start, { once: true });
}
