// Seller (or managing agent): create a new listing, or edit an existing one.
// An agent creating a listing chooses the seller it is for.
// From Under Offer on, price / type / location are shown as locked (read-only). The photo can always change.

import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { isOwnPhoto, PHOTO_SETS, mainPhoto } from '../assets/photos';
import Chip from '../components/Chip';
import PrimaryButton from '../components/PrimaryButton';
import PropertyPhoto from '../components/PropertyPhoto';
import StatusSteps from '../components/StatusSteps';
import TextField from '../components/TextField';
import { ErrorText, Muted, P, Row, Screen } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { isFieldLocked } from '../services/ListingLifecycle';
import {
  createListing, getPropertyById, getSellers, setListingPhoto, updateListing, validateListing,
} from '../services/PropertyService';
import { pickPhoto } from '../services/PhotoPicker';
import { describeArea, lookupPostcode } from '../services/PostcodeService';
import { capitalise, formatPrice, PROPERTY_TYPES, statusLabel } from '../theme';

const EMPTY = {
  title: '', description: '', price: '', listing_type: 'sale', property_type: 'house',
  address_line: '', city: '', postcode: '', bedrooms: '1', bathrooms: '1',
};

const LABELS = {
  price: 'Price', listing_type: 'Type', property_type: 'Property type',
  address_line: 'Address', city: 'City', postcode: 'Postcode',
  title: 'Title', bedrooms: 'Bedrooms', bathrooms: 'Bathrooms', seller_id: 'Seller',
};

