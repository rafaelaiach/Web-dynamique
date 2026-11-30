// Lets the user choose a picture from the phone's photo library and returns it as a data URI
// (text), ready to be saved in the SQLite database. Uses expo-image-picker (part of the Expo SDK).

import * as ImagePicker from 'expo-image-picker';

/** Returns the data URI of the chosen picture, or null if the user cancelled. */
export async function pickPhoto({ square = false } = {}) {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true, // lets the user crop, which also keeps the picture small
    aspect: square ? [1, 1] : [4, 3],
    quality: 0.3, // strong compression: the picture is stored in the database
    base64: true,
  });
  if (result.canceled || !result.assets || !result.assets.length) return null;
  const asset = result.assets[0];
  if (!asset.base64) throw new Error('This photo could not be read. Try another one.');
  // With base64: true the picker always returns JPEG data.
  return `data:image/jpeg;base64,${asset.base64}`;
}
