export default async ({ req, res, error }) => {
  try {
    if (req.path === '/ping') return res.text(`pong ${process.version}`);

    const secret = process.env.SESSION_SECRET;
    const setupKey = process.env.SETUP_KEY;
    if (!secret || secret.length < 32 || !setupKey) {
      return res.text('Weka SESSION_SECRET (herufi 32+) na SETUP_KEY, kisha redeploy.', 500);
    }
    const { handle } = await import('./app.js');
    const { appwriteStore } = await import('./store.js');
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
  } catch (e) {
    error(e.stack || String(e));
    return res.text(`KOSA: ${e.message}`, 500);
  }
};