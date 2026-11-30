// Full details of one property and its status history, with the actions of each role:
// buyer: favourite, make an offer / apply to rent, ask a question
// seller (owner): edit, publish / unpublish, review offers, delete
// agent: take on a property with no agent; if managing it: edit, change status, review offers, hand back
// Also: lifecycle steps, full-screen photo viewer, area read from the postcode API, contact by email.

import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { propertyPhotos } from '../assets/photos';
import Avatar from '../components/Avatar';
import EmptyState from '../components/EmptyState';
import PrimaryButton from '../components/PrimaryButton';
import PropertyPhoto from '../components/PropertyPhoto';
import StatusSteps from '../components/StatusSteps';
import TextField from '../components/TextField';
import { confirmAction, ErrorText, Item, KeyValue, Muted, P, Screen, Section, Title } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { agentChangeStatus, releaseProperty, takeOnProperty } from '../services/AgentService';
import { sendEmail, templates } from '../services/EmailService';
import { sendEnquiry } from '../services/EnquiryService';
import { canDelete, changeStatus } from '../services/ListingLifecycle';
import { describeArea, lookupPostcode } from '../services/PostcodeService';
import { deleteListing, getPropertyById, getPropertyContacts, isFavourite, toggleFavourite } from '../services/PropertyService';
import { capitalise, colors, formatPrice, spacing, statusLabel } from '../theme';

