import { app } from './app.js';
import { env } from './config/env.js';
import { embed } from './services/embeddings.js';
import { remindOverdue } from './services/loans.js';
import { startSearchIndex } from './services/search.js';

app.listen(env.port, () => console.log(`Cherry API is running on port ${env.port}`));

// Warm up, so that the first search is fast.
startSearchIndex().catch(() => {});
embed('warm up').then(() => console.log('Search model is ready'), (err) => console.error('Search model failed to load:', err.message));

const checkOverdue = () => remindOverdue().catch((err) => console.error('Overdue check failed:', err.message));
checkOverdue();
setInterval(checkOverdue, 60 * 60 * 1000);
