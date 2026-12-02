// Checks the database, login and property services against a real SQLite engine.
// Run with: npm test   (needs Node 22.13+ for the built-in node:sqlite module)
import assert from 'node:assert/strict';
const R = new URL('../src/', import.meta.url).href;
const { getDb, getDatabaseInfo } = await import(R + 'db/database.js');
const Auth = await import(R + 'services/AuthService.js');
const Prop = await import(R + 'services/PropertyService.js');
const Stats = await import(R + 'services/StatsService.js');
let n = 0; const ok = (m) => console.log(`✓ ${++n}. ${m}`);

const info = await getDatabaseInfo();
assert.equal(info.tables.length, 9); assert.equal(info.users, 4); assert.equal(info.properties, 6); ok(`DB opens: ${info.tables.length} tables, ${info.users} users, ${info.properties} properties, ${info.offers} offers`);
const db = await getDb();
await (await import(R + 'db/seed.js')).seedDatabase(db);
assert.equal((await getDatabaseInfo()).users, 4); ok('Seed does not run twice');

assert.deepEqual(Object.keys(Auth.validateLogin({ email: '', password: '' })).sort(), ['email', 'password']); ok('Empty login shows both errors');
assert.ok(Auth.validateLogin({ email: 'bad@mail', password: 'x' }).email); ok('Bad email format rejected');
const reg = Auth.validateRegister({ fullName: 'A', email: 'a@b.co', password: '123', confirmPassword: '124', role: 'x' });
assert.deepEqual(Object.keys(reg).sort(), ['confirmPassword', 'fullName', 'password', 'role']); ok('Register validation: name, short password, mismatch, role');

for (const role of ['buyer', 'seller', 'agent']) { const u = await Auth.login(`${role}@cityestate.com`, 'password123'); assert.equal(u.role, role); }
ok('Demo buyer / seller / agent can log in');
await assert.rejects(Auth.login('buyer@cityestate.com', 'nope'), /Wrong password/); ok('Wrong password refused');
await assert.rejects(Auth.login('ghost@x.com', 'password123'), /No account/); ok('Unknown email refused');
assert.equal((await Auth.login('aiach', 'password123')).role, 'buyer');
assert.equal((await Auth.login('  BEURLET ', 'password123')).role, 'seller');
assert.equal((await Auth.login('Patel', 'password123')).role, 'agent');
assert.equal((await Auth.login('BUYER@cityestate.com', 'password123')).role, 'buyer'); ok('Login with last name (any case) or email');
await assert.rejects(Auth.login('aiach', 'nope'), /Wrong password/);
await assert.rejects(Auth.login('nobody', 'password123'), /No account has this last name/);
assert.deepEqual(Auth.validateLogin({ email: 'aiach', password: 'x' }), {});
assert.ok(Auth.validateLogin({ email: 'bad@', password: 'x' }).email); ok('Last-name login: wrong password, unknown name, validation');
const twin = await Auth.register({ fullName: 'Sara Aiach', email: 'sara@test.com', password: 'other1', role: 'buyer' });
assert.equal((await Auth.login('aiach', 'other1')).id, twin.id);
assert.equal((await Auth.login('aiach', 'password123')).email, 'buyer@cityestate.com'); ok('Two people named Aiach: the password picks the account');
const row = await db.getFirstAsync("SELECT password_hash FROM users WHERE email='buyer@cityestate.com'");
assert.notEqual(row.password_hash, 'password123'); assert.equal(row.password_hash.length, 64); ok('Passwords stored as SHA-256 hash');
const nu = await Auth.register({ fullName: 'New Person', email: 'New@Test.com', password: 'secret1', role: 'seller' });
assert.equal(nu.role, 'seller'); assert.equal((await Auth.login('new@test.com', 'secret1')).id, nu.id); ok('Register then log in (email case-insensitive)');
await assert.rejects(Auth.register({ fullName: 'X', email: 'new@test.com', password: 'secret1', role: 'buyer' }), /already uses/); ok('Duplicate email refused');

