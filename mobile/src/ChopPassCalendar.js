import { useState } from 'react';
import { View, Pressable } from 'react-native';
import { Text } from './Typography';

const dayMs = 86400000;
const localDay = value => new Date(+new Date(value) + 3600000).toISOString().slice(0, 10);

export default function ChopPassCalendar({ deliveries, language, renderDelivery }) {
  const [view, setView] = useState('week');
  const [offset, setOffset] = useState(0);
  const current = new Date(`${localDay(Date.now())}T00:00:00Z`);
  const first = view === 'week'
    ? new Date(+current - ((current.getUTCDay() + 6) % 7) * dayMs + offset * 7 * dayMs)
    : new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + offset, 1));
  const count = view === 'week' ? 7 : new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const dates = Array.from({ length: count }, (_, index) => new Date(+first + index * dayMs).toISOString().slice(0, 10));
  const names = language === 'fr' ? ['L', 'M', 'M', 'J', 'V', 'S', 'D'] : ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  return <View style={{ marginTop: 12 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
      <Pressable onPress={() => { setView('week'); setOffset(0); }} style={{ padding: 8 }}><Text>{language === 'fr' ? 'Semaine' : 'Week'}</Text></Pressable>
      <Pressable onPress={() => { setView('month'); setOffset(0); }} style={{ padding: 8 }}><Text>{language === 'fr' ? 'Mois' : 'Month'}</Text></Pressable>
      <Pressable onPress={() => setOffset(offset - 1)} style={{ padding: 8 }}><Text>‹</Text></Pressable>
      <Text style={{ fontWeight: '700' }}>{first.toLocaleDateString(language === 'fr' ? 'fr-CM' : 'en-CM', { timeZone: 'UTC', month: 'short', year: 'numeric' })}</Text>
      <Pressable onPress={() => setOffset(offset + 1)} style={{ padding: 8 }}><Text>›</Text></Pressable>
    </View>
    <View style={{ flexDirection: 'row' }}>{names.map((name, index) => <Text key={`${name}-${index}`} style={{ width: '14.28%', textAlign: 'center', fontSize: 11 }}>{name}</Text>)}</View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {view === 'month' && Array.from({ length: (first.getUTCDay() + 6) % 7 }, (_, index) => <View key={`blank-${index}`} style={{ width: '14.28%' }} />)}
      {dates.map(date => <View key={date} style={{ width: '14.28%', minHeight: 56, borderWidth: 1, borderColor: '#eee', padding: 2 }}><Text style={{ fontSize: 11, fontWeight: '700' }}>{Number(date.slice(-2))}</Text>{deliveries.filter(delivery => localDay(delivery.scheduledAt) === date).map(delivery => <View key={delivery.id}>{renderDelivery(delivery)}</View>)}</View>)}
    </View>
  </View>;
}
