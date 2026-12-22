/* SANMODE client config. Static hosting (claude.ai artifact, Netlify) ships with api:null = seeded list only.
   When the V10 backend serves the app it replaces this file with {api:'same-origin'}. To point a static build at a
   separate backend, set api to its https origin (and add this site to the backend's ALLOWED_ORIGINS). */
window.SANMODE_CONFIG={api:null};