const all = await Prop.searchProperties({});
assert.equal(all.length, 5); assert.ok(all.every((p) => ['active', 'under_offer'].includes(p.status))); ok('Buyer browse hides drafts (5 of 6 visible)');
assert.equal((await Prop.searchProperties({ listingType: 'rent' })).length, 2); ok('Filter sale vs rent');
assert.equal((await Prop.searchProperties({ city: 'leeds' })).length, 2); ok('Filter by location');
assert.equal((await Prop.searchProperties({ propertyType: 'house' })).length, 2); ok('Filter by property type');
assert.deepEqual((await Prop.searchProperties({ listingType: 'sale', minPrice: '300000', maxPrice: '460000' })).map((p) => p.title).sort(), ['Elm Road', 'Jackson Avenue']); ok('Filter by price range');
assert.equal(all.at(-1).status, 'under_offer'); ok('Under Offer listings sorted last');
assert.ok(all.every((p) => p.image)); ok('Every listing has a mock image');

const seller = await Auth.login('seller@cityestate.com', 'password123');
const mine = await Prop.getPropertiesForSeller(seller.id);
assert.equal(mine.length, 4); assert.equal(mine.find((p) => p.title === 'Jackson Avenue').pending_offers, 1); ok('Seller sees own 4 listings with pending offers');
const agent = await Auth.login('agent@cityestate.com', 'password123');
assert.equal((await Prop.getPropertiesForAgent(agent.id)).length, 4); ok('Agent sees the 4 properties they manage');

const oak = all.find((p) => p.title === 'Oak Lane Studio');
const det = await Prop.getPropertyById(oak.id);
assert.deepEqual(det.history.map((h) => h.to_status), ['draft', 'active', 'under_offer']); ok('Status history recorded: draft → active → under offer');
const buyer = await Auth.login('buyer@cityestate.com', 'password123');
const jack = all.find((p) => p.title === 'Jackson Avenue');
assert.equal(await Prop.isFavourite(buyer.id, jack.id), false);
assert.equal(await Prop.toggleFavourite(buyer.id, jack.id), true);
assert.equal(await Prop.toggleFavourite(buyer.id, jack.id), false); ok('Favourite toggles on and off');

const s = await Stats.getAgentStats();
assert.equal(s.totalActive, 4); assert.equal(s.awaitingReview, 1);
assert.equal(s.averagePrice.find((a) => a.listing_type === 'sale').avg_price, Math.round((450000 + 315000 + 210000) / 3 * 100) / 100);
assert.equal(s.offerCounts.find((o) => o.title === 'Jackson Avenue').total_offers, 1); ok('Agent stats: active listings, average price, offer counts');

await db.runAsync("UPDATE properties SET status='under_offer' WHERE id=?", jack.id);
await assert.rejects(db.runAsync('UPDATE properties SET price=1 WHERE id=?', jack.id), /cannot be changed/); ok('Database blocks price change after Under Offer');
await db.runAsync("UPDATE properties SET description='Updated' WHERE id=?", jack.id); ok('Description still editable when Under Offer');
await db.runAsync("UPDATE properties SET status='sold' WHERE id=?", jack.id);
await assert.rejects(db.runAsync("UPDATE properties SET status='active' WHERE id=?", jack.id), /Invalid status transition/); ok('Database blocks Sold → Active');
await assert.rejects(db.runAsync("UPDATE properties SET status='rented' WHERE id=?", oak.id), /Invalid status transition|CHECK/); ok('Sale listing can never become Rented');

// ---------------- Week 3: seller features + lifecycle / offer services ----------------
const Life = await import(R + 'services/ListingLifecycle.js');
const Offer = await import(R + 'services/OfferService.js');

assert.deepEqual(Life.allowedTransitions('under_offer', 'sale'), ['active', 'sold']);
assert.deepEqual(Life.allowedTransitions('sold', 'sale'), []);
assert.equal(Life.isFieldLocked('under_offer', 'price'), true); assert.equal(Life.isFieldLocked('under_offer', 'description'), false); ok('Lifecycle rules: transitions and locked fields');

const form = { title: 'Canal View', description: 'Two-bed flat by the canal.', price: '1300', listing_type: 'rent', property_type: 'flat',
  address_line: '9 Canal Street', city: 'Manchester', postcode: 'm1 3hz', bedrooms: '2', bathrooms: '1' };
