// Buyer home: browse Active / Under Offer properties from the database,
// filtered by sale vs rent, location, property type and price range, and sorted.

import { useCallback, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Chip from '../components/Chip';
import EmptyState from '../components/EmptyState';
import PropertyCard from '../components/PropertyCard';
import TextField from '../components/TextField';
import { ErrorText, Muted, P, Row, Screen } from '../components/ui';
import { searchProperties, SORT_OPTIONS } from '../services/PropertyService';
import { capitalise, colors, PROPERTY_TYPES } from '../theme';

const LISTING_TYPES = [
  { value: null, label: 'All' },
  { value: 'sale', label: 'For sale' },
  { value: 'rent', label: 'To rent' },
];

export default function HomeScreen({ navigation }) {
  const [listingType, setListingType] = useState(null);
  const [propertyType, setPropertyType] = useState(null);
  const [city, setCity] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState('newest');
  const [showMore, setShowMore] = useState(false);
  const [view, setView] = useState('list'); // 'list' = small photo rows, 'cards' = large photos
  const [availableOnly, setAvailableOnly] = useState(false);
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setProperties(await searchProperties({ listingType, propertyType, city, minPrice, maxPrice, sort }));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [listingType, propertyType, city, minPrice, maxPrice, sort]);

  // Reload whenever a filter changes or the screen comes back into view.
  useFocusEffect(useCallback(() => { load(); }, [load]));

  // "Available only" hides the properties that are already under offer.
  const shown = availableOnly ? properties.filter((p) => p.status === 'active') : properties;

  const onlyDigits = (setter) => (text) => setter(text.replace(/[^0-9]/g, ''));

  return (
    <Screen onRefresh={load}>
      <TextField value={city} onChangeText={setCity} placeholder="City or postcode" autoCorrect={false} />
      <Row>
        {LISTING_TYPES.map((t) => (
          <Chip key={t.label} label={t.label} selected={listingType === t.value} onPress={() => setListingType(t.value)} />
        ))}
      </Row>
      <Pressable onPress={() => setShowMore((v) => !v)}>
        <P style={{ textDecorationLine: 'underline' }}>{showMore ? 'Hide filters' : 'More filters'}</P>
      </Pressable>
      {showMore ? (
        <>
          <Row>
            <Chip label="Any type" selected={!propertyType} onPress={() => setPropertyType(null)} />
            {PROPERTY_TYPES.map((t) => (
              <Chip key={t} label={capitalise(t)} selected={propertyType === t} onPress={() => setPropertyType(t)} />
            ))}
          </Row>
          <Row>
            {SORT_OPTIONS.map((o) => <Chip key={o.value} label={o.label} selected={sort === o.value} onPress={() => setSort(o.value)} />)}
          </Row>
          <Row style={{ flexWrap: 'nowrap' }}>
            <TextField style={{ flex: 1 }} label="Min price (£)" value={minPrice} onChangeText={onlyDigits(setMinPrice)} keyboardType="number-pad" />
            <TextField style={{ flex: 1 }} label="Max price (£)" value={maxPrice} onChangeText={onlyDigits(setMaxPrice)} keyboardType="number-pad" />
          </Row>
        </>
      ) : null}

      <Row style={{ justifyContent: 'space-between' }}>
        <Row>
          <Chip label="List" selected={view === 'list'} onPress={() => setView('list')} />
          <Chip label="Large photos" selected={view === 'cards'} onPress={() => setView('cards')} />
        </Row>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Muted>Available only</Muted>
          <Switch value={availableOnly} onValueChange={setAvailableOnly}
            trackColor={{ false: colors.faint, true: colors.text }} thumbColor={colors.background} ios_backgroundColor={colors.faint} />
        </View>
      </Row>

      <Muted>{loading ? 'Loading…' : `${shown.length} ${shown.length === 1 ? 'property' : 'properties'}`}</Muted>
      <ErrorText>{error ? `Could not load properties: ${error}` : ''}</ErrorText>
      {shown.map((p) => (
        <PropertyCard key={p.id} property={p} large={view === 'cards'} onPress={() => navigation.navigate('PropertyDetail', { id: p.id })} />
      ))}
      {!loading && !shown.length ? <EmptyState title="No properties match." message="Try another city or remove a filter." /> : null}
    </Screen>
  );
}
