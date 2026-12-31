// Rielo's Worker (worker/). VITE_API points a local build at `wrangler dev`.
export const API = import.meta.env.VITE_API || 'https://rielo-api.mdatosinfo.workers.dev';