assert.deepEqual(Object.keys(Prop.validateListing({ ...form, title: '', price: '-5', postcode: 'nope', bedrooms: '1.5' })).sort(), ['bedrooms', 'postcode', 'price', 'title']); ok('Listing form validation');
await assert.rejects(Prop.createListing(buyer, form), /Only sellers/); ok('Buyer cannot create a listing');
const newId = await Prop.createListing(seller, form);
let created = await Prop.getPropertyById(newId);
assert.equal(created.status, 'draft'); assert.equal(created.postcode, 'M1 3HZ'); assert.deepEqual(created.history.map((h) => h.to_status), ['draft']); ok('Seller creates a listing: starts as Draft with history');
assert.equal((await Prop.getPropertiesForSeller(seller.id)).length, 5); ok('New listing appears in My listings');
assert.equal(await Prop.updateListing(seller, newId, { price: '1250', description: 'Updated text' }), true);
assert.equal((await Prop.getPropertyById(newId)).price, 1250); ok('Seller edits price and description');
const lena = await Auth.login('lena@cityestate.com', 'password123');
await assert.rejects(Prop.updateListing(lena, newId, { title: 'Hijack' }), /your own/); ok("Seller cannot edit someone else's listing");
await Life.changeStatus(newId, 'active', seller.id, 'Published');
assert.equal((await Prop.getPropertyById(newId)).history.at(-1).to_status, 'active'); ok('Publish Draft → Active writes history');
await assert.rejects(Life.changeStatus(newId, 'sold', seller.id), /Invalid status transition/); ok('Service refuses Active → Sold');

// Offers on Elm Road (sale, active, 1 pending offer from the seed)
const elm = (await Prop.getPropertiesForSeller(seller.id)).find((p) => p.title === 'Elm Road');
const o2 = await Offer.makeOffer(buyer.id, elm.id, 305000, 'Higher offer');
const nb = await Auth.register({ fullName: 'Second Buyer', email: 'b2@test.com', password: 'secret1', role: 'buyer' });
const o3 = await Offer.makeOffer(nb.id, elm.id, 310000);
await assert.rejects(Offer.makeOffer(buyer.id, elm.id, 0), /above/); ok('Buyer can make several offers; zero refused');
let d = await Offer.getDecisionsForProperty(elm.id);
assert.equal(d.kind, 'offer'); assert.equal(d.items.length, 3); ok('Seller sees all offers for a property');
await assert.rejects(Offer.acceptOffer(o3, lena), /Only the seller or the managing agent/); ok('Another seller cannot accept');
await Offer.acceptOffer(o3, seller);
d = await Offer.getDecisionsForProperty(elm.id);
assert.deepEqual(d.items.map((o) => o.status).sort(), ['accepted', 'rejected', 'rejected']);
let elmNow = await Prop.getPropertyById(elm.id);
assert.equal(elmNow.status, 'under_offer'); assert.match(elmNow.history.at(-1).note, /310,000/); ok('Accept offer: others rejected, status Under Offer, history written');
await assert.rejects(Offer.acceptOffer(o2, seller), /pending/);
await assert.rejects(db.runAsync("UPDATE offers SET status='accepted' WHERE id=?", o2), /UNIQUE/); ok('Second accepted offer impossible (service and database)');
await assert.rejects(Offer.makeOffer(buyer.id, elm.id, 320000), /not accepting/); ok('No new offers once Under Offer');
await assert.rejects(Prop.updateListing(seller, elm.id, { price: '1' }), /locked/);
assert.equal(await Prop.updateListing(seller, elm.id, { description: 'Still editable' }), true); ok('Edit form: price locked, description editable when Under Offer');
await assert.rejects(Prop.deleteListing(seller, elm.id), /cannot be deleted/); ok('Cannot delete a listing under offer');
await Offer.cancelDeal(elm.id, seller);
elmNow = await Prop.getPropertyById(elm.id);
assert.equal(elmNow.status, 'active'); assert.equal((await Offer.getDecisionsForProperty(elm.id)).items.find((o) => o.id === o3).status, 'withdrawn'); ok('Deal falls through: back to Active, accepted offer withdrawn');
const o4 = await Offer.makeOffer(buyer.id, elm.id, 312000);
await Offer.acceptOffer(o4, seller);
assert.equal(await Offer.completeDeal(elm.id, seller), 'sold');
assert.deepEqual((await Prop.getPropertyById(elm.id)).history.map((h) => h.to_status).slice(-4), ['under_offer', 'active', 'under_offer', 'sold']); ok('Re-accept then mark Sold, full history kept');

