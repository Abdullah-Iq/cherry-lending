import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../config/firebase.js';

const stamp = () => FieldValue.serverTimestamp();

/** Pass a transaction as `tx` to make the notification part of it. */
export function notify(userId, { type, title, body, link = null }, tx = null) {
  const ref = db.collection('notifications').doc();
  const data = { userId, type, title, body, link, read: false, createdAt: stamp() };
  return tx ? tx.set(ref, data) : ref.set(data);
}

export function logActivity(actor, action, target, tx = null) {
  const ref = db.collection('activity').doc();
  const data = { actorId: actor.uid, actorName: actor.displayName, action, target, createdAt: stamp() };
  return tx ? tx.set(ref, data) : ref.set(data);
}