export default function EditListingScreen({ route, navigation }) {
  const id = route.params?.id;
  const { user } = useAuth();
  const [values, setValues] = useState(EMPTY);
  const [status, setStatus] = useState('draft');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(!!id);
  const [saving, setSaving] = useState(false);
  const [photo, setPhoto] = useState('placeholder');
  const [initialPhoto, setInitialPhoto] = useState('placeholder');
  const [sellers, setSellers] = useState([]);
  const [area, setArea] = useState(''); // result of the postcode check
  const [checking, setChecking] = useState(false);
  const [sellerId, setSellerId] = useState(null);
  const forSeller = !id && user.role === 'agent';

  useEffect(() => {
    navigation.setOptions({ title: id ? 'Edit listing' : 'New listing' });
    if (!id) {
      if (forSeller) getSellers().then(setSellers).catch((e) => setFormError(e.message));
      return;
    }
    (async () => {
      try {
        const p = await getPropertyById(id);
        if (p) {
          setStatus(p.status);
          setValues(Object.fromEntries(Object.keys(EMPTY).map((k) => [k, p[k] == null ? '' : String(p[k])])));
          setPhoto(p.image || 'placeholder');
          setInitialPhoto(p.image || 'placeholder');
        } else {
          setFormError('This property no longer exists.');
        }
      } catch (e) {
        setFormError(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [id, navigation, forSeller]);

  const set = (field) => (text) => {
    setValues((v) => ({ ...v, [field]: text }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };
  const locked = (field) => isFieldLocked(status, field);

  // Reads the postcodes.io API: confirms the postcode and fills in the city if it is empty.
  async function checkPostcode() {
    setChecking(true);
    setArea('');
    try {
      const info = await lookupPostcode(values.postcode);
      if (!info.found) {
        setArea('This postcode was not found in the UK register.');
      } else {
        setArea(`${info.exact ? 'Postcode found' : `Area ${info.postcode} found`}: ${describeArea(info)}`);
        if (info.exact) setValues((v) => ({ ...v, postcode: info.postcode, city: v.city.trim() ? v.city : info.district || v.city }));
      }
    } catch (e) {
      setArea(e.message);
    } finally {
      setChecking(false);
    }
  }

  async function choosePhoto() {
    setFormError('');
    try {
      const picked = await pickPhoto();
      if (picked) setPhoto(picked);
    } catch (e) {
      setFormError(e.message);
    }
  }

  async function save() {
    setFormError('');
    let toSave = values;
    // City left empty but a postcode typed: fill the city from the postcode API before checking.
    if (!values.city.trim() && values.postcode.trim() && !locked('city')) {
      try {
        const info = await lookupPostcode(values.postcode);
        if (info.found && info.district) {
          toSave = { ...values, city: info.district, postcode: info.exact ? info.postcode : values.postcode };
          setValues(toSave);
          setArea(`${info.exact ? 'Postcode found' : `Area ${info.postcode} found`}: ${describeArea(info)}`);
        }
      } catch {
        // Offline: the city must then be typed by hand (the check below says so).
      }
    }
    const e = validateListing(toSave);
    setErrors(e);
    if (Object.keys(e).length) {
      // Say which fields, so the message is useful even when they are off screen.
      const names = Object.keys(e).map((k) => LABELS[k] || k.replace('_', ' ')).join(', ');
      setFormError(`Not saved yet. Please fix: ${names}.`);
      return;
    }
    setSaving(true);
    try {
      if (id) {
        // Only send fields that can still be changed at this status.
        await updateListing(user, id, Object.fromEntries(Object.entries(toSave).filter(([k]) => !locked(k))));
        if (photo !== initialPhoto) await setListingPhoto(user, id, photo);
        navigation.goBack();
      } else {
        if (forSeller && !sellerId) { setErrors({ seller_id: 'Choose the seller' }); throw new Error('Choose the seller this listing is for.'); }
        const newId = await createListing(user, { ...toSave, photo, seller_id: sellerId });
        navigation.replace('PropertyDetail', { id: newId });
      }
    } catch (err) {
      if (err.errors) setErrors(err.errors);
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <Screen><Muted>Loading…</Muted></Screen>;

  const lockedField = (field, display) => (
    <View key={field}>
      <Muted>{LABELS[field]} (locked)</Muted>
      <P>{display}</P>
    </View>
  );

  return (
    <Screen>
      {id ? <StatusSteps status={status} listingType={values.listing_type} /> : (
        <Muted>Step 1: save the listing as a draft. Step 2: publish it (or an agent approves it). Step 3: receive offers.</Muted>
      )}
      {status !== 'draft' && status !== 'active' ? (
        <Muted>This property is {statusLabel(status).toLowerCase()}. Price, type and location can no longer be changed.</Muted>
      ) : null}
      <ErrorText>{formError}</ErrorText>

      {forSeller ? (
        <View style={{ gap: 4 }}>
          <Muted>Seller (you list it on their behalf)</Muted>
          <Row>
            {sellers.map((s) => (
              <Chip key={s.id} label={s.full_name} selected={sellerId === s.id} onPress={() => { setSellerId(s.id); setErrors((e) => ({ ...e, seller_id: undefined })); }} />
            ))}
          </Row>
          <ErrorText>{errors.seller_id}</ErrorText>
        </View>
      ) : null}

      <TextField label="Title" value={values.title} onChangeText={set('title')} error={errors.title} />
      <TextField label="Description" value={values.description} onChangeText={set('description')} multiline />

      {locked('listing_type') ? lockedField('listing_type', values.listing_type === 'sale' ? 'For sale' : 'To rent') : (
        <View style={{ gap: 4 }}>
          <Muted>Type</Muted>
          <Row>
            <Chip label="For sale" selected={values.listing_type === 'sale'} onPress={() => set('listing_type')('sale')} />
            <Chip label="To rent" selected={values.listing_type === 'rent'} onPress={() => set('listing_type')('rent')} />
          </Row>
          <ErrorText>{errors.listing_type}</ErrorText>
        </View>
      )}

      {locked('price') ? lockedField('price', formatPrice(Number(values.price), values.listing_type)) : (
        <TextField label={values.listing_type === 'rent' ? 'Rent per month (£)' : 'Price (£)'} value={values.price}
          onChangeText={(t) => set('price')(t.replace(/[^0-9.]/g, ''))} error={errors.price} keyboardType="numeric" />
      )}

      {locked('property_type') ? lockedField('property_type', capitalise(values.property_type)) : (
        <View style={{ gap: 4 }}>
          <Muted>Property type</Muted>
          <Row>
            {PROPERTY_TYPES.map((t) => (
              <Chip key={t} label={capitalise(t)} selected={values.property_type === t} onPress={() => set('property_type')(t)} />
            ))}
          </Row>
          <ErrorText>{errors.property_type}</ErrorText>
        </View>
      )}

      {['address_line', 'city', 'postcode'].map((f) => (locked(f) ? lockedField(f, values[f]) : (
        <TextField key={f} label={LABELS[f]} value={values[f]} onChangeText={set(f)} error={errors[f]}
          autoCapitalize={f === 'postcode' ? 'characters' : 'words'} />
      )))}

      {!locked('postcode') ? (
        <View style={{ gap: 4 }}>
          <PrimaryButton title="Check postcode online" variant="outline" onPress={checkPostcode} loading={checking}
            disabled={!values.postcode.trim()} />
          {area ? <Muted>{area}</Muted> : null}
        </View>
      ) : null}

      <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
        <TextField label="Bedrooms" value={values.bedrooms} onChangeText={set('bedrooms')} error={errors.bedrooms}
          keyboardType="number-pad" style={{ flex: 1 }} />
        <TextField label="Bathrooms" value={values.bathrooms} onChangeText={set('bathrooms')} error={errors.bathrooms}
          keyboardType="number-pad" style={{ flex: 1 }} />
      </Row>

      <View style={{ gap: 4 }}>
        <Muted>Photo: choose one from your phone (it is saved in the database) or use a demo photo set</Muted>
        <Row>
          <Chip label={isOwnPhoto(photo) ? 'My photo ✓' : 'From my phone'} selected={isOwnPhoto(photo)} onPress={choosePhoto} />
          <Chip label="No photo" selected={photo === 'placeholder'} onPress={() => setPhoto('placeholder')} />
          {PHOTO_SETS.map((k, i) => <Chip key={k} label={`Set ${i + 1}`} selected={photo === k} onPress={() => setPhoto(k)} />)}
        </Row>
        <PropertyPhoto photo={mainPhoto(photo)} style={{ width: 160, height: 110 }} />
      </View>
      {/* The error is repeated next to the button, where the user is looking. */}
      <ErrorText>{formError}</ErrorText>
      <PrimaryButton title={id ? 'Save changes' : 'Save as draft'} onPress={save} loading={saving} />
      <PrimaryButton title="Cancel" variant="outline" onPress={() => navigation.goBack()} />
    </Screen>
  );
}