// Rental applications on Meadow Bungalow (rent, active)
const meadow = (await Prop.getPropertiesForSeller(seller.id)).find((p) => p.title === 'Meadow Bungalow');
await assert.rejects(Offer.makeOffer(buyer.id, meadow.id, 1000), /only for properties for sale/);
await assert.rejects(Offer.applyToRent(buyer.id, meadow.id, '12/01/2027'), /YYYY-MM-DD/); ok('Rental: no offers, date format checked');
const a1 = await Offer.applyToRent(buyer.id, meadow.id, '2027-01-15', 'Two adults, no pets');
const a2 = await Offer.applyToRent(nb.id, meadow.id, '2027-02-01');
await Offer.rejectApplication(a2, seller);
assert.equal((await Offer.getDecisionsForProperty(meadow.id)).items.find((a) => a.id === a2).status, 'rejected'); ok('Seller rejects an application');
await Offer.acceptApplication(a1, seller);
assert.equal((await Prop.getPropertyById(meadow.id)).status, 'under_offer');
assert.equal(await Offer.completeDeal(meadow.id, seller), 'rented'); ok('Accept application → Under Offer → Rented');

// Delete
await Life.changeStatus(newId, 'draft', seller.id);
await Prop.deleteListing(seller, newId);
assert.equal(await Prop.getPropertyById(newId), null); ok('Seller deletes a listing');

// ---------------- Week 3: buyer + agent features ----------------
const Enq = await import(R + 'services/EnquiryService.js');
const Agent = await import(R + 'services/AgentService.js');

// Buyer: favourites list, activity, withdraw
const favs = await Prop.getFavourites(buyer.id);
assert.deepEqual(favs.map((p) => p.title), ['Riverside Flat']); ok('Buyer sees saved favourites');
const riverside = all.find((p) => p.title === 'Riverside Flat');
assert.equal((await Prop.getPropertyById(riverside.id)).pending_offers, 1); ok('Seeded rental application counted as pending');
let act = await Offer.getBuyerActivity(buyer.id);
assert.ok(act.offers.length >= 4); assert.ok(act.applications.some((a) => a.title === 'Riverside Flat')); ok('My activity lists offers and applications');
const pendingApp = act.applications.find((a) => a.title === 'Riverside Flat');
await assert.rejects(Offer.withdraw('application', pendingApp.id, nb), /Not found/);
await Offer.withdraw('application', pendingApp.id, buyer);
act = await Offer.getBuyerActivity(buyer.id);
assert.equal(act.applications.find((a) => a.id === pendingApp.id).status, 'withdrawn'); ok('Buyer withdraws own application (not someone else\'s)');

// Enquiries
assert.equal((await Enq.getEnquiriesForBuyer(buyer.id)).length, 1); ok('Seeded question visible to buyer');
await assert.rejects(Enq.sendEnquiry(seller, riverside.id, 'Hello there'), /Only buyers/);
await assert.rejects(Enq.sendEnquiry(buyer, riverside.id, 'Hi'), /at least 5/);
const millId = (await Prop.getPropertiesForSeller(seller.id)).find((p) => p.title === 'Mill Cottage').id;
await assert.rejects(Enq.sendEnquiry(buyer, millId, 'Can I visit?'), /not published/); ok('Question checks: buyer only, length, published only');
const eId = await Enq.sendEnquiry(buyer, riverside.id, 'Is parking included?');
assert.ok((await Enq.getEnquiriesForStaff(agent)).some((e) => e.id === eId));
assert.ok((await Enq.getEnquiriesForStaff(lena)).some((e) => e.id === eId));
assert.ok(!(await Enq.getEnquiriesForStaff(seller)).some((e) => e.id === eId)); ok('Question reaches the owner and managing agent only');
await assert.rejects(Enq.replyEnquiry(eId, seller, 'Yes'), /Only the seller or the managing agent/);
await Enq.replyEnquiry(eId, agent, 'Yes, one space.');
const answered = (await Enq.getEnquiriesForBuyer(buyer.id)).find((e) => e.id === eId);
assert.equal(answered.status, 'answered'); assert.equal(answered.replied_by_name, 'Jaya Patel'); ok('Agent replies, buyer sees the answer');
await Enq.closeEnquiry(eId, agent);
await assert.rejects(Enq.replyEnquiry(eId, agent, 'Again'), /closed/); ok('Closed question cannot be answered again');

