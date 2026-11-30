import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Text, TextInput } from './Typography';
import { fcfa } from '../../shared/orderExperience';
import tokens from '../../shared/designTokens.json';

function MealImage({ item }) {
  const [failed, setFailed] = useState(false);
  return <Image source={!failed && item.imageUrl ? { uri: item.imageUrl } : require('../assets/chopasap-logo.png')} style={s.image} resizeMode="cover" onError={() => setFailed(true)} accessibilityLabel={item.name} />;
}

export default function GuestMeals({ items, query, onQuery, onLogin, onNavigate }) {
  const [selected, setSelected] = useState(null);
  const matches = items.filter(item => `${item.name} ${item.category?.name || ''}`.toLowerCase().includes(query.trim().toLowerCase()));
  if (selected) return <View style={s.detail}>
    <Pressable accessibilityRole="button" style={s.back} onPress={() => { setSelected(null); onNavigate(); }}><Text style={s.price}>Back to meals</Text></Pressable>
    <MealImage key={selected.id} item={selected} />
    <Text style={s.copy}>{selected.category?.name || 'Meal'}</Text>
    <Text style={s.title} accessibilityRole="header">{selected.name}</Text>
    <Text style={s.price}>{fcfa(selected.price)}</Text>
    <Text style={s.copy}>{selected.description || 'A description has not been provided for this meal.'}</Text>
    {Array.isArray(selected.variations) && selected.variations.some(variation => variation?.name) && <View style={s.detail}><Text style={s.name}>Meal options</Text>{selected.variations.filter(variation => variation?.name).map((variation, index) => <View key={`${variation.name}-${index}`} style={s.option}><Text style={s.optionName}>{variation.name}</Text><Text style={s.price}>{fcfa(variation.price ?? selected.price)}</Text></View>)}</View>}
    <Text style={s.copy}>{selected.isAvailable === false ? 'Currently unavailable. Check availability again before ordering.' : 'Sign in to choose your options and place an order.'}</Text>
    <Pressable accessibilityRole="button" style={s.cta} onPress={onLogin}><Text style={s.ctaText}>Log in to place order</Text></Pressable>
  </View>;
  return <View style={s.detail}>
    <Text style={s.copy}>Explore our menu. Open a meal to see its details.</Text>
    <TextInput accessibilityLabel="Search meals" placeholder="Search meals" style={s.input} value={query} onChangeText={onQuery} />
    <View style={s.grid}>{matches.map(item => <Pressable accessibilityRole="button" accessibilityLabel={`View ${item.name}`} key={item.id} style={s.card} onPress={() => { setSelected(item); onNavigate(); }}>
      <MealImage item={item} /><View style={s.cardBody}><Text style={s.name}>{item.name}</Text><Text style={s.copy}>{item.category?.name}</Text><Text style={s.price}>{fcfa(item.price)}</Text>{item.isAvailable === false && <Text style={s.copy}>Currently unavailable</Text>}</View>
    </Pressable>)}</View>
    {!matches.length && <Text style={s.copy}>No meals found. Try another search or check back soon.</Text>}
  </View>;
}

const s = StyleSheet.create({
  detail: { gap: 14 }, grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 },
  card: { width: '47%', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 16, backgroundColor: '#fff', overflow: 'hidden' },
  image: { width: '100%', aspectRatio: 4 / 3, backgroundColor: '#F8F9FB' }, cardBody: { padding: 10, gap: 6 },
  name: { fontSize: 15, fontWeight: '600', color: '#171B25' }, title: { fontSize: 22, fontWeight: '600', color: '#171B25' },
  copy: { fontSize: 14, lineHeight: 21, color: '#717680' }, price: { fontSize: 14, fontWeight: '600', color: tokens.colors.primary },
  back: { minHeight: 44, justifyContent: 'center' }, input: { minHeight: 48, paddingHorizontal: 12, borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, fontSize: 16 },
  option: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 }, optionName: { flex: 1, fontSize: 14 },
  cta: { minHeight: 48, borderRadius: 12, backgroundColor: tokens.colors.primary, justifyContent: 'center', alignItems: 'center', padding: 12 }, ctaText: { color: '#fff', fontSize: 14, fontWeight: '600' },
});
