// Agent: review draft listings (approve and publish, or send back to the seller)
// and change the status of the properties they manage.

import { getDb } from '../db/database';
import { applyStatusChange } from './ListingLifecycle';

function assertAgent(user) {
  if (user.role !== 'agent') throw new Error('Only agents can do this');
}

/** Drafts the agent manages, plus drafts with no agent yet. */
export async function getDraftsForReview(agent) {
  const db = await getDb();
  return db.getAllAsync(
    `SELECT p.*, s.full_name AS seller_name,
            (SELECT uri FROM property_images i WHERE i.property_id = p.id ORDER BY sort_order LIMIT 1) AS image,
            (SELECT note FROM status_history h WHERE h.property_id = p.id ORDER BY h.id DESC LIMIT 1) AS last_note
     FROM properties p JOIN users s ON s.id = p.seller_id
     WHERE p.status = 'draft' AND (p.agent_id = ? OR p.agent_id IS NULL)
     ORDER BY p.updated_at`, agent.id);
}

/** Approve: the agent takes the listing, it is marked approved and goes Active. */
export async function approveListing(propertyId, agent) {
  assertAgent(agent);
  const db = await getDb();
  const p = await db.getFirstAsync('SELECT status, agent_id FROM properties WHERE id = ?', propertyId);
  if (!p) throw new Error('Property not found');
  if (p.status !== 'draft') throw new Error('Only drafts can be approved');
  if (p.agent_id && p.agent_id !== agent.id) throw new Error('Another agent manages this property');
  await db.withTransactionAsync(async () => {
    await db.runAsync("UPDATE properties SET is_approved = 1, agent_id = ?, updated_at = datetime('now') WHERE id = ?", agent.id, propertyId);
    await applyStatusChange(db, propertyId, 'active', agent.id, 'Approved by agent');
  });
}

/** Send back: the listing stays a draft and the reason is kept in the history. */
export async function returnListing(propertyId, agent, reason) {
  assertAgent(agent);
  const text = (reason || '').trim();
  if (text.length < 3) throw new Error('Give the seller a reason');
  const db = await getDb();
  const p = await db.getFirstAsync('SELECT status, agent_id FROM properties WHERE id = ?', propertyId);
  if (!p) throw new Error('Property not found');
  if (p.status !== 'draft') throw new Error('Only drafts can be sent back');
  if (p.agent_id && p.agent_id !== agent.id) throw new Error('Another agent manages this property');
  await db.withTransactionAsync(async () => {
    await db.runAsync("UPDATE properties SET is_approved = 0, agent_id = ?, updated_at = datetime('now') WHERE id = ?", agent.id, propertyId);
    await db.runAsync(
      "INSERT INTO status_history (property_id, from_status, to_status, changed_by, note) VALUES (?, 'draft', 'draft', ?, ?)",
      propertyId, agent.id, `Sent back: ${text}`);
  });
}

/** Manual status change by the managing agent (e.g. take a listing off the market). */
export async function agentChangeStatus(propertyId, agent, toStatus) {
  assertAgent(agent);
  const db = await getDb();
  const p = await db.getFirstAsync('SELECT agent_id FROM properties WHERE id = ?', propertyId);
  if (!p) throw new Error('Property not found');
  if (p.agent_id !== agent.id) throw new Error('You do not manage this property');
  await db.withTransactionAsync(async () => {
    await applyStatusChange(db, propertyId, toStatus, agent.id, 'Changed by agent');
  });
}

// ---------------------------------------------------------------
// Week 4: the agent works across many properties
// ---------------------------------------------------------------

const AGENT_SELECT = `
  SELECT p.*, s.full_name AS seller_name, a.full_name AS agent_name,
         (SELECT uri FROM property_images i WHERE i.property_id = p.id ORDER BY sort_order LIMIT 1) AS image,
         CASE WHEN p.listing_type = 'sale'
              THEN (SELECT COUNT(*) FROM offers o WHERE o.property_id = p.id AND o.status = 'pending')
              ELSE (SELECT COUNT(*) FROM rental_applications r WHERE r.property_id = p.id AND r.status = 'pending')
         END AS pending_offers
  FROM properties p
  JOIN users s ON s.id = p.seller_id
  LEFT JOIN users a ON a.id = p.agent_id`;

/**
 * Every property in the app, for the agent's Properties tab.
 * scope: 'mine' (managed by this agent), 'unassigned' (no agent), 'all'. status: optional filter.
 */
export async function getAllPropertiesForAgent(agent, { scope = 'all', status = null, search = '' } = {}) {
  assertAgent(agent);
  const where = ['1 = 1'];
  const params = [];
  if (scope === 'mine') { where.push('p.agent_id = ?'); params.push(agent.id); }
  if (scope === 'unassigned') where.push('p.agent_id IS NULL');
  if (status) { where.push('p.status = ?'); params.push(status); }
  if (search.trim()) {
    where.push('(p.title LIKE ? OR p.city LIKE ? OR p.postcode LIKE ? OR s.full_name LIKE ?)');
    const q = `%${search.trim()}%`;
    params.push(q, q, q, q);
  }
  const db = await getDb();
  return db.getAllAsync(
    `${AGENT_SELECT} WHERE ${where.join(' AND ')}
     ORDER BY (p.agent_id = ?) DESC, p.agent_id IS NULL DESC, p.updated_at DESC`, ...params, agent.id);
}

/** The agent starts managing a property that has no agent. */
export async function takeOnProperty(propertyId, agent) {
  assertAgent(agent);
  const db = await getDb();
  const p = await db.getFirstAsync('SELECT agent_id FROM properties WHERE id = ?', propertyId);
  if (!p) throw new Error('Property not found');
  if (p.agent_id === agent.id) return;
  if (p.agent_id) throw new Error('Another agent already manages this property');
  await db.runAsync("UPDATE properties SET agent_id = ?, updated_at = datetime('now') WHERE id = ?", agent.id, propertyId);
}

/** The agent stops managing a property (not while a deal is in progress). */
export async function releaseProperty(propertyId, agent) {
  assertAgent(agent);
  const db = await getDb();
  const p = await db.getFirstAsync('SELECT agent_id, status FROM properties WHERE id = ?', propertyId);
  if (!p) throw new Error('Property not found');
  if (p.agent_id !== agent.id) throw new Error('You do not manage this property');
  if (p.status === 'under_offer') throw new Error('Finish or cancel the deal before handing the property back');
  await db.runAsync("UPDATE properties SET agent_id = NULL, updated_at = datetime('now') WHERE id = ?", propertyId);
}