// Agent: review drafts
let drafts = await Agent.getDraftsForReview(agent);
assert.ok(drafts.some((p) => p.title === 'Mill Cottage')); ok('Agent sees drafts to review');
await assert.rejects(Agent.approveListing(millId, seller), /Only agents/);
await assert.rejects(Agent.returnListing(millId, agent, ''), /reason/);
await Agent.returnListing(millId, agent, 'Add more photos');
let mill = await Prop.getPropertyById(millId);
assert.equal(mill.status, 'draft'); assert.equal(mill.history.at(-1).note, 'Sent back: Add more photos'); ok('Agent sends a draft back with a reason');
await Agent.approveListing(millId, agent);
mill = await Prop.getPropertyById(millId);
assert.equal(mill.status, 'active'); assert.equal(mill.is_approved, 1); assert.equal(mill.agent_name, 'Jaya Patel'); ok('Agent approves: Active, approved, assigned');
await assert.rejects(Agent.approveListing(millId, agent), /Only drafts/);
await Agent.agentChangeStatus(millId, agent, 'draft');
assert.equal((await Prop.getPropertyById(millId)).status, 'draft');
await assert.rejects(Agent.agentChangeStatus(millId, agent, 'sold'), /Invalid status transition/);
const oakId = oak.id; // not managed by the agent
await assert.rejects(Agent.agentChangeStatus(oakId, agent, 'active'), /do not manage/); ok('Agent status change: managed properties only, lifecycle respected');

// ---------------- Week 4: buyer sorting + viewings, agent across many properties, reset ----------------
const View = await import(R + 'services/ViewingService.js');
const { resetDemoData } = await import(R + 'db/database.js');

const byPrice = await Prop.searchProperties({ listingType: 'rent', sort: 'price_asc' });
assert.deepEqual(byPrice.map((p) => p.price), [...byPrice.map((p) => p.price)].sort((a, b) => a - b)); ok('Browse sort by price');

// Viewings
const NOW = new Date('2026-11-26T12:00:00');
assert.throws(() => View.makeSlot('2026-11-01', '10:00', NOW), /future/);
assert.throws(() => View.makeSlot('01/12/2026', '10:00', NOW), /YYYY-MM-DD/);
assert.throws(() => View.makeSlot('2026-12-01', '09:30', NOW), /time/); ok('Viewing slot checks: format, allowed times, future only');
const riv = (await Prop.searchProperties({ city: 'Leeds' })).find((p) => p.title === 'Riverside Flat');
await assert.rejects(View.requestViewing(seller, riv.id, '2026-12-01', '10:00', NOW), /Only buyers/);
const v1 = await View.requestViewing(buyer, riv.id, '2026-12-01', '10:00', NOW);
await assert.rejects(View.requestViewing(nb, riv.id, '2026-12-01', '10:00', NOW), /already taken/); ok('Buyer books a viewing; same slot cannot be booked twice');
await assert.rejects(View.requestViewing(buyer, millId, '2026-12-01', '12:00', NOW), /active/); ok('No viewings on drafts');
assert.ok((await View.getViewingsForStaff(agent)).some((v) => v.id === v1));
assert.ok((await View.getViewingsForStaff(lena)).some((v) => v.id === v1));
assert.ok(!(await View.getViewingsForStaff(seller)).some((v) => v.id === v1)); ok('Viewing request reaches owner and agent only');
await assert.rejects(View.updateViewing(v1, seller, 'confirm'), /cannot change/);
await assert.rejects(View.updateViewing(v1, agent, 'complete'), /already requested/);
await View.updateViewing(v1, agent, 'confirm');
await View.updateViewing(v1, agent, 'complete');
assert.equal((await View.getViewingsForBuyer(buyer.id)).find((v) => v.id === v1).status, 'completed'); ok('Agent confirms then marks the viewing done; buyer sees it');
const v2 = await View.requestViewing(buyer, riv.id, '2026-12-02', '16:00', NOW);
await assert.rejects(View.updateViewing(v2, nb, 'cancel'), /cannot change/);
await View.updateViewing(v2, buyer, 'cancel');
assert.equal((await View.getViewingsForBuyer(buyer.id)).find((v) => v.id === v2).status, 'cancelled'); ok('Buyer cancels own viewing only');

