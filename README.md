# City Estate (realEstate)

React Native (Expo SDK 58) app for buyers, sellers and agents, with a local SQLite database.

## Run it

```bash
npm install
npx expo start
```

Scan the QR code with **Expo Go** on your phone (Android or iOS), or press `a` for an Android emulator.
The first launch creates the database `cityestate.db` on the device and fills it with demo data.

### Demo accounts (password `password123`)

Log in with the email **or** the last name.

| Role   | Name         | Email                   | Last name |
|--------|--------------|-------------------------|-----------|
| Buyer  | Amira Aiach  | buyer@cityestate.com    | `aiach`   |
| Seller | Rob Beurlet  | seller@cityestate.com   | `beurlet` |
| Agent  | Jaya Patel   | agent@cityestate.com    | `patel`   |

If two people share a last name, the password decides which account opens.

The login screen has buttons that fill these in.

## Week 2 checklist

| Requirement | Where |
|---|---|
| First user input (email + password) | `src/screens/LoginScreen.js`, `src/screens/RegisterScreen.js` (validation in `src/services/AuthService.js`) |
| Three GUI screens besides login | Buyer **Browse** (`HomeScreen.js`), Seller **My listings** (`MyListingsScreen.js`), Agent **Dashboard** (`AgentDashboardScreen.js`), plus Property detail and Profile |
| Database connection | `src/db/database.js` (expo-sqlite). The login screen shows "Connected to cityestate.db · 9 tables" |

## Extensions (beyond the brief)

| Extension | Where | How |
|---|---|---|
| **Reading from an API** | Listing form: "Check postcode online". Property page: "Area: ..." | postcodes.io, `services/PostcodeService.js` |
| **E-mail sent** | Property page: "Email" next to the seller / agent. Offers: "Email the buyer about this decision" | Opens the mail app with the message written, `services/EmailService.js` |
| **Images from the database** | Profile photo. Listing photo "From my phone" | Picture stored as text (data URI) in `users.avatar` and `property_images.uri` |
| **Scheduling of viewings** | Property page: "Book a viewing". Activity and Inbox | `services/ViewingService.js` |

Additional features that are not in the specification:

- For the seller: a "Waiting for you" list of offers to decide, "Deal fell through" (cancels an accepted deal and reopens the listing).
- For the agent: a "To do" list that opens the right tab, listing a property on behalf of a seller, taking on or handing back a property, a reason when a draft is sent back.
- For the buyer: withdrawing an offer or application, cancelling a viewing, sort by price, "Large photos" view, "Available only" switch.
- For everyone: the four lifecycle steps shown on every property, full-screen photos, a contacts block with profile photos, editing the profile, changing the password, deleting the account, "Reset demo data", clear messages when offline.

The list of references is in `REFERENCES.md`.

## Week 5 checklist (final)

**All agent functionalities** (log in as `agent@cityestate.com`):

- **Dashboard**: a "To do" list (drafts to review, offers to decide, viewings to confirm, questions, properties with no agent;
  tap a line to open the right tab) and the three statistics from the brief
- **Properties**: every property, filters and search; take on / hand back a property; **+ New listing for a seller**
- Edit managed properties (and their photo), change their status, accept / reject offers and applications, mark Sold / Rented
- **Review**: approve drafts or send them back with a reason
- **Inbox**: accept or reject the offers and rental applications received; confirm, decline or complete viewings; answer and close questions

**Database CRUD** on every main table:

| Table | Create | Read | Update | Delete |
|---|---|---|---|---|
| users | Register | Login, Profile | Edit details, change password | Delete account |
| properties | New listing (seller or agent) | Browse, Listings, Properties | Edit listing, status changes | Delete listing |
| property_images | Photo chosen on the form | Every list and property page | Change the photo | "No photo" |
| offers / rental_applications | Make an offer / apply | Activity, Offers | Accept, reject, withdraw | Deleted with the account |
| enquiries | Ask a question | Activity, Inbox | Answer, close | Buyer deletes own question |
| viewings | Book a viewing | Activity, Inbox | Confirm, decline, done, cancel | Deleted with the account |
| favourites | Save | Activity | – | Remove |

