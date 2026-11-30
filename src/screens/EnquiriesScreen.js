// Seller and agent inbox: viewing requests (confirm, decline, mark done) and questions from buyers (reply, close).

import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import EmptyState from '../components/EmptyState';
import PrimaryButton from '../components/PrimaryButton';
import TextField from '../components/TextField';
import { ErrorText, Item, Muted, P, Row, Screen, Section } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { closeEnquiry, getEnquiriesForStaff, replyEnquiry } from '../services/EnquiryService';
import { getViewingsForStaff, updateViewing } from '../services/ViewingService';
import { capitalise } from '../theme';

export default function EnquiriesScreen() {
  const { user } = useAuth();
  const [items, setItems] = useState(null);
  const [viewings, setViewings] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [q, v] = await Promise.all([getEnquiriesForStaff(user), getViewingsForStaff(user)]);
      setItems(q);
      setViewings(v);
    } catch (e) {
      setError(e.message);
    }
  }, [user]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function run(action) {
    setError('');
    try { await action(); await load(); } catch (e) { setError(e.message); }
  }

  if (!items) return <Screen><ErrorText>{error}</ErrorText>{error ? null : <Muted>Loading…</Muted>}</Screen>;
  const openCount = items.filter((e) => e.status === 'open').length;

  return (
    <Screen onRefresh={load}>
      <ErrorText>{error}</ErrorText>
      <Section title={`Viewings (${viewings.filter((v) => v.status === 'requested').length} to confirm)`}>
        {viewings.map((v) => (
          <Item key={v.id}>
            <P>{v.property_title}: {v.scheduled_at}</P>
            <Muted>{v.buyer_name} ({v.buyer_email}) · {capitalise(v.status)}</Muted>
            {v.status === 'requested' ? (
              <Row style={{ flexWrap: 'nowrap' }}>
                <PrimaryButton title="Confirm" style={{ flex: 1 }} onPress={() => run(() => updateViewing(v.id, user, 'confirm'))} />
                <PrimaryButton title="Decline" variant="outline" style={{ flex: 1 }} onPress={() => run(() => updateViewing(v.id, user, 'decline'))} />
              </Row>
            ) : null}
            {v.status === 'confirmed' ? (
              <Row style={{ flexWrap: 'nowrap' }}>
                <PrimaryButton title="Mark as done" style={{ flex: 1 }} onPress={() => run(() => updateViewing(v.id, user, 'complete'))} />
                <PrimaryButton title="Cancel" variant="outline" style={{ flex: 1 }} onPress={() => run(() => updateViewing(v.id, user, 'decline'))} />
              </Row>
            ) : null}
          </Item>
        ))}
        {!viewings.length ? <EmptyState title="No viewing requests yet." /> : null}
      </Section>

      <Section title={`Questions (${openCount} waiting for an answer)`}>
      {items.map((e) => (
        <Item key={e.id}>
          <P>{e.property_title}</P>
          <P>“{e.message}”</P>
          <Muted>{e.buyer_name}, {e.created_at.slice(0, 16)} · {capitalise(e.status)}</Muted>
          {e.reply ? <P>Answer ({e.replied_by_name}): {e.reply}</P> : null}
          {e.status !== 'closed' ? (
            <>
              <TextField value={drafts[e.id] || ''} placeholder={e.reply ? 'Change the answer' : 'Write an answer'} multiline
                onChangeText={(t) => setDrafts((d) => ({ ...d, [e.id]: t }))} />
              <Row style={{ flexWrap: 'nowrap' }}>
                <PrimaryButton title="Send answer" style={{ flex: 1 }}
                  onPress={() => run(async () => { await replyEnquiry(e.id, user, drafts[e.id]); setDrafts((d) => ({ ...d, [e.id]: '' })); })} />
                <PrimaryButton title="Close" variant="outline" style={{ flex: 1 }} onPress={() => run(() => closeEnquiry(e.id, user))} />
              </Row>
            </>
          ) : null}
        </Item>
      ))}
      {!items.length ? <EmptyState title="No questions yet." message="Questions from buyers will appear here." /> : null}
      </Section>
    </Screen>
  );
}