// Agent: many properties
const everything = await Agent.getAllPropertiesForAgent(agent);
const totalProps = (await db.getFirstAsync('SELECT COUNT(*) AS n FROM properties')).n;
assert.equal(everything.length, totalProps); ok(`Agent sees all ${totalProps} properties, any status`);
const mineNow = await Agent.getAllPropertiesForAgent(agent, { scope: 'mine' });
assert.ok(mineNow.length >= 2 && mineNow.every((p) => p.agent_id === agent.id));
const free = await Agent.getAllPropertiesForAgent(agent, { scope: 'unassigned' });
assert.ok(free.length >= 1 && free.every((p) => p.agent_id === null));
assert.ok((await Agent.getAllPropertiesForAgent(agent, { status: 'sold' })).every((p) => p.status === 'sold'));
assert.ok((await Agent.getAllPropertiesForAgent(agent, { search: 'Leeds' })).every((p) => p.city === 'Leeds')); ok('Agent filters: mine / unassigned / status / search');
await assert.rejects(Agent.getAllPropertiesForAgent(buyer), /Only agents/);
const freeId = free.find((p) => p.status !== 'under_offer').id;
const agent2 = await Auth.register({ fullName: 'Tom Reed', email: 'tom@cityestate.com', password: 'secret1', role: 'agent' });
await Agent.takeOnProperty(freeId, agent);
assert.equal((await Prop.getPropertyById(freeId)).agent_name, 'Jaya Patel');
await assert.rejects(Agent.takeOnProperty(freeId, agent2), /Another agent/); ok('Agent takes on an unassigned property; a second agent cannot');
assert.equal(await Prop.updateListing(agent, freeId, { description: 'Edited by the agent' }), true); ok('Agent edits a property they manage');
await Agent.releaseProperty(freeId, agent);
assert.equal((await Prop.getPropertyById(freeId)).agent_id, null); ok('Agent hands a property back');
await assert.rejects(Prop.updateListing(agent2, elm.id, { description: 'x y z' }), /your own/); ok('Agent cannot edit a property they do not manage');
const uoId = free.find((p) => p.status === 'under_offer').id;
await Agent.takeOnProperty(uoId, agent);
await assert.rejects(Agent.releaseProperty(uoId, agent), /Finish or cancel/); ok('Cannot hand back a property while under offer');

// Reset demo data
await resetDemoData();
const fresh = await getDatabaseInfo();
assert.equal(fresh.properties, 6); assert.equal(fresh.users, 4); assert.equal(fresh.tables.length, 9);
assert.equal((await View.getViewingsForBuyer((await Auth.login('buyer@cityestate.com', 'password123')).id)).length, 1); ok('Reset demo data: back to the 6 demo properties, seed viewing present');
await assert.rejects(db.runAsync("UPDATE properties SET status='active' WHERE status='sold'").then(async () => {
  await db.runAsync("UPDATE properties SET status='sold' WHERE title='Oak Lane Studio'");
  await db.runAsync("UPDATE properties SET status='active' WHERE title='Oak Lane Studio'");
}), /Invalid status transition/); ok('Triggers still active after reset');

// ---------------- Week 5: agent functions, full CRUD ----------------
const u = { buyer: await Auth.login('buyer@cityestate.com', 'password123'), seller: await Auth.login('seller@cityestate.com', 'password123'),
  agent: await Auth.login('agent@cityestate.com', 'password123'), lena: await Auth.login('lena@cityestate.com', 'password123') };

// Agent creates a listing for a seller, with a photo
const sellers = await Prop.getSellers();
assert.deepEqual(sellers.map((x) => x.full_name), ['Lena Moore', 'Rob Beurlet']); ok('Agent can pick the seller');
await assert.rejects(Prop.createListing(u.agent, form), /fix the highlighted/);
const agentListing = await Prop.createListing(u.agent, { ...form, seller_id: u.lena.id, photo: 'flat1' });
let al = await Prop.getPropertyById(agentListing);
assert.equal(al.seller_id, u.lena.id); assert.equal(al.agent_id, u.agent.id); assert.equal(al.image, 'flat1'); assert.equal(al.status, 'draft');
assert.equal(al.history[0].note, 'Listing created by agent'); ok('Agent creates a listing on behalf of a seller (draft, agent assigned, photo)');
assert.ok((await Prop.getPropertiesForSeller(u.lena.id)).some((p) => p.id === agentListing)); ok('Listing appears in the seller\'s My listings');

// Photos (property_images CRUD)
await Prop.setListingPhoto(u.lena, agentListing, 'house2');
assert.equal((await Prop.getPropertyById(agentListing)).image, 'house2');
await Prop.setListingPhoto(u.agent, agentListing, null);
assert.equal((await Prop.getPropertyById(agentListing)).image, 'placeholder');
await assert.rejects(Prop.setListingPhoto(u.seller, agentListing, 'house1'), /your own/); ok('Change / remove a listing photo (owner or agent only)');

// Agent to-do counts
const todo = await Stats.getAgentTodo(u.agent.id);
assert.ok(todo.drafts >= 1); assert.equal(todo.viewings, 1); assert.equal(todo.questions, 1); assert.equal(todo.decisions, 3);
assert.equal(todo.unassigned, 1); // Meadow Bungalow (Oak Lane was marked sold just above) ok('Agent to-do: drafts, decisions, viewings, questions, unassigned');

