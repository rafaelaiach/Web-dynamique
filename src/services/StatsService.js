// The three agent statistics required by the brief, read from database views.

import { getDb } from '../db/database';

export async function getAgentStats() {
  const db = await getDb();
  const [activePerUser, averagePrice, offerCounts, pendingReview] = await Promise.all([
    db.getAllAsync('SELECT * FROM v_active_listings_per_user ORDER BY active_listings DESC, full_name'),
    db.getAllAsync('SELECT * FROM v_average_price ORDER BY listing_type'),
    db.getAllAsync('SELECT * FROM v_offer_counts ORDER BY total_offers DESC, title'),
    db.getFirstAsync("SELECT COUNT(*) AS n FROM properties WHERE status = 'draft'"),
  ]);
  const totalActive = activePerUser
    .filter((u) => u.role === 'seller')
    .reduce((sum, u) => sum + u.active_listings, 0);
  return { activePerUser, averagePrice, offerCounts, totalActive, awaitingReview: pendingReview.n };
}

/** What is waiting for this agent, for the "To do" part of the dashboard. */
export async function getAgentTodo(agentId) {
  const db = await getDb();
  return db.getFirstAsync(
    `SELECT
       (SELECT COUNT(*) FROM properties WHERE status = 'draft' AND (agent_id = ? OR agent_id IS NULL)) AS drafts,
       (SELECT COUNT(*) FROM offers o JOIN properties p ON p.id = o.property_id
          WHERE p.agent_id = ? AND o.status = 'pending' AND p.status = 'active')
       + (SELECT COUNT(*) FROM rental_applications r JOIN properties p ON p.id = r.property_id
          WHERE p.agent_id = ? AND r.status = 'pending' AND p.status = 'active') AS decisions,
       (SELECT COUNT(*) FROM viewings v JOIN properties p ON p.id = v.property_id
          WHERE p.agent_id = ? AND v.status = 'requested') AS viewings,
       (SELECT COUNT(*) FROM enquiries e JOIN properties p ON p.id = e.property_id
          WHERE p.agent_id = ? AND e.status = 'open') AS questions,
       (SELECT COUNT(*) FROM properties WHERE agent_id IS NULL AND status IN ('active','under_offer')) AS unassigned`,
    agentId, agentId, agentId, agentId, agentId);
}
