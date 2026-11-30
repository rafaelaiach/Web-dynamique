// Agent: every property in the app, not only the ones they manage.
// Filter by who manages it and by status; open one to take it on, edit it or change its status.
// "+ New listing" creates a listing on behalf of a seller.

import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import Chip from '../components/Chip';
import EmptyState from '../components/EmptyState';
import PrimaryButton from '../components/PrimaryButton';
import PropertyCard from '../components/PropertyCard';
import TextField from '../components/TextField';
import { ErrorText, Muted, Row, Screen } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { getAllPropertiesForAgent } from '../services/AgentService';
import { STATUS_LABELS } from '../theme';

const SCOPES = [
  { value: 'all', label: 'All' },
  { value: 'mine', label: 'Managed by me' },
  { value: 'unassigned', label: 'No agent' },
];

export default function AgentPropertiesScreen({ navigation }) {
  const { user } = useAuth();
  const [scope, setScope] = useState('all');
  const [status, setStatus] = useState(null);
  const [search, setSearch] = useState('');
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setError('');
      setItems(await getAllPropertiesForAgent(user, { scope, status, search }));
    } catch (e) {
      setError(e.message);
    }
  }, [user, scope, status, search]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const agentLine = (p) => {
    const who = p.agent_id === user.id ? 'You' : p.agent_name || 'No agent';
    const pending = p.pending_offers ? ` · ${p.pending_offers} pending` : '';
    return `Seller: ${p.seller_name} · Agent: ${who}${pending}`;
  };

  return (
    <Screen onRefresh={load}>
      <PrimaryButton title="+ New listing for a seller" onPress={() => navigation.navigate('EditListing')} />
      <TextField value={search} onChangeText={setSearch} placeholder="Title, city, postcode or seller" autoCorrect={false} />
      <Row>
        {SCOPES.map((s) => <Chip key={s.value} label={s.label} selected={scope === s.value} onPress={() => setScope(s.value)} />)}
      </Row>
      <Row>
        <Chip label="Any status" selected={!status} onPress={() => setStatus(null)} />
        {Object.entries(STATUS_LABELS).map(([value, label]) => (
          <Chip key={value} label={label} selected={status === value} onPress={() => setStatus(value)} />
        ))}
      </Row>
      <ErrorText>{error}</ErrorText>
      <Muted>{items ? `${items.length} properties` : 'Loading…'}</Muted>
      {(items || []).map((p) => (
        <PropertyCard key={p.id} property={p} extra={agentLine(p)}
          onPress={() => navigation.navigate('PropertyDetail', { id: p.id })} />
      ))}
      {items && !items.length ? <EmptyState title="No properties match." message="Change a filter." /> : null}
    </Screen>
  );
}
