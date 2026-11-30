// Seller (or managing agent): offers for a sale, or applications for a rental.
// Accepting one rejects the others and puts the property Under Offer.
// Once Under Offer: mark as Sold / Rented, or cancel the deal (back to Active).

import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import EmptyState from '../components/EmptyState';
import PrimaryButton from '../components/PrimaryButton';
import StatusSteps from '../components/StatusSteps';
import { confirmAction, ErrorText, Item, Muted, P, Row, Screen, Section, Title } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { sendEmail, templates } from '../services/EmailService';
import {
  acceptApplication, acceptOffer, cancelDeal, completeDeal, getDecisionsForProperty, rejectApplication, rejectOffer,
} from '../services/OfferService';
import { getPropertyById } from '../services/PropertyService';
import { capitalise, formatPrice } from '../theme';

export default function ReviewOffersScreen({ route }) {
  const { id } = route.params;
  const { user } = useAuth();
  const [property, setProperty] = useState(null);
  const [data, setData] = useState({ kind: 'offer', items: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [missing, setMissing] = useState(false);

  const load = useCallback(async () => {
    try {
      const p = await getPropertyById(id);
      if (!p) { setMissing(true); return; }
      setProperty(p);
      setData(await getDecisionsForProperty(id));
    } catch (e) {
      setError(e.message);
    }
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function run(action) {
    setError('');
    setBusy(true);
    try { await action(); await load(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  const isOffer = data.kind === 'offer';
  const noun = isOffer ? 'offer' : 'application';

  function confirmAccept(item) {
    const what = isOffer ? `the offer of ${formatPrice(item.amount, 'sale')}` : 'this application';
    confirmAction(`Accept ${what}?`, `All other pending ${noun}s will be rejected and the property will go Under Offer.`, 'Accept',
      () => run(() => (isOffer ? acceptOffer : acceptApplication)(item.id, user)));
  }

  if (missing) return <Screen><EmptyState title="Property not found." message="It may have been deleted." /></Screen>;
  if (!property) return <Screen><ErrorText>{error}</ErrorText>{error ? null : <Muted>Loading…</Muted>}</Screen>;
  const pending = data.items.filter((i) => i.status === 'pending').length;
  const accepted = data.items.find((i) => i.status === 'accepted');

  return (
    <Screen onRefresh={load}>
      <Title>{property.title}</Title>
      <StatusSteps status={property.status} listingType={property.listing_type} />
      <Muted>
        {formatPrice(property.price, property.listing_type)} · {data.items.length} {noun}{data.items.length === 1 ? '' : 's'}, {pending} pending
      </Muted>
      {property.status === 'under_offer' ? (
        <Section title="Deal in progress">
          <P>An {noun} has been accepted.</P>
          {accepted ? (
            <PrimaryButton title="Send e-mail alert to the buyer" variant="outline" disabled={busy}
              onPress={() => run(() => {
                const m = templates.decision(property, noun, 'accepted', accepted.buyer_name, user);
                return sendEmail(accepted.buyer_email, m.subject, m.body);
              })} />
          ) : null}
          <PrimaryButton title={isOffer ? 'Mark as sold' : 'Mark as rented'} disabled={busy}
            onPress={() => run(() => completeDeal(id, user))} />
          <PrimaryButton title="Deal fell through (back to Active)" variant="outline" disabled={busy}
            onPress={() => run(() => cancelDeal(id, user))} />
        </Section>
      ) : null}
      {property.status === 'draft' ? <Muted>Publish the listing to receive {noun}s.</Muted> : null}
      <ErrorText>{error}</ErrorText>

      <Section title={isOffer ? 'Offers' : 'Applications'}>
        {data.items.map((item) => (
          <Item key={item.id}>
            <P>{isOffer ? formatPrice(item.amount, 'sale') : `Move in ${item.move_in_date}`} · {capitalise(item.status)}</P>
            <Muted>{item.buyer_name} ({item.buyer_email}), {item.created_at.slice(0, 16)}</Muted>
            {isOffer && item.message ? <P>“{item.message}”</P> : null}
            {!isOffer && item.notes ? <P>Notes: {item.notes}</P> : null}
            {item.status === 'accepted' || item.status === 'rejected' ? (
              <Muted style={{ textDecorationLine: 'underline' }} onPress={() => run(() => {
                const m = templates.decision(property, noun, item.status, item.buyer_name, user);
                return sendEmail(item.buyer_email, m.subject, m.body);
              })}>Email the buyer about this decision</Muted>
            ) : null}
            {item.status === 'pending' && property.status === 'active' ? (
              <Row style={{ flexWrap: 'nowrap' }}>
                <PrimaryButton title="Accept" style={{ flex: 1 }} disabled={busy} onPress={() => confirmAccept(item)} />
                <PrimaryButton title="Reject" variant="outline" style={{ flex: 1 }} disabled={busy}
                  onPress={() => run(() => (isOffer ? rejectOffer : rejectApplication)(item.id, user))} />
              </Row>
            ) : null}
          </Item>
        ))}
        {!data.items.length ? <EmptyState title={`No ${noun}s yet.`} message="They will appear here when buyers send them." /> : null}
      </Section>
    </Screen>
  );
}
