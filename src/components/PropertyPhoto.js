// PropertyPhoto: shows a property photo from the web, the app or the database.

import { useState } from 'react';
import { Image } from 'react-native';
import NoImage from './NoImage';

/**
 * Shows a property photo, or the "No image" box if there is none or it fails to load.
 * The photo is a web address, a file bundled with the app, or a data URI read from the database.
 * contain = show the whole picture (full-screen viewer) instead of filling the frame.
 */
export default function PropertyPhoto({ photo, style, contain }) {
  const [failed, setFailed] = useState(false);
  if (!photo || failed) return <NoImage style={style} />;
  return (
    <Image
      source={photo.source || { uri: photo.uri }}
      style={[{ backgroundColor: '#CCCCCC' }, style]}
      resizeMode={contain ? 'contain' : 'cover'}
      onError={() => setFailed(true)}
    />
  );
}
