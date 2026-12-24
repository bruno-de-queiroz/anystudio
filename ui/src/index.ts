/* The one script of the new interface. The old scripts in app/ reach it as the global UI. */
import './styles.css';
export { createElement } from 'react';
export { createRoot } from 'react-dom/client';
export { flushSync } from 'react-dom';
export * from './api';
export * from './AppProviders';
export * from './components';
export * from './model';
export * from './routes';
