// Shared by all roles: account details (edit), password, log out, delete account,
// and the "Reset demo data" button.

import { useState } from 'react';
import { Alert } from 'react-native';
import PrimaryButton from '../components/PrimaryButton';
import TextField from '../components/TextField';
import { ErrorText, KeyValue, Muted, Screen, Section, Title } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { getDatabaseInfo, resetDemoData } from '../db/database';
import { changePassword, deleteAccount, updateProfile } from '../services/AuthService';
import { capitalise } from '../theme';

export default function ProfileScreen() {
  const { user, logout, updateUser } = useAuth();
  const [mode, setMode] = useState(null); // null | 'edit' | 'password' | 'delete'
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  function open(next) {
    setError('');
    setMessage('');
    setForm(next === 'edit' ? { fullName: user.fullName, phone: user.phone || '' } : {});
    setMode(next);
  }

  async function run(action, done) {
    setError('');
    setBusy(true);
    try {
      await action();
      setMode(null);
      if (done) setMessage(done);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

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
          } catch (e) {
            setError(e.message);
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
      <KeyValue label="Phone" value={user.phone || '–'} />
      {message ? <Muted>{message}</Muted> : null}

      {mode === 'edit' ? (
        <Section title="Edit details">
          <TextField label="Full name" value={form.fullName} onChangeText={set('fullName')} />
          <TextField label="Phone (optional)" value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" />
          <ErrorText>{error}</ErrorText>
          <PrimaryButton title="Save" loading={busy}
            onPress={() => run(async () => updateUser(await updateProfile(user.id, form)), 'Details saved.')} />
          <PrimaryButton title="Cancel" variant="outline" onPress={() => setMode(null)} />
        </Section>
      ) : null}

      {mode === 'password' ? (
        <Section title="Change password">
          <TextField label="Current password" value={form.current} onChangeText={set('current')} secureTextEntry />
          <TextField label="New password (6 characters or more)" value={form.next} onChangeText={set('next')} secureTextEntry />
          <TextField label="Confirm new password" value={form.confirm} onChangeText={set('confirm')} secureTextEntry />
          <ErrorText>{error}</ErrorText>
          <PrimaryButton title="Change password" loading={busy}
            onPress={() => run(() => changePassword(user.id, form.current, form.next, form.confirm), 'Password changed.')} />
          <PrimaryButton title="Cancel" variant="outline" onPress={() => setMode(null)} />
        </Section>
      ) : null}

      {mode === 'delete' ? (
        <Section title="Delete account">
          <Muted>
            {user.role === 'seller'
              ? 'Your listings and everything linked to them will be deleted.'
              : 'Your offers, applications, questions, viewings and favourites will be deleted.'} This cannot be undone.
          </Muted>
          <TextField label="Password" value={form.password} onChangeText={set('password')} secureTextEntry />
          <ErrorText>{error}</ErrorText>
          <PrimaryButton title="Delete my account" loading={busy}
            onPress={() => run(async () => { await deleteAccount(user.id, form.password); logout(); })} />
          <PrimaryButton title="Cancel" variant="outline" onPress={() => setMode(null)} />
        </Section>
      ) : null}

      {!mode ? (
        <>
          <PrimaryButton title="Edit details" variant="outline" onPress={() => open('edit')} />
          <PrimaryButton title="Change password" variant="outline" onPress={() => open('password')} />
          <PrimaryButton title="Log out" onPress={logout} />
          <ErrorText>{error}</ErrorText>
          <Section title="Database">
            <Muted>Every change is saved in the phone database (cityestate.db) and kept when the app is closed.</Muted>
            <PrimaryButton title="Reset demo data" variant="outline" onPress={confirmReset} loading={busy} />
            <PrimaryButton title="Delete account" variant="outline" onPress={() => open('delete')} />
          </Section>
        </>
      ) : null}
    </Screen>
  );
}
