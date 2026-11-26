// Viewings (advanced feature from the brief): a buyer asks to visit a property,
// the seller or managing agent confirms or declines, and marks it done afterwards.

import { getDb } from '../db/database';

const SELECT = `
  SELECT v.*, p.title AS property_title, p.city, b.full_name AS buyer_name, b.email AS buyer_email,
         a.full_name AS agent_name
  FROM viewings v
  JOIN properties p ON p.id = v.property_id
  JOIN users b ON b.id = v.buyer_id
  LEFT JOIN users a ON a.id = v.agent_id`;

export const VIEWING_TIMES = ['10:00', '12:00', '14:00', '16:00', '18:00'];

/** "2027-01-15" + "14:00" -> "2027-01-15 14:00", checked and in the future. */
export function makeSlot(date, time, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || Number.isNaN(Date.parse(date))) {
    throw new Error('Date must be in the format YYYY-MM-DD');
  }
  if (!VIEWING_TIMES.includes(time)) throw new Error('Choose a time');
  const when = new Date(`${date}T${time}:00`);
  if (when <= now) throw new Error('Choose a date in the future');
  return `${date} ${time}`;
}

export async function requestViewing(buyer, propertyId, date, time, now) {
  if (buyer.role !== 'buyer') throw new Error('Only buyers can book viewings');
  const slot = makeSlot(date, time, now);
  const db = await getDb();
  const p = await db.getFirstAsync('SELECT status, agent_id FROM properties WHERE id = ?', propertyId);
  if (!p) throw new Error('Property not found');
  if (p.status !== 'active') throw new Error('Viewings can only be booked for active properties');
  const clash = await db.getFirstAsync(
    "SELECT id FROM viewings WHERE property_id = ? AND scheduled_at = ? AND status IN ('requested','confirmed')", propertyId, slot);
  if (clash) throw new Error('This time is already taken, choose another one');
  const r = await db.runAsync('INSERT INTO viewings (property_id, buyer_id, agent_id, scheduled_at) VALUES (?, ?, ?, ?)',
    propertyId, buyer.id, p.agent_id, slot);
  return r.lastInsertRowId;
}

export async function getViewingsForBuyer(buyerId) {
  const db = await getDb();
  return db.getAllAsync(`${SELECT} WHERE v.buyer_id = ? ORDER BY v.scheduled_at DESC`, buyerId);
}

/** Viewings on properties the user owns (seller) or manages (agent). Requests first. */
export async function getViewingsForStaff(user) {
  const db = await getDb();
  return db.getAllAsync(
    `${SELECT} WHERE (p.seller_id = ? OR p.agent_id = ?)
     ORDER BY v.status = 'requested' DESC, v.status = 'confirmed' DESC, v.scheduled_at`, user.id, user.id);
}

// Allowed changes: who may do them, and from which status.
const ACTIONS = {
  confirm: { from: ['requested'], to: 'confirmed', staff: true },
  decline: { from: ['requested', 'confirmed'], to: 'cancelled', staff: true },
  complete: { from: ['confirmed'], to: 'completed', staff: true },
  cancel: { from: ['requested', 'confirmed'], to: 'cancelled', staff: false },
};

export async function updateViewing(id, user, action) {
  const rule = ACTIONS[action];
  if (!rule) throw new Error('Unknown action');
  const db = await getDb();
  const v = await db.getFirstAsync(
    'SELECT v.*, p.seller_id, p.agent_id AS property_agent FROM viewings v JOIN properties p ON p.id = v.property_id WHERE v.id = ?', id);
  if (!v) throw new Error('Viewing not found');
  const allowed = rule.staff ? (v.seller_id === user.id || v.property_agent === user.id) : v.buyer_id === user.id;
  if (!allowed) throw new Error('You cannot change this viewing');
  if (!rule.from.includes(v.status)) throw new Error(`This viewing is already ${v.status}`);
  await db.runAsync('UPDATE viewings SET status = ?, agent_id = COALESCE(agent_id, ?) WHERE id = ?',
    rule.to, user.role === 'agent' ? user.id : null, id);
}
