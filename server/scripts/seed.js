import { seed } from '../src/services/seed.js';

const password = process.env.SEED_PASSWORD ?? '';
if (password.length < 8) { console.error('Set SEED_PASSWORD (at least 8 characters) in .env first.'); process.exit(1); }
const users = await seed(password);
console.log(`Ready: ${Object.keys(users).length} accounts, categories and books.`);
process.exit(0);
