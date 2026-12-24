/* A page for development: every component, and beside some of them the old markup with app.css. Not built into app/. */
import '../../../app/app.css';
import '../styles.css';
import { createRoot } from 'react-dom/client';
import { Gallery } from './Gallery';

document.body.style.cssText = 'display:block;height:auto';
createRoot(document.getElementById('gallery')!).render(<Gallery />);
