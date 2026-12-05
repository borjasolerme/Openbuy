import * as stylex from '@stylexjs/stylex';

/**
 * Tiny element factory for vanilla JS + StyleX.
 *
 *   h('button', { sx: [styles.base, isActive && styles.active], on: { click } }, 'Save')
 *
 * - `sx`: StyleX styles (anything `stylex.props` accepts), applied as className/style
 * - `on`: map of event name -> listener
 * - other props become attributes (`true` -> empty attribute, false/null are skipped)
 */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  const { sx, on, ...attrs } = props;

  if (sx) {
    const { className, style } = stylex.props(sx);
    if (className) el.className = className;
    if (style) {
      for (const [key, value] of Object.entries(style)) el.style.setProperty(key, value);
    }
  }

  for (const [event, listener] of Object.entries(on ?? {})) {
    el.addEventListener(event, listener);
  }

  for (const [name, value] of Object.entries(attrs)) {
    if (value === false || value == null) continue;
    el.setAttribute(name, value === true ? '' : String(value));
  }

  for (const child of children.flat()) {
    if (child === false || child == null) continue;
    el.append(child instanceof Node ? child : String(child));
  }

  return el;
}
