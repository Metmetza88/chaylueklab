import { expressAppUrl } from '../data/express-config.js';

if (expressAppUrl) {
  for (const link of document.querySelectorAll('[data-express-login]')) {
    link.href = expressAppUrl;
    link.hidden = false;
  }
  for (const note of document.querySelectorAll('[data-express-unavailable]')) {
    note.hidden = true;
  }
}
