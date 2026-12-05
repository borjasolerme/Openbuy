# Openbuy

Vanilla JavaScript app (no framework) with login and sign-up, built with
[Vite](https://vite.dev), [StyleX](https://stylexjs.com) and [three.js](https://threejs.org).

## Getting started

```sh
npm install
npm run dev       # http://localhost:5173
npm run build     # production build in dist/
npm run preview   # serve the production build
```

## Structure

```
index.html                 HTML shell
vite.config.js             Vite + @stylexjs/unplugin
src/
  main.js                  app shell, hash router (#/, #/login, #/signup), route guards
  auth.js                  demo auth: signUp, logIn, logOut, currentUser
  scene.js                 three.js backdrop (lazy-loaded)
  global.css               minimal CSS reset
  styles/tokens.stylex.js  StyleX design tokens (colors with dark mode, spacing, radii)
  lib/dom.js               h(tag, { sx, on, ...attrs }, ...children) element helper
  lib/ui.js                StyleX-styled components: Card, Button, AuthForm, ...
  pages/                   login, signup, home
```

## Styling with StyleX in vanilla JS

Define styles with `stylex.create` at module top level, then pass them to the
`sx` prop of `h()`, which applies them via `stylex.props`:

```js
const styles = stylex.create({ box: { padding: space.md, color: colors.text } });
h('div', { sx: [styles.box, isActive && styles.active] }, 'Hello');
```

Shared tokens must live in a `*.stylex.js` file (see `src/styles/tokens.stylex.js`).

## Auth is a demo

`src/auth.js` stores accounts in `localStorage`. Passwords are salted and hashed
with PBKDF2, but everything stays in the browser, so it is **not secure**. To use
a real backend, rewrite the four functions in `src/auth.js` to call your API.
The pages only depend on that interface.

## Known workaround

`vite.config.js` sets `optimizeDeps.holdUntilCrawlEnd: false`. Without it,
`@stylexjs/unplugin` 0.19 deadlocks the Vite 8 dev server, and any module that
imports StyleX never loads.
