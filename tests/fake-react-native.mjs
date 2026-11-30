// Minimal stand-in for react-native in the Node tests: records the links the app opens.
export const opened = [];
export const Linking = { openURL: async (url) => { opened.push(url); } };
