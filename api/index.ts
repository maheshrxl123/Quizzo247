import { createApp } from '../apps/server/dist/app.js';
import { initFirebaseAdmin } from '../apps/server/dist/lib/firebase.js';

initFirebaseAdmin();

const app = createApp();

export default app;