**Runs without errors**: every screen shows a message instead of crashing if something fails or a property was deleted.
Checked with `npx expo lint`, `npx expo export` (Android and iOS), the 105 automatic checks of `npm test`, and a click-through
of all three accounts.

## Week 4 checklist

**All buyer functionalities** (log in as `buyer@cityestate.com`):

- Browse with filters (price range, location, property type, sale / rent) and sort (newest, price ↑, price ↓)
- Save favourites
- Make enquiries (questions) and read the answers
- Make offers on several properties / apply to rent (move-in date + notes), withdraw them
- **Book a viewing** (advanced feature): pick a day and a time; the seller or agent confirms it
- Track everything in **Activity**: offers, applications, viewings, questions, favourites

**Agents access multiple properties** (log in as `agent@cityestate.com`):

- **Properties** tab: every property in the app, any status, filtered by "Managed by me" / "No agent" / status, with search
- Take on a property with no agent ("Manage this property"), or hand it back ("Stop managing", not while under offer)
- Edit and change the status of every property they manage; review their offers; **Inbox** for offers, viewings and questions

**Database updates working**: every action writes to `cityestate.db` and stays after the app is closed.
Profile → **Reset demo data** puts the database back to the demo data (useful before a demo).

## Week 3 checklist (at least 3 features per role)

| Role | Features | Screens |
|---|---|---|
| Buyer | 1. Browse with filters and favourites · 2. Make an offer / apply to rent · 3. Ask a question · 4. My activity (offers, applications, answers, favourites, withdraw) | Browse, Property, Make an offer, Activity |
| Seller | 1. Create a listing · 2. Edit / publish / unpublish / delete · 3. Review offers and applications (accept, reject, sold / rented, deal fell through) · 4. Answer questions | Listings, Listing form, Offers, Questions |
| Agent | 1. Statistics dashboard · 2. Review drafts (approve and publish, or send back with a reason) · 3. Change the status of managed properties and decide on their offers · 4. Answer questions | Dashboard, Review, Property, Offers, Questions |

Rules that always apply (services + database triggers):

- Accepting an offer or application rejects the others and puts the property Under Offer, in one transaction.
- Price, type and location are locked from Under Offer on. Sold / Rented cannot go back to Active.
- Every status change is written to the status history (shown on the property page, with notes).

Services: `ListingLifecycle`, `OfferService`, `EnquiryService`, `AgentService`, `PropertyService`, `StatsService`.

### Interface

One minimal black and white style for every screen: black text on white, thin black lines, black buttons
(white with a black border for secondary actions), text-only tabs. All screens are built from
`src/components/ui.js` (Screen, Section, Item, KeyValue...) and the sizes in `src/theme.js`.

## Folder structure

```
App.js                 opens the database, then shows the navigator
src/
  assets/              photos.js: real property photos (Unsplash, free licence)
  components/          ui.js (shared layout pieces), PropertyCard, TextField, PrimaryButton, Chip, EmptyState, PropertyPhoto, NoImage
  context/             AuthContext (logged-in user)
  db/                  database.js, schema.js (tables, triggers, views), seed.js (demo data)
  navigation/          RootNavigator: login stack, then tabs for the user's role
  screens/             one file per screen
  services/            Auth, Property, Stats, ListingLifecycle, Offer, Enquiry, Agent, Viewing (all SQL lives here)
  theme.js             black / white colours, spacing, font sizes, price formatting
tests/                 npm test: 105 checks against a real SQLite database
```

## Database rules (enforced by SQLite itself)

- Status can only move Draft → Active → Under Offer → Sold / Rented (Under Offer → Active if a deal falls through). Sold → Active is blocked.
- Price, sale/rent, property type and address cannot change once a property is Under Offer.
- Only one accepted offer per property.
- Every status change is written to `status_history`.

To reset the demo data, delete the app from the phone (or clear Expo Go's data) and open it again.

## Photos

Property photos come from [Unsplash](https://unsplash.com) and are free to use under the
[Unsplash License](https://unsplash.com/license). They load from the internet, so the phone needs a
connection; without one, a grey "No image" box is shown. Photographers are credited under each
property's photos and in `src/assets/photos.js`.
