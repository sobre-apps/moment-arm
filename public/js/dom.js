/** h('p.note', { id: 'x' }, 'text', child) */
export function h(spec, props, ...kids) {
  const [tag, ...classes] = spec.split('.');
  const n = document.createElement(tag || 'div');
  if (classes.length) n.className = classes.join(' ');
  if (props instanceof Node || typeof props === 'string' || Array.isArray(props)) { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'style') n.style.cssText = v; // allowed by our content policy, unlike a style attribute
    else if (k in n && k !== 'list' && !k.startsWith('aria')) n[k] = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat(3).filter((k) => k !== null && k !== undefined && k !== false));
  return n;
}

/** Small preferences that stay in this browser only. */
export const keep = {
  get(key, fallback) { try { const v = localStorage.getItem('moment-arm:' + key); return v === null ? fallback : JSON.parse(v); } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem('moment-arm:' + key, JSON.stringify(value)); } catch { /* private window: fine */ } },
};
