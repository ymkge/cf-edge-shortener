import { Hono } from 'hono';
import type { Bindings } from './types';
import { apiRoutes } from './routes/api';
import { redirectRoutes } from './routes/redirect';
import { renderHomePage } from './views/home';

const app = new Hono<{ Bindings: Bindings }>();

app.get('/', (c) => {
  return c.html(renderHomePage(), 200);
});

app.route('/api', apiRoutes);
app.route('/', redirectRoutes);

app.notFound((c) => {
  return c.json({ error: 'ページが見つかりませんでした。' }, 404);
});

export default app;
