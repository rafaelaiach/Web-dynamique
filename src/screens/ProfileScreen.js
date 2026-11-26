// Shared by all roles: who is logged in, and the log-out button.

import { useState } from 'react';
import { Alert } from 'react-native';
import PrimaryButton from '../components/PrimaryButton';
import { KeyValue, Muted, Screen, Section, Title } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { getDatabaseInfo, resetDemoData } from '../db/database';
import { capitalise } from '../theme';

export default function ProfileScreen() {
  const { user, logout } = useAuth();
  const [busy, setBusy] = useState(false);

  // Puts the database back to the demo data (every change is lost), then logs out.
  function confirmReset() {
    Alert.alert('Reset demo data?', 'All listings, offers and messages go back to the demo data. You will be logged out.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reset', style: 'destructive', onPress: async () => {
          setBusy(true);
          try {
            await resetDemoData();
            const info = await getDatabaseInfo();
            Alert.alert('Done', `${info.properties} properties, ${info.users} users.`);
            logout();
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  }

  return (
    <Screen>
      <Title>{user.fullName}</Title>
      <KeyValue label="Account" value={capitalise(user.role)} />
      <KeyValue label="Email" value={user.email} />
      {user.phone ? <KeyValue label="Phone" value={user.phone} /> : null}
      <PrimaryButton title="Log out" variant="outline" onPress={logout} />
      <Section title="Database">
        <Muted>Every change is saved in the phone's database (cityestate.db) and kept when the app is closed.</Muted>
        <PrimaryButton title="Reset demo data" variant="outline" onPress={confirmReset} loading={busy} />
      </Section>
    </Screen>
  );
}