// Buyer deletes a question
const qId = (await Enq.getEnquiriesForBuyer(u.buyer.id))[0].id;
await assert.rejects(Enq.deleteEnquiry(qId, u.seller), /not found/);
await Enq.deleteEnquiry(qId, u.buyer);
assert.equal((await Enq.getEnquiriesForBuyer(u.buyer.id)).length, 0); ok('Buyer deletes own question');

// Users: update, password, delete
const upd = await Auth.updateProfile(u.buyer.id, { fullName: '  Amira K. Khan ', phone: '' });
assert.equal(upd.fullName, 'Amira K. Khan'); assert.equal(upd.phone, null);
await assert.rejects(Auth.updateProfile(u.buyer.id, { fullName: 'A' }), /full name/); ok('Update profile');
await assert.rejects(Auth.changePassword(u.buyer.id, 'nope', 'newpass1', 'newpass1'), /current password/);
await assert.rejects(Auth.changePassword(u.buyer.id, 'password123', 'newpass1', 'other'), /do not match/);
await Auth.changePassword(u.buyer.id, 'password123', 'newpass1', 'newpass1');
await assert.rejects(Auth.login('buyer@cityestate.com', 'password123'), /Wrong password/);
assert.equal((await Auth.login('buyer@cityestate.com', 'newpass1')).id, u.buyer.id); ok('Change password (old one stops working)');

const temp = await Auth.register({ fullName: 'Temp Buyer', email: 'temp@test.com', password: 'secret1', role: 'buyer' });
const elmId = (await Prop.searchProperties({ city: 'Bristol' }))[0].id;
await Offer.makeOffer(temp.id, elmId, 280000);
await Prop.toggleFavourite(temp.id, elmId);
await assert.rejects(Auth.deleteAccount(temp.id, 'wrong'), /Wrong password/);
await Auth.deleteAccount(temp.id, 'secret1');
assert.equal(await Auth.getUser(temp.id), null);
assert.equal((await db.getFirstAsync('SELECT COUNT(*) AS n FROM offers WHERE buyer_id = ?', temp.id)).n, 0);
assert.equal((await db.getFirstAsync('SELECT COUNT(*) AS n FROM favourites WHERE user_id = ?', temp.id)).n, 0); ok('Delete buyer account: offers and favourites removed too');
await assert.rejects(Auth.deleteAccount(u.agent.id, 'password123'), /status history/); ok('Agent with history cannot be deleted');
const jackson = (await Prop.getPropertiesForSeller(u.seller.id)).find((p) => p.title === 'Jackson Avenue');
const jOffer = (await Offer.getDecisionsForProperty(jackson.id)).items.find((o) => o.status === 'pending');
await Offer.acceptOffer(jOffer.id, u.seller);
await assert.rejects(Auth.deleteAccount(u.seller.id, 'password123'), /under offer/); ok('Seller with a property under offer cannot be deleted');
const tempSeller = await Auth.register({ fullName: 'Temp Seller', email: 'tseller@test.com', password: 'secret1', role: 'seller' });
const tsId = await Prop.createListing(tempSeller, form);
await Life.changeStatus(tsId, 'active', tempSeller.id);
await Auth.deleteAccount(tempSeller.id, 'secret1');
assert.equal(await Prop.getPropertyById(tsId), null); ok('Delete seller account: their listings and history removed');

// ---------------- Extensions: API, e-mail, images in the database ----------------
const Post = await import(R + 'services/PostcodeService.js');
const Mail = await import(R + 'services/EmailService.js');
const { opened } = await import('./fake-react-native.mjs');
const Photos = await import(R + 'assets/photos.js');

