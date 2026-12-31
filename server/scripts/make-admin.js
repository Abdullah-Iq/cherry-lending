// Usage: npm run make-admin -- someone@example.com
import { auth, db } from '../src/config/firebase.js';

const user = await auth.getUserByEmail(process.argv[2]);
await db.doc(`users/${user.uid}`).update({ role: 'admin' });
console.log(`${user.email} is now an admin.`);
process.exit(0);
