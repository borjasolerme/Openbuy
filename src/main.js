import './global.css';
import * as stylex from '@stylexjs/stylex';
import { colors, space } from './styles/tokens.stylex.js';
import { h } from './lib/dom.js';
import { currentUser } from './auth.js';
import { LoginPage } from './pages/login.js';
import { SignupPage } from './pages/signup.js';
import { HomePage } from './pages/home.js';

const styles = stylex.create({
  shell: {
    position: 'relative',
    minHeight: '100dvh',
    fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    color: colors.text,
    backgroundColor: colors.bg,
  },
  backdrop: {
    position: 'fixed',
    inset: 0,
    zIndex: 0,
    pointerEvents: 'none',
  },
  view: {
    position: 'relative',
    zIndex: 1,
    minHeight: '100dvh',
    display: 'grid',
    placeItems: 'center',
    padding: space.md,
  },
});

// path -> page, plus who may see it
const routes = {
  '/': { page: HomePage, title: 'Home', access: 'user' },
  '/login': { page: LoginPage, title: 'Log in', access: 'guest' },
  '/signup': { page: SignupPage, title: 'Sign up', access: 'guest' },
};

const backdrop = h('div', { sx: styles.backdrop, 'aria-hidden': 'true' });
const view = h('div', { sx: styles.view });
document.querySelector('#app').replaceWith(h('div', { sx: styles.shell, id: 'app' }, backdrop, view));

// three.js is loaded lazily so the forms render without waiting on it.
import('./scene.js')
  .then(({ mountScene }) => mountScene(backdrop))
  .catch((err) => {
    // WebGL unavailable: the app still works, just without the 3D backdrop.
    console.warn('3D backdrop disabled:', err);
  });

function navigate(path) {
  if (location.hash === `#${path}`) render();
  else location.hash = path;
}

function render() {
  const path = location.hash.slice(1) || '/';
  const route = routes[path];
  const user = currentUser();

  if (!route) return navigate('/');
  if (route.access === 'user' && !user) return navigate('/login');
  if (route.access === 'guest' && user) return navigate('/');

  document.title = `${route.title} · Openbuy`;
  view.replaceChildren(route.page({ navigate, user }));
  view.querySelector('input')?.focus();
}

window.addEventListener('hashchange', render);
render();