// Fake postcodes.io: knows one full postcode and one outcode.
const calls = [];
const fakeFetch = async (url) => {
  calls.push(url);
  if (url.endsWith('/postcodes/M1%203HZ')) return { ok: true, status: 200, json: async () => ({ result: { postcode: 'M1 3HZ', admin_district: 'Manchester', region: 'North West', country: 'England', latitude: 53.47, longitude: -2.23 } }) };
  if (url.endsWith('/outcodes/LS1')) return { ok: true, status: 200, json: async () => ({ result: { admin_district: ['Leeds, City of'], country: ['England'], latitude: 53.79, longitude: -1.54 } }) };
  return { ok: false, status: 404, json: async () => ({}) };
};
let pc = await Post.lookupPostcode(' m1 3hz ', fakeFetch);
assert.equal(pc.exact, true); assert.equal(pc.district, 'Manchester'); assert.equal(Post.describeArea(pc), 'Manchester, North West, England'); ok('API: full postcode found');
pc = await Post.lookupPostcode('LS1 9ZZ', fakeFetch);
assert.equal(pc.found, true); assert.equal(pc.exact, false); assert.equal(Post.describeArea(pc), 'Leeds, England'); ok('API: unknown postcode falls back to its area');
assert.equal((await Post.lookupPostcode('ZZ9 9ZZ', fakeFetch)).found, false); ok('API: unknown area reported as not found');
await assert.rejects(Post.lookupPostcode('M1 3HZ', async () => { throw new TypeError('Network request failed'); }), /No internet/);
await assert.rejects(Post.lookupPostcode('M1 3HZ', async () => ({ ok: false, status: 500 })), /answered 500/); ok('API: offline and server errors give a clear message');

const mail = Mail.templates.decision({ title: 'Elm Road' }, 'offer', 'accepted', 'Amira Khan', { fullName: 'Rob Beurlet' });
await Mail.sendEmail('buyer@cityestate.com', mail.subject, mail.body);
assert.match(opened.at(-1), /^mailto:yazert243%40gmail\.com\?subject=City%20Estate%3A%20your%20offer%20for%20Elm%20Road&body=Hello%20Amira/);
assert.match(decodeURIComponent(opened.at(-1)), /written for buyer@cityestate\.com/);
await assert.rejects(Mail.sendEmail('', 'a', 'b'), /No email address/); ok('E-mail: opens the mail app with recipient, subject and message');

const PIC = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
const me = await Auth.login('seller@cityestate.com', 'password123');
assert.equal(me.avatar, null);
assert.equal((await Auth.setAvatar(me.id, PIC)).avatar, PIC);
assert.equal((await Auth.login('seller@cityestate.com', 'password123')).avatar, PIC);
await assert.rejects(Auth.setAvatar(me.id, 'file:///photo.jpg'), /not an image/);
const contacts = await Prop.getPropertyContacts(jackson.id);
assert.equal(contacts[0].role, 'seller'); assert.equal(contacts[0].avatar, PIC); assert.equal(contacts.length, 2);
assert.equal((await Auth.setAvatar(me.id, null)).avatar, null); ok('Profile photo saved in the database, shown to others, removable');
const picId = await Prop.createListing(me, { ...form, photo: PIC });
assert.equal((await Prop.getPropertyById(picId)).image, PIC);
assert.deepEqual(Photos.propertyPhotos(PIC), [{ uri: PIC, credit: null }]); assert.equal(Photos.propertyPhotos('house1').length, 3); ok('Listing photo from the phone saved in the database');
await assert.rejects(Prop.setListingPhoto(me, picId, 'x'.repeat(3_000_001)), /too large/); ok('Oversized photo refused');

// ---------------- Inbox: offers and applications received ----------------
await resetDemoData();
const rob = await Auth.login('beurlet', 'password123');
const lena2 = await Auth.login('moore', 'password123');
const jaya = await Auth.login('patel', 'password123');
const robIn = await Offer.getOffersForStaff(rob);
assert.deepEqual(robIn.map((o) => o.title).sort(), ['Elm Road', 'Jackson Avenue']);
assert.ok(robIn.every((o) => o.kind === 'offer' && o.status === 'pending' && o.buyer_name === 'Amira Aiach')); ok("Seller's inbox lists the offers received on own properties");
const lenaIn = await Offer.getOffersForStaff(lena2);
assert.equal(lenaIn[0].kind, 'application'); assert.equal(lenaIn[0].title, 'Riverside Flat'); assert.equal(lenaIn[0].status, 'pending');
assert.ok(lenaIn.some((o) => o.title === 'Oak Lane Studio' && o.status === 'accepted')); ok('Inbox: rental applications too, pending first');
const jayaIn = await Offer.getOffersForStaff(jaya);
assert.ok(jayaIn.some((o) => o.title === 'Riverside Flat') && !jayaIn.some((o) => o.title === 'Oak Lane Studio')); ok("Agent's inbox: only managed properties");
assert.equal((await Offer.getOffersForStaff(await Auth.login('aiach', 'password123'))).length, 0); ok('Buyer receives no offers');
console.log(`\nAll ${n} checks passed.`);