export default function PropertyDetailScreen({ route, navigation }) {
  const { id } = route.params;
  const { user } = useAuth();
  const [property, setProperty] = useState(null);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [question, setQuestion] = useState('');
  const [questionSent, setQuestionSent] = useState(false);
  const [contacts, setContacts] = useState([]);
  const [area, setArea] = useState('');
  const [viewer, setViewer] = useState(null); // photo shown full screen
  const { width, height } = useWindowDimensions();

  // Reload every time the screen comes back into view (e.g. after editing).
  const load = useCallback(async () => {
    try {
      const p = await getPropertyById(id);
      setProperty(p);
      if (p) setContacts(await getPropertyContacts(id));
      if (p && user.role === 'buyer') setSaved(await isFavourite(user.id, id));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [id, user]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Area information from the postcodes.io API. Optional: nothing is shown if it fails (e.g. offline).
  const postcode = property ? property.postcode : null;
  useEffect(() => {
    if (!postcode) return undefined;
    let cancelled = false;
    lookupPostcode(postcode)
      .then((info) => { if (!cancelled && info.found) setArea(describeArea(info)); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [postcode]);

  async function run(action) {
    setError('');
    try { await action(); await load(); } catch (e) { setError(e.message); }
  }

  async function ask() {
    setError('');
    try {
      await sendEnquiry(user, id, question);
      setQuestion('');
      setQuestionSent(true);
    } catch (e) { setError(e.message); }
  }

  function confirmDelete() {
    confirmAction('Delete this listing?', 'This cannot be undone.', 'Delete', async () => {
      try { await deleteListing(user, id); navigation.goBack(); } catch (e) { setError(e.message); }
    });
  }

  if (loading) return <Screen><Muted>Loading…</Muted></Screen>;
  if (!property && error) return <Screen><ErrorText>{error}</ErrorText></Screen>;
  if (!property) return <Screen><EmptyState title="Property not found." message="It may have been deleted." /></Screen>;

  const p = property;
  const isSale = p.listing_type === 'sale';
  const isBuyer = user.role === 'buyer';
  const isOwner = user.role === 'seller' && p.seller_id === user.id;
  const isAgentUser = user.role === 'agent';
  const isAgent = isAgentUser && p.agent_id === user.id;
  const done = p.status === 'sold' || p.status === 'rented';
  const noun = isSale ? 'offers' : 'applications';
  const photos = propertyPhotos(p.image);
  const credits = [...new Set(photos.map((ph) => ph.credit).filter(Boolean))];

  return (
    <Screen style={{ paddingTop: 0, paddingHorizontal: 0 }}>
      {/* Swipe left/right to see more photos */}
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
        {(photos.length ? photos : [null]).map((photo, i) => (
          <Pressable key={i} onPress={() => photo && setViewer(photo)} accessibilityLabel="Open the photo full screen">
            <PropertyPhoto photo={photo} style={[styles.image, { width }]} />
          </Pressable>
        ))}
      </ScrollView>

      <Screen.Body>
        {photos.length ? (
          <Muted>
            {photos.length > 1 ? `${photos.length} photos, swipe for more. ` : ''}Tap a photo to enlarge it.
            {credits.length ? ` Photos: ${credits.join(', ')} / Unsplash` : ' Photo saved in the database.'}
          </Muted>
        ) : null}
        <Title>{p.title}</Title>
        <P>{formatPrice(p.price, p.listing_type)}</P>
        <StatusSteps status={p.status} listingType={p.listing_type} />
        <Muted>{p.address_line}, {p.city} {p.postcode}</Muted>
        {area ? <Muted>Area: {area}</Muted> : null}
        <P>{p.description}</P>

        <Section title="Details">
          <KeyValue label="Type" value={isSale ? 'For sale' : 'To rent'} />
          <KeyValue label="Property" value={capitalise(p.property_type)} />
          <KeyValue label="Bedrooms" value={p.bedrooms} />
          <KeyValue label="Bathrooms" value={p.bathrooms} />
        </Section>

        <Section title="Contacts">
          {contacts.map((c) => (
            <View key={c.id} style={styles.contact}>
              <Avatar name={c.full_name} uri={c.avatar} size={44} />
              <View style={{ flex: 1 }}>
                <P>{c.full_name}</P>
                <Muted>{capitalise(c.role)}{c.phone ? ` · ${c.phone}` : ''}</Muted>
              </View>
              {c.id !== user.id ? (
                <Muted style={styles.link} onPress={() => run(() => {
                  const m = templates.enquiry(p, user);
                  return sendEmail(c.email, m.subject, m.body);
                })}>Email</Muted>
              ) : null}
            </View>
          ))}
          {!p.agent_id ? <Muted>No agent manages this property yet.</Muted> : null}
        </Section>

        {isBuyer ? (
          <Section title="Interested?">
            {p.status === 'active' ? (
              <PrimaryButton title={isSale ? 'Make an offer' : 'Apply to rent'}
                onPress={() => navigation.navigate('MakeOffer', { id: p.id })} />
            ) : <Muted>This property is {statusLabel(p.status).toLowerCase()}, so new {noun} are closed.</Muted>}
            {p.status === 'active' ? (
              <PrimaryButton title="Book a viewing" variant="outline" onPress={() => navigation.navigate('BookViewing', { id: p.id })} />
            ) : null}
            <PrimaryButton title={saved ? 'Saved (tap to remove)' : 'Save to favourites'} variant="outline"
              onPress={() => run(async () => setSaved(await toggleFavourite(user.id, p.id)))} />
            <TextField label="Ask a question" value={question} onChangeText={(t) => { setQuestion(t); setQuestionSent(false); }}
              multiline placeholder="e.g. Is parking included?" />
            <PrimaryButton title="Send question" variant="outline" onPress={ask} disabled={!question.trim()} />
            {questionSent ? <Muted>Question sent. The answer will appear in Activity.</Muted> : null}
          </Section>
        ) : null}

        {isOwner ? (
          <Section title="Manage listing">
            {!done ? <PrimaryButton title="Edit listing" onPress={() => navigation.navigate('EditListing', { id: p.id })} /> : null}
            {p.status === 'draft' ? (
              <PrimaryButton title="Publish" variant="outline" onPress={() => run(() => changeStatus(id, 'active', user.id, 'Published by seller'))} />
            ) : null}
            {p.status === 'active' ? (
              <PrimaryButton title="Unpublish (back to draft)" variant="outline"
                onPress={() => run(() => changeStatus(id, 'draft', user.id, 'Unpublished by seller'))} />
            ) : null}
            {p.status !== 'draft' ? (
              <PrimaryButton title={`Review ${noun} (${p.pending_offers} pending)`} variant="outline"
                onPress={() => navigation.navigate('ReviewOffers', { id: p.id })} />
            ) : null}
            {canDelete(p.status) ? <PrimaryButton title="Delete listing" variant="outline" onPress={confirmDelete} /> : null}
            {p.status === 'under_offer' ? <Muted>Price, type and location are locked while under offer.</Muted> : null}
          </Section>
        ) : null}

        {isAgentUser && !p.agent_id ? (
          <Section title="Agent">
            <PrimaryButton title="Manage this property" onPress={() => run(() => takeOnProperty(id, user))} />
          </Section>
        ) : null}
        {isAgentUser && p.agent_id && !isAgent ? <Muted>Managed by another agent ({p.agent_name}).</Muted> : null}

        {isAgent ? (
          <Section title="Agent (you manage this property)">
            {!done ? <PrimaryButton title="Edit listing" onPress={() => navigation.navigate('EditListing', { id: p.id })} /> : null}
            {p.status === 'draft' ? (
              <PrimaryButton title="Review this draft" onPress={() => navigation.navigate('Main', { screen: 'Review' })} />
            ) : null}
            {p.status === 'active' ? (
              <PrimaryButton title="Take off the market (back to draft)" variant="outline"
                onPress={() => run(() => agentChangeStatus(id, user, 'draft'))} />
            ) : null}
            {p.status !== 'draft' ? (
              <PrimaryButton title={`Review ${noun} (${p.pending_offers} pending)`} variant="outline"
                onPress={() => navigation.navigate('ReviewOffers', { id: p.id })} />
            ) : null}
            {p.status !== 'under_offer' ? (
              <PrimaryButton title="Stop managing" variant="outline" onPress={() => run(() => releaseProperty(id, user))} />
            ) : null}
          </Section>
        ) : null}

        <ErrorText>{error}</ErrorText>

        <Section title="Status history">
          {p.history.map((h) => (
            <Item key={h.id}>
              <P>{h.from_status && h.from_status !== h.to_status ? `${statusLabel(h.from_status)} → ` : ''}{statusLabel(h.to_status)}</P>
              {h.note ? <Muted>{h.note}</Muted> : null}
              <Muted>{h.changed_by_name}, {h.changed_at.slice(0, 16)}</Muted>
            </Item>
          ))}
        </Section>
      </Screen.Body>

      {/* Full-screen photo: tap anywhere to close */}
      <Modal visible={!!viewer} transparent animationType="fade" onRequestClose={() => setViewer(null)}>
        <Pressable style={styles.viewer} onPress={() => setViewer(null)} accessibilityLabel="Close the photo">
          {viewer ? <PropertyPhoto photo={viewer} style={{ width, height: height * 0.6 }} contain /> : null}
          <Muted style={{ color: colors.background }}>Tap to close</Muted>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  image: { height: 240, marginBottom: spacing.xs },
  contact: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs },
  link: { textDecorationLine: 'underline', fontSize: 15, color: colors.text },
  viewer: { flex: 1, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
});
