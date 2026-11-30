// Buyer: ask to visit a property. Pick one of the next 14 days and a time.

import { useEffect, useMemo, useState } from 'react';
import Chip from '../components/Chip';
import PrimaryButton from '../components/PrimaryButton';
import { ErrorText, Muted, P, Row, Screen, Section, Title } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { getPropertyById } from '../services/PropertyService';
import { requestViewing, VIEWING_TIMES } from '../services/ViewingService';

const pad = (n) => String(n).padStart(2, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function BookViewingScreen({ route, navigation }) {
  const { id } = route.params;
  const { user } = useAuth();
  const [property, setProperty] = useState(null);
  const [date, setDate] = useState(null);
  const [time, setTime] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    getPropertyById(id)
      .then((p) => (p ? setProperty(p) : setError('This property no longer exists.')))
      .catch((e) => setError(e.message));
  }, [id]);

  // Tomorrow and the 13 days after it.
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i + 1);
    return { value: isoDate(d), label: `${DAY[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}` };
  }), []);

  async function book() {
    setError('');
    setSaving(true);
    try {
      await requestViewing(user, id, date, time);
      setSent(true);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  if (!property) return <Screen><ErrorText>{error}</ErrorText>{error ? null : <Muted>Loading…</Muted>}</Screen>;

  if (sent) {
    return (
      <Screen>
        <Title>Viewing requested.</Title>
        <P>{property.title}, {date} at {time}. The seller or agent will confirm it. You can follow it in Activity.</P>
        <PrimaryButton title="Back to the property" onPress={() => navigation.goBack()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Title>{property.title}</Title>
      <Muted>{property.address_line}, {property.city}</Muted>
      <Section title="Day">
        <Row>
          {days.map((d) => <Chip key={d.value} label={d.label} selected={date === d.value} onPress={() => setDate(d.value)} />)}
        </Row>
      </Section>
      <Section title="Time">
        <Row>
          {VIEWING_TIMES.map((t) => <Chip key={t} label={t} selected={time === t} onPress={() => setTime(t)} />)}
        </Row>
      </Section>
      <ErrorText>{error}</ErrorText>
      <PrimaryButton title="Request viewing" onPress={book} loading={saving} disabled={!date || !time} />
    </Screen>
  );
}
