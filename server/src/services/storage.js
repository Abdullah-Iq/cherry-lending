import { v2 as cloudinary } from 'cloudinary';
import { randomUUID } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { env } from '../config/env.js';
import { db } from '../config/firebase.js';
import { badRequest, forbidden, notConfigured, notFound } from '../middleware/errors.js';

const MB = 1024 * 1024;
const IMAGES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
// Chat files are "authenticated": Cloudinary refuses to serve them without a signed link.
export const KINDS = {
  avatar: { types: IMAGES, maxBytes: 3 * MB, delivery: 'upload' },
  cover: { types: IMAGES, maxBytes: 5 * MB, delivery: 'upload' },
  chat: { types: { ...IMAGES, 'application/pdf': 'pdf' }, maxBytes: 10 * MB, delivery: 'authenticated' },
};

function configured() {
  if (!env.cloudinary.api_secret) throw notConfigured('File storage (Cloudinary)');
  cloudinary.config({ ...env.cloudinary, secure: true });
}

async function assertMember(uid, conversationId) {
  const conv = conversationId && await db.doc(`conversations/${conversationId}`).get();
  if (!conv?.exists || !conv.data().participants.includes(uid)) throw forbidden();
}

/** Step 1: check the request, then sign one upload to one exact location. */
export async function signUpload(uid, { kind, name, mime, size, conversationId = null }) {
  const rule = KINDS[kind];
  if (!rule.types[mime]) throw badRequest('This file type is not allowed.');
  if (size > rule.maxBytes) throw badRequest(`The file is larger than ${rule.maxBytes / MB} MB.`);
  if (kind === 'chat') await assertMember(uid, conversationId);
  configured();
  const fileId = randomUUID();
  const params = {
    public_id: `cherry/${kind}/${uid}/${fileId}`, type: rule.delivery,
    allowed_formats: Object.values(rule.types).join(','), timestamp: Math.floor(Date.now() / 1000),
  };
  await db.doc(`files/${fileId}`).set({
    ownerId: uid, kind, name, mime, size, conversationId, publicId: params.public_id,
    delivery: rule.delivery, url: null, status: 'pending', createdAt: FieldValue.serverTimestamp(),
  });
  return {
    fileId, uploadUrl: `https://api.cloudinary.com/v1_1/${env.cloudinary.cloud_name}/image/upload`,
    fields: { ...params, api_key: env.cloudinary.api_key, signature: cloudinary.utils.api_sign_request(params, env.cloudinary.api_secret) },
  };
}

/** Step 2: ask Cloudinary what was really uploaded; never trust the client's numbers. */
export async function completeUpload(uid, fileId) {
  const ref = db.doc(`files/${fileId}`);
  const file = (await ref.get()).data();
  if (!file) throw notFound();
  if (file.ownerId !== uid) throw forbidden();
  configured();
  const real = await cloudinary.api.resource(file.publicId, { type: file.delivery }).catch(() => null);
  if (!real) throw badRequest('The upload did not finish.');
  const rule = KINDS[file.kind];
  if (real.bytes > rule.maxBytes || !Object.values(rule.types).includes(real.format)) {
    await cloudinary.uploader.destroy(file.publicId, { type: file.delivery });
    await ref.delete();
    throw badRequest('The file is too large or has the wrong type, so it was removed.');
  }
  const url = file.delivery === 'upload' ? real.secure_url : null;
  await ref.update({ status: 'ready', size: real.bytes, format: real.format, url });
  return { fileId, url, name: file.name, mime: file.mime, size: real.bytes };
}

/** Private files: check membership on every request, then give a link that works for 10 minutes. */
export async function fileLink(uid, fileId) {
  const file = (await db.doc(`files/${fileId}`).get()).data();
  if (!file || file.status !== 'ready') throw notFound();
  if (file.url) return file.url;
  await assertMember(uid, file.conversationId);
  configured();
  return cloudinary.utils.private_download_url(file.publicId, file.format, {
    type: file.delivery, expires_at: Math.floor(Date.now() / 1000) + 600,
  });
}

/** A cover/avatar URL is accepted only if it came through our own upload flow. */
export async function readyFileUrl(uid, fileId, kind) {
  const file = (await db.doc(`files/${fileId}`).get()).data();
  if (!file || file.ownerId !== uid || file.kind !== kind || file.status !== 'ready') throw badRequest('Please upload the image again.');
  return file.url;
}

export async function deleteFile(fileId) {
  const ref = db.doc(`files/${fileId}`);
  const file = (await ref.get()).data();
  if (!file) return;
  if (env.cloudinary.api_secret) {
    configured();
    await cloudinary.uploader.destroy(file.publicId, { type: file.delivery });
  }
  await ref.delete();
}
