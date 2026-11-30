# References

Everything we used while building City Estate.

## Documentation

- Expo SDK 58 documentation: https://docs.expo.dev/versions/v58.0.0/
  - expo-sqlite (local database): https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/
  - expo-crypto (SHA-256 for passwords): https://docs.expo.dev/versions/v58.0.0/sdk/crypto/
  - expo-image-picker (choose a photo from the phone): https://docs.expo.dev/versions/v58.0.0/sdk/imagepicker/
- React Native documentation (core components, Linking, Modal, Switch, Image): https://reactnative.dev/docs/getting-started
- React documentation (hooks, context): https://react.dev/reference/react
- React Navigation 7 (stack and bottom tabs, authentication flow): https://reactnavigation.org/docs/getting-started
- SQLite documentation:
  - CREATE TRIGGER and RAISE(): https://www.sqlite.org/lang_createtrigger.html
  - Partial indexes (one accepted offer per property): https://www.sqlite.org/partialindex.html
  - Foreign keys and ON DELETE CASCADE: https://www.sqlite.org/foreignkeys.html
- Node.js test tools (node:assert, node:sqlite, module hooks) for `npm test`: https://nodejs.org/api/

## External services and data

- postcodes.io, free UK postcode API (Open Government Licence data): https://postcodes.io
- Unsplash, demo property photos under the Unsplash License (https://unsplash.com/license).
  The photographer of each photo is named in `src/assets/photos.js` and shown in the app.

## Libraries (all installed from npm, listed in package.json)

expo, react, react-native, expo-sqlite, expo-crypto, expo-image-picker, expo-status-bar,
@react-navigation/native, @react-navigation/native-stack, @react-navigation/bottom-tabs,
react-native-screens, react-native-safe-area-context.

No UI kit, theme or template is used: every screen is built from React Native core components
(View, Text, TextInput, Pressable, Image, ScrollView, Modal, Switch) and our own components in
`src/components/`.

## Tools

- Project created with `create-expo-app` (default Expo starter, then emptied).
- GitHub (repository and branches per week), Trello (planning), Expo Go (testing on the phone).
- Claude (Anthropic), AI assistant: used during development for code, tests and debugging.

## Course material

- "Real Estate Management Application - Project Specification" (project brief).
