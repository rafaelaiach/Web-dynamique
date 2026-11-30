// Shared by all roles: account details (edit), password, log out, delete account,
// and the "Reset demo data" button.

import { useState } from 'react';
import { View } from 'react-native';
import Avatar from '../components/Avatar';
import PrimaryButton from '../components/PrimaryButton';
import TextField from '../components/TextField';
import { confirmAction, ErrorText, KeyValue, Muted, notify, Row, Screen, Section, Title } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { getDatabaseInfo, resetDemoData } from '../db/database';
import { changePassword, deleteAccount, setAvatar, updateProfile } from '../services/AuthService';
import { pickPhoto } from '../services/PhotoPicker';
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

  // Profile photo: chosen from the phone, saved in the users table.
  async function saveAvatar(dataUri, done) {
    setError('');
    try {
      updateUser(await setAvatar(user.id, dataUri));
      setMessage(done);
    } catch (e) {
      setError(e.message);
    }
  }
  async function changePhoto() {
    setError('');
    try {
      const picked = await pickPhoto({ square: true });
      if (picked) await saveAvatar(picked, 'Photo saved in the database.');
    } catch (e) {
      setError(e.message);
    }
  }

  // Puts the database back to the demo data (every change is lost), then logs out.
  function confirmReset() {
    confirmAction('Reset demo data?', 'All listings, offers and messages go back to the demo data. You will be logged out.', 'Reset', async () => {
      setBusy(true);
      try {
        await resetDemoData();
        const info = await getDatabaseInfo();
        notify('Done', `${info.properties} properties, ${info.users} users.`);
        logout();
      } catch (e) {
        setError(e.message);
      } finally {
        setBusy(false);
      }
    });
  }

  return (
    <Screen>
      <Row style={{ flexWrap: 'nowrap', gap: 16 }}>
        <Avatar name={user.fullName} uri={user.avatar} size={72} />
        <View style={{ flex: 1, gap: 4 }}>
          <Title>{user.fullName}</Title>
          <Row>
            <Muted style={{ textDecorationLine: 'underline' }} onPress={changePhoto}>{user.avatar ? 'Change photo' : 'Add a photo'}</Muted>
            {user.avatar ? (
              <Muted style={{ textDecorationLine: 'underline' }} onPress={() => saveAvatar(null, 'Photo removed.')}>Remove</Muted>
            ) : null}
          </Row>
        </View>
      </Row>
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
