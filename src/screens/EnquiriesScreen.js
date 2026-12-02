// Seller and agent inbox: offers and rental applications received (accept, reject, open),
// viewing requests (confirm, decline, mark done) and questions from buyers (reply, close).

import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import EmptyState from '../components/EmptyState';
import PrimaryButton from '../components/PrimaryButton';
import TextField from '../components/TextField';
import { confirmAction, ErrorText, Item, Muted, P, Row, Screen, Section } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { closeEnquiry, getEnquiriesForStaff, replyEnquiry } from '../services/EnquiryService';
import {
  acceptApplication, acceptOffer, getOffersForStaff, rejectApplication, rejectOffer,
} from '../services/OfferService';
import { getViewingsForStaff, updateViewing } from '../services/ViewingService';
import { capitalise, formatPrice } from '../theme';

export default function EnquiriesScreen({ navigation }) {
  const { user } = useAuth();
  const [items, setItems] = useState(null);
  const [viewings, setViewings] = useState([]);
  const [offers, setOffers] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [q, v, o] = await Promise.all([getEnquiriesForStaff(user), getViewingsForStaff(user), getOffersForStaff(user)]);
      setItems(q);
      setViewings(v);
      setOffers(o);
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
      <Section title={`Offers and applications (${offers.filter((o) => o.status === 'pending').length} to decide)`}>
        {offers.map((o) => {
          const isOffer = o.kind === 'offer';
          const what = isOffer ? formatPrice(o.amount, 'sale') : `move in ${o.move_in_date}`;
          return (
            <Item key={`${o.kind}-${o.id}`}>
              <P onPress={() => navigation.navigate('ReviewOffers', { id: o.property_id })}>{o.title}: {what}</P>
              <Muted>
                {isOffer ? 'Offer' : 'Rental application'} from {o.buyer_name} ({o.buyer_email}) · {capitalise(o.status)}
              </Muted>
              {o.text ? <P>“{o.text}”</P> : null}
              {o.status === 'pending' && o.property_status === 'active' ? (
                <Row style={{ flexWrap: 'nowrap' }}>
                  <PrimaryButton title="Accept" style={{ flex: 1 }}
                    onPress={() => confirmAction(`Accept this ${isOffer ? 'offer' : 'application'}?`,
                      `All other pending ${isOffer ? 'offers' : 'applications'} for ${o.title} will be rejected and the property will go Under offer.`,
                      'Accept', () => run(() => (isOffer ? acceptOffer : acceptApplication)(o.id, user)))} />
                  <PrimaryButton title="Reject" variant="outline" style={{ flex: 1 }}
                    onPress={() => run(() => (isOffer ? rejectOffer : rejectApplication)(o.id, user))} />
                </Row>
              ) : null}
            </Item>
          );
        })}
        {!offers.length ? <EmptyState title="No offers yet." message="Offers and rental applications from buyers will appear here." /> : null}
      </Section>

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
