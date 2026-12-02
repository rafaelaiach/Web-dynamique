CITY ESTATE - Real Estate Management Application
Final submission - Team: Rafael Aiach and Pierre
GitHub: https://github.com/rafaelaiach/web-dynamique/tree/semaine-5


1. HOW TO RUN
-------------
  npm install
  npx expo start            (add --tunnel if the phone is not on the same Wi-Fi)
Then scan the QR code with Expo Go (iPhone camera or the Expo Go app on Android).
On Windows PowerShell, if scripts are blocked: use npm.cmd and npx.cmd instead.

The app is built with React Native, Expo SDK 58, expo-sqlite and React Navigation.
Node 22.13 or newer is needed for the tests.


2. DEMO ACCOUNTS (password for all: password123)
-------------------------------------------------
The home window accepts the EMAIL or the LAST NAME, with the password.

  Role     Name           Email                    Last name
  Buyer    Amira Aiach    buyer@cityestate.com     aiach
  Seller   Rob Beurlet    seller@cityestate.com    beurlet
  Agent    Jaya Patel     agent@cityestate.com     patel
  Seller   Lena Moore     lena@cityestate.com      moore

If two accounts share a last name, the password decides which one opens.
Profile > "Reset demo data" puts the database back to the demo data.


3. DATABASE
-----------
- SQLite, stored on the phone in the file cityestate.db. It is created on the first launch
  with the demo data (6 properties, 4 users, 3 offers, 1 rental application, 1 question,
  1 viewing, 1 favourite).
- database.sql (in this folder) is the SQL script of the whole database: 9 tables, indexes,
  3 views for the agent statistics, 2 triggers, and the demo data as INSERT statements.
  It is generated from the app's own code with:  npm run export-sql
- Tables: users, properties, property_images, status_history, favourites, enquiries, offers,
  rental_applications, viewings.
- The rules of the brief are enforced by the database itself:
    trg_status_transition  only Draft->Active, Active->Draft, Active->Under offer,
                           Under offer->Active (deal fell through), Under offer->Sold/Rented
    trg_lock_fields        price, sale/rent, property type, address, city and postcode are
                           locked from Under offer onwards
    ux_one_accepted_offer  only one accepted offer (and one accepted rental application)
                           per property
    status_history         every status change, with who, when and why
- Passwords are stored as SHA-256 of "email:password", never in plain text.


4. IMAGES (naming)
------------------
The column property_images.uri holds one of three kinds of value:
  - a demo photo set key: house1, house2, flat1, flat2, studio1, bungalow1.
    Each key maps to 2 or 3 photos from Unsplash (free licence) in src/assets/photos.js,
    with the photographer's name shown in the app.
  - "placeholder": no photo; the app shows a "No image" frame.
  - a data URI (data:image/jpeg;base64,...): a photo chosen on the phone, stored in the
    database itself. Profile photos are stored the same way in users.avatar.
Demo photos load from the internet. Optional: "node scripts/download-photos.mjs" copies them
into src/assets/photos/ so they also work offline.


5. CODE (all the JS files)
--------------------------
  App.js                     opens the database, then shows the navigation
  src/config.js              demo e-mail address (see section 7)
  src/theme.js               colours, sizes, price format
  src/context/AuthContext.js the logged-in user
  src/navigation/            RootNavigator.js: login screens, then the tabs of the user's role
  src/db/                    database.js (connection), schema.js (tables, triggers, views),
                             seed.js (demo data)
  src/services/              all the SQL and the rules (no SQL in the screens):
                             AuthService, PropertyService, ListingLifecycle, OfferService,
                             EnquiryService, AgentService, ViewingService, StatsService,
                             PostcodeService (API), EmailService, PhotoPicker
  src/screens/               15 screens (Login, Register, Browse, Property, Make an offer,
                             Book a viewing, Activity, My listings, Listing form, Offers,
                             Inbox, Agent dashboard, Agent properties, Review, Profile)
  src/components/            our own components (no UI kit, no template)
  src/assets/photos.js       demo photo sets
  tests/                     105 automatic checks on a real SQLite engine:  npm test
  scripts/                   export-sql.mjs (database.sql), download-photos.mjs
Every file starts with a comment saying what it does.
REFERENCES.md lists the documentation, services, libraries and tools used.


6. FEATURES PER ROLE
--------------------
Buyer:  browse with filters (price range, location, property type, sale/rent), sort,
        "Available only", large-photo view; favourites; questions (enquiries); several
        offers; rental applications (move-in date + notes); withdraw; book and cancel
        viewings; Activity = own history.
Seller: create / edit / publish / unpublish / delete listings (photo from the phone);
        "Waiting for you"; accept or reject offers and applications (accepting one rejects
        the others and sets Under offer); mark Sold / Rented; "Deal fell through";
        Inbox for offers and applications received, viewings and questions.
Agent:  dashboard with a to-do list and the three statistics of the brief (active listings
        per user, average price, offers per property); all properties with filters; take on
        or hand back a property; approve drafts or send them back with a reason; change
        status; decide on offers; list a property for a seller; Inbox.
All:    status steps and status history on every property, profile (photo, details,
        password, delete account).


7. EXTENSIONS
-------------
- Reading from an API: postcodes.io checks the postcode on the listing form (and fills in
  the city) and shows the area of a property. Needs the internet; the app shows a message
  if it is offline.
- E-mail: the app opens the phone's mail app with the message ready (contact a seller, or
  alert the buyer that an offer was accepted). Because the demo accounts have made-up
  addresses, every e-mail goes to the demo inbox set in src/config.js
  (DEMO_EMAIL_RECIPIENT); set it to null to use each person's real address.
  A mail account must be set up in the phone's mail app.
- Images from the database: profile photos and listing photos (see section 4).
- Scheduling of viewings: the buyer picks a day and a time; the seller or agent confirms,
  declines or marks it done; the same slot cannot be booked twice.
