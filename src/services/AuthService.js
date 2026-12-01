// Login and registration. Passwords are never stored in plain text:
// we store a SHA-256 hash of "email:password".

import * as Crypto from 'expo-crypto';
import { getDb } from '../db/database';

export const ROLES = ['buyer', 'seller', 'agent'];

export async function hashPassword(email, password) {
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${email.trim().toLowerCase()}:${password}`
  );
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Returns an object of field -> error message. Empty object means the form is valid. */
/** The last word of a full name: "Amira Aiach" -> "aiach". */
export function lastName(fullName) {
  const words = (fullName || '').trim().split(/\s+/);
  return words[words.length - 1].toLowerCase();
}

/** `email` is what the user typed: an email address or a last name. */
export function validateLogin({ email, password }) {
  const errors = {};
  if (!email || !email.trim()) errors.email = 'Enter your email address or your last name.';
  else if (email.includes('@') && !EMAIL_RE.test(email.trim())) errors.email = 'Enter a valid email address, like name@example.com.';
  if (!password) errors.password = 'Enter your password.';
  return errors;
}

export function validateRegister({ fullName, email, password, confirmPassword, role }) {
  const errors = validateLogin({ email, password });
  if (!fullName || fullName.trim().length < 2) errors.fullName = 'Enter your full name.';
  if (password && password.length < 6) errors.password = 'Use at least 6 characters.';
  if (password !== confirmPassword) errors.confirmPassword = 'The two passwords do not match.';
  if (!ROLES.includes(role)) errors.role = 'Choose buyer, seller or agent.';
  return errors;
}

function toUser(row) {
  return { id: row.id, fullName: row.full_name, email: row.email, role: row.role, phone: row.phone, avatar: row.avatar || null };
}

/**
 * Logs in with an email address OR a last name, and the password.
 * Several people can share a last name: the password then decides which account it is.
 */
export async function login(identifier, password) {
  const id = (identifier || '').trim();
  const db = await getDb();

  if (id.includes('@')) {
    const row = await db.getFirstAsync('SELECT * FROM users WHERE lower(email) = lower(?)', id);
    if (!row) throw new Error('No account uses this email address.');
    if ((await hashPassword(row.email, password)) !== row.password_hash) throw new Error('Wrong password. Try again.');
    return toUser(row);
  }

  const all = await db.getAllAsync('SELECT * FROM users');
  const sameName = all.filter((u) => lastName(u.full_name) === id.toLowerCase());
  if (!sameName.length) throw new Error('No account has this last name. Try your email address.');
  const matches = [];
  for (const row of sameName) {
    if ((await hashPassword(row.email, password)) === row.password_hash) matches.push(row);
  }
  if (!matches.length) throw new Error('Wrong password. Try again.');
  if (matches.length > 1) throw new Error('Several accounts have this last name and password. Log in with your email address.');
  return toUser(matches[0]);
}

export async function register({ fullName, email, password, role, phone }) {
  const db = await getDb();
  const taken = await db.getFirstAsync('SELECT id FROM users WHERE email = ?', email.trim());
  if (taken) throw new Error('An account already uses this email address.');
  const hash = await hashPassword(email, password);
  const r = await db.runAsync(
    'INSERT INTO users (full_name, email, password_hash, role, phone) VALUES (?, ?, ?, ?, ?)',
    fullName.trim(), email.trim().toLowerCase(), hash, role, phone ? phone.trim() : null
  );
  const row = await db.getFirstAsync('SELECT * FROM users WHERE id = ?', r.lastInsertRowId);
  return toUser(row);
}

// ---------------------------------------------------------------
// Week 5: update and delete the account (CRUD on users)
// ---------------------------------------------------------------

export async function getUser(id) {
  const db = await getDb();
  const row = await db.getFirstAsync('SELECT * FROM users WHERE id = ?', id);
  return row ? toUser(row) : null;
}

/** Name and phone. */
export async function updateProfile(userId, { fullName, phone }) {
  if (!fullName || fullName.trim().length < 2) throw new Error('Enter your full name.');
  const db = await getDb();
  await db.runAsync('UPDATE users SET full_name = ?, phone = ? WHERE id = ?',
    fullName.trim(), phone && phone.trim() ? phone.trim() : null, userId);
  return getUser(userId);
}

export async function changePassword(userId, currentPassword, newPassword, confirmPassword) {
  if (!newPassword || newPassword.length < 6) throw new Error('Use at least 6 characters.');
  if (newPassword !== confirmPassword) throw new Error('The two passwords do not match.');
  const db = await getDb();
  const row = await db.getFirstAsync('SELECT email, password_hash FROM users WHERE id = ?', userId);
  if (!row) throw new Error('Account not found');
  if ((await hashPassword(row.email, currentPassword || '')) !== row.password_hash) {
    throw new Error('Your current password is wrong.');
  }
  await db.runAsync('UPDATE users SET password_hash = ? WHERE id = ?', await hashPassword(row.email, newPassword), userId);
}

/**
 * Deletes the account and, through ON DELETE CASCADE, everything that belongs to it
 * (a seller's properties, a buyer's offers, favourites, questions and viewings).
 * Refused when it would break the history of a deal.
 */
export async function deleteAccount(userId, password) {
  const db = await getDb();
  const row = await db.getFirstAsync('SELECT * FROM users WHERE id = ?', userId);
  if (!row) throw new Error('Account not found');
  if ((await hashPassword(row.email, password || '')) !== row.password_hash) throw new Error('Wrong password.');

  if (row.role === 'seller') {
    const busy = await db.getFirstAsync(
      "SELECT COUNT(*) AS n FROM properties WHERE seller_id = ? AND status = 'under_offer'", userId);
    if (busy.n) throw new Error('One of your properties is under offer. Finish or cancel the deal first.');
  }
  if (row.role === 'buyer') {
    const accepted = await db.getFirstAsync(
      `SELECT (SELECT COUNT(*) FROM offers WHERE buyer_id = ? AND status = 'accepted')
            + (SELECT COUNT(*) FROM rental_applications WHERE buyer_id = ? AND status = 'accepted') AS n`, userId, userId);
    if (accepted.n) throw new Error('You have an accepted offer or application. Ask the seller to finish or cancel the deal first.');
  }
  // The status history must keep who changed what, so a user who changed the status of
  // someone else's property (an agent) cannot be deleted.
  const history = await db.getFirstAsync(
    `SELECT COUNT(*) AS n FROM status_history h JOIN properties p ON p.id = h.property_id
     WHERE h.changed_by = ? AND p.seller_id <> ?`, userId, userId);
  if (history.n) throw new Error('Your name is in the status history of other properties, so this account cannot be deleted.');

  await db.withTransactionAsync(async () => {
    // Optional links: keep the rows, forget who did it.
    await db.runAsync('UPDATE enquiries SET replied_by = NULL WHERE replied_by = ?', userId);
    await db.runAsync('UPDATE offers SET decided_by = NULL WHERE decided_by = ?', userId);
    await db.runAsync('UPDATE rental_applications SET decided_by = NULL WHERE decided_by = ?', userId);
    await db.runAsync('UPDATE viewings SET agent_id = NULL WHERE agent_id = ?', userId);
    await db.runAsync('DELETE FROM users WHERE id = ?', userId);
  });
}

/**
 * Saves (or removes, with null) the profile photo. The picture itself is stored in the
 * users table as a data URI, so it is "an image integrated from the database".
 */
export async function setAvatar(userId, dataUri) {
  if (dataUri && !dataUri.startsWith('data:image/')) throw new Error('This file is not an image');
  if (dataUri && dataUri.length > 3_000_000) throw new Error('This photo is too large. Choose a smaller one.');
  const db = await getDb();
  await db.runAsync('UPDATE users SET avatar = ? WHERE id = ?', dataUri || null, userId);
  return getUser(userId);
}
