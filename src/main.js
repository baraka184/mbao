// Entrypoint ya Appwrite Function (Node 22). Inatoa kurasa na API kwenye domain moja.
import { handle } from './app.js';
import { appwriteStore } from './store.js';

export default async ({ req, res, error }) => {
  const secret = process.env.SESSION_SECRET;
  const setupKey = process.env.SETUP_KEY;
  if (!secret || secret.length < 32 || !setupKey) {
    return res.text('Weka SESSION_SECRET (herufi 32+) na SETUP_KEY kwenye Function variables, kisha redeploy.', 500);
  }
  const store = await appwriteStore({
    endpoint: process.env.APPWRITE_FUNCTION_API_ENDPOINT,
    project: process.env.APPWRITE_FUNCTION_PROJECT_ID,
    key: req.headers['x-appwrite-key'],
  });
  const out = await handle(
    { method: req.method, path: req.path, query: req.query, headers: req.headers, body: req.bodyText || '' },
    { store, secret, setupKey, secure: true, logError: error },
  );
  return res.text(out.body, out.status, out.headers);
};
