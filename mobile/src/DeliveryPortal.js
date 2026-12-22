import { AppDialog } from './AppDialog';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { Text, TextInput } from './Typography';
import { api, API_URL, setAgentToken } from './api';
import tokens from '../../shared/designTokens.json';

const labels = {
  en: { home: 'Home', deliveries: 'Deliveries', schedule: 'Schedule', earnings: 'Earnings', profile: 'Profile', access: 'Delivery Partner Access', identifier: 'Phone or agent reference', password: 'Password (10–72 characters)', code: 'Activation code', login: 'Sign in', activate: 'Activate account', customer: 'Customer mode', online: 'Online', offline: 'Offline', refresh: 'Refresh', empty: 'No assignments to display', cached: 'Offline · showing cached information', pending: 'Pending synchronization; not confirmed by server', pin: 'Customer confirmation PIN', cash: 'Cash collected (XAF)', issue: 'Report issue', logout: 'Sign out', today: 'Completed today', earned: 'Earned today', balance: 'Settlement balance', outstanding: 'Outstanding cash', prepaid: 'PREPAID · Do not collect cash', unconfirmed: 'Payment arrangement unconfirmed — contact dispatch', ready: 'Kitchen ready', notReady: 'Waiting for kitchen', accept: 'Accept delivery', arrive: 'Arrived at kitchen', pickup: 'Confirm package collection', start: 'Start delivery', destination: 'Arrived at customer', deliver: 'Confirm delivery', active: 'Active', history: 'History', call: 'Call customer', navigate: 'Navigate', location: 'Share current location', tracking: 'Location shared only when you tap the location button', more: 'Load more', next: 'Next stop', shifts: 'Working shifts', all: 'All', batch: 'Batch', date: 'Delivery date', notifications: 'Notifications' },
  fr: { home: 'Accueil', deliveries: 'Livraisons', schedule: 'Planning', earnings: 'Revenus', profile: 'Profil', access: 'Accès livreur', identifier: 'Téléphone ou référence agent', password: 'Mot de passe (10–72 caractères)', code: "Code d’activation", login: 'Connexion', activate: 'Activer le compte', customer: 'Espace client', online: 'En ligne', offline: 'Hors ligne', refresh: 'Actualiser', empty: 'Aucune livraison à afficher', cached: 'Hors ligne · informations en cache', pending: 'Synchronisation en attente ; non confirmée par le serveur', pin: 'Code de confirmation client', cash: 'Espèces collectées (XAF)', issue: 'Signaler un problème', logout: 'Déconnexion', today: "Livrées aujourd’hui", earned: 'Revenus du jour', balance: 'Solde à régler', outstanding: 'Espèces à remettre', prepaid: 'PRÉPAYÉ · Ne pas collecter d’espèces', unconfirmed: 'Paiement non confirmé — contacter la répartition', ready: 'Repas prêt', notReady: 'En attente de la cuisine', accept: 'Accepter', arrive: 'Arrivé en cuisine', pickup: 'Confirmer la collecte', start: 'Démarrer la livraison', destination: 'Arrivé chez le client', deliver: 'Confirmer la livraison', active: 'En cours', history: 'Historique', call: 'Appeler le client', navigate: 'Itinéraire', location: 'Partager ma position', tracking: 'Position partagée uniquement avec le bouton de localisation', more: 'Voir plus', next: 'Prochaine étape', shifts: 'Horaires de travail', all: 'Toutes', batch: 'Tournée', date: 'Date de livraison', notifications: 'Notifications' }
};
const nextStatus = { DRIVER_ASSIGNED: ['DRIVER_TO_RESTAURANT', 'accept'], DRIVER_TO_RESTAURANT: ['DRIVER_ARRIVED', 'arrive'], DRIVER_ARRIVED: ['PICKED_UP', 'pickup'], PICKED_UP: ['OUT_FOR_DELIVERY', 'start'], OUT_FOR_DELIVERY: ['DRIVER_NEARBY', 'destination'], DRIVER_NEARBY: ['DELIVERED', 'deliver'] };
const money = v => `${Number(v || 0).toLocaleString()} FCFA`;
const stamp = v => v ? new Date(v).toLocaleString('en-GB', { timeZone: 'Africa/Douala' }) : '—';
function Button({ children, onPress, disabled, secondary }) { return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.button, secondary && s.secondary, disabled && { opacity: 0.45 }]}><Text style={{ color: secondary ? '#222' : '#fff', fontWeight: '600' }}>{children}</Text></Pressable>; }
function Input({ label, ...props }) { return <View style={{ gap: 5 }}><Text>{label}</Text><TextInput accessibilityLabel={label} style={s.input} {...props} /></View>; }

export default function DeliveryPortal({ language = 'en', onCustomerMode }) {
  const l = labels[language] || labels.en;
  const [agent, setAgent] = useState(null), [tab, setTab] = useState('home'), [activation, setActivation] = useState(false);
  const [identifier, setIdentifier] = useState(''), [password, setPassword] = useState(''), [code, setCode] = useState('');
  const [busy, setBusy] = useState(false), [offline, setOffline] = useState(false), [error, setError] = useState('');
  const [data, setData] = useState(null), [orders, setOrders] = useState([]), [schedule, setSchedule] = useState(null), [earnings, setEarnings] = useState(null);
  const [history, setHistory] = useState(false), [offset, setOffset] = useState(null), [selected, setSelected] = useState(null), [pin, setPin] = useState(''), [cash, setCash] = useState('');
  const [queue, setQueue] = useState([]), [issue, setIssue] = useState(false), [description, setDescription] = useState(''), [category, setCategory] = useState('OTHER');
  const queueRef = useRef([]), syncing = useRef(false), tokenRef = useRef('');
  const [date, setDate] = useState(new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Douala' }).format(new Date()));
  const cacheKey = id => `delivery-cache:${id}`;
  const saveQueue = async (items, id = agent?.id) => { queueRef.current = items; setQueue(items); if (id) await AsyncStorage.setItem(`delivery-queue:${id}`, JSON.stringify(items)); };
  async function signOut() {
    try { await api.delivery('/logout', {}, 'POST'); } catch { /* Local access still ends. Tokens expire server-side. */ }
    if (agent) await AsyncStorage.multiRemove([cacheKey(agent.id), `delivery-queue:${agent.id}`]);
    setAgentToken(''); tokenRef.current = ''; setAgent(null); setData(null); setOrders([]); setSelected(null); setQueue([]); queueRef.current = [];
  }
  async function refresh(current = agent) {
    if (!current || syncing.current) return;
    syncing.current = true;
    try {
      const dashboard = await api.delivery('/dashboard');
      setAgent(dashboard.agent);
      const [assignments, planned, ledger] = await Promise.all([api.delivery(`/assignments?${history ? 'history' : 'active'}=true`), api.delivery('/schedule'), api.delivery('/earnings')]);
      setData(dashboard); setOrders(assignments.items); setOffset(assignments.nextOffset); setSchedule(planned); setEarnings(ledger); setOffline(false); setError('');
      await AsyncStorage.setItem(cacheKey(current.id), JSON.stringify({ dashboard, assignments, planned, ledger }));
      for (const item of [...queueRef.current]) {
        try {
          await api.delivery(`/assignments/${item.id}/status`, item.payload, 'POST');
          await saveQueue(queueRef.current.filter(q => q.key !== item.key), current.id);
        } catch (e) {
          if (!e.status) break;
          await saveQueue(queueRef.current.filter(q => q.key !== item.key), current.id);
          setError(`${item.orderNo}: ${e.message}`);
        }
      }
    } catch (e) {
      if (e.status === 401 || e.status === 403) { await signOut(); setError(e.message); return; }
      setOffline(!e.status); setError(e.message);
      if (!data) {
        const cached = JSON.parse(await AsyncStorage.getItem(cacheKey(current.id)) || 'null');
        if (cached) { setData(cached.dashboard); setOrders(cached.assignments.items); setSchedule(cached.planned); setEarnings(cached.ledger); }
      }
    } finally { syncing.current = false; }
  }
  useEffect(() => { if (agent) refresh(); }, [agent?.id, history]);
  useEffect(() => {
    if (!agent) return;
    const timer = setInterval(() => { if (AppState.currentState === 'active') refresh(); }, 60000);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => { clearInterval(timer); subscription.remove(); };
  }, [agent?.id, history]);
  async function authenticate() {
    setBusy(true); setError('');
    try {
      const result = await api.delivery(activation ? '/activate' : '/login', { identifier, password, activationCode: code }, 'POST');
      setAgentToken(result.token); tokenRef.current = result.token; setAgent(result.agent); setPassword(''); setCode('');
      const pending = JSON.parse(await AsyncStorage.getItem(`delivery-queue:${result.agent.id}`) || '[]');
      await saveQueue(pending, result.agent.id); await refresh(result.agent);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function act(order) {
    const [status] = nextStatus[order.status] || [];
    if (!status) return;
    const payload = { status, ...(status === 'DELIVERED' ? { pin, cashCollected: Number(cash || 0) } : {}) };
    setBusy(true);
    try {
      const updated = await api.delivery(`/assignments/${order.id}/status`, payload, 'POST');
      setSelected(updated); setPin(''); setCash(''); await refresh();
    } catch (e) {
      if (!e.status) {
        // Never persist the customer PIN. Final confirmation must be retried online.
        if (status !== 'DELIVERED') await saveQueue([...queueRef.current.filter(q => q.id !== order.id), { id: order.id, orderNo: order.orderNo, key: `${order.id}:${status}`, payload }]);
        setOffline(true);
      }
      setError(e.message);
    } finally { setBusy(false); }
  }
  async function shareLocation() {
    setBusy(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') throw new Error('Location permission is required');
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const response = await fetch(`${API_URL}/public/drivers/${agent.code}/orders/${selected.id}/location`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenRef.current}` }, body: JSON.stringify({ latitude: position.coords.latitude, longitude: position.coords.longitude }) });
      if (!response.ok) throw new Error((await response.json()).message);
      AppDialog.alert('ChopASAP', stamp(new Date()));
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  const run = async fn => { setBusy(true); setError(''); try { await fn(); await refresh(); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  const card = order => <Pressable key={order.id} style={s.card} onPress={() => { setSelected(order); setPin(''); setCash(''); setIssue(false); }}><Text style={s.title}>{order.orderNo} {order.batchId ? `· ${l.batch} ${Number(order.stopPosition) + 1}` : ''}</Text><Text>{order.customerName} · {order.deliveryAddress}</Text><Text>{order.status.replaceAll('_', ' ')}</Text><Text>{stamp(order.scheduledAt)} · {order.packageCount} package(s)</Text><Text>{money(order.driverCommission)} · {order.paymentStatus === 'PREPAID' ? l.prepaid : order.paymentStatus === 'COD' ? money(order.cashDue) : l.unconfirmed}</Text></Pressable>;
  return <View style={s.root}>
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" refreshControl={agent ? <RefreshControl refreshing={busy} onRefresh={() => run(() => refresh())} /> : undefined}>
      <Text style={s.heading}>{agent ? `${l[tab]} · ${agent.name}` : l.access}</Text>
      {busy && <ActivityIndicator color="#D71920" />}
      {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      {offline && <Text style={s.banner}>{l.cached}</Text>}
      {!!queue.length && <Text style={s.banner}>{l.pending} ({queue.length})</Text>}
      {!agent ? <>
        <Input label={l.identifier} value={identifier} onChangeText={setIdentifier} autoCapitalize="none" />
        {activation && <Input label={l.code} value={code} onChangeText={setCode} autoCapitalize="characters" />}
        <Input label={l.password} value={password} onChangeText={setPassword} secureTextEntry />
        <Button disabled={busy} onPress={authenticate}>{activation ? l.activate : l.login}</Button>
        <Button secondary onPress={() => setActivation(!activation)}>{activation ? l.login : l.activate}</Button>
        <Button secondary onPress={onCustomerMode}>{l.customer}</Button>
      </> : selected ? <>
        <Button secondary onPress={() => setSelected(null)}>← {l.deliveries}</Button>
        {card(selected)}
        <Text>{selected.kitchenReadyAt ? l.ready : l.notReady}</Text>
        <Text>{selected.deliveryNote}</Text><Text>{selected.recipientAddress || selected.deliveryAddress}</Text>
        {(selected.items || []).map(item => <Text key={item.id}>{item.quantity} × {item.menuItem?.name || 'Package'}</Text>)}
        <Button secondary onPress={() => Linking.openURL(`tel:${selected.recipientPhone || selected.customerPhone}`)}>{l.call}</Button>
        <Button secondary onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(selected.latitude && selected.longitude ? `${selected.latitude},${selected.longitude}` : selected.recipientAddress || selected.deliveryAddress)}`)}>{l.navigate}</Button>
        {selected.driverAcceptedAt && nextStatus[selected.status] && <Button secondary disabled={busy || offline} onPress={shareLocation}>{l.location}</Button>}
        <Text style={s.small}>{l.tracking}</Text>
        {selected.status === 'DRIVER_NEARBY' && <><Input label={l.pin} value={pin} onChangeText={setPin} keyboardType="number-pad" maxLength={4} /><Input label={l.cash} value={cash} onChangeText={setCash} keyboardType="numeric" /></>}
        {nextStatus[selected.status] && <Button disabled={busy || queue.some(q => q.id === selected.id)} onPress={() => act(selected)}>{l[nextStatus[selected.status][1]]}</Button>}
        {selected.status === 'DRIVER_ASSIGNED' && !selected.batchId && <Button secondary onPress={() => AppDialog.alert('ChopASAP', 'Decline this assignment?', [{ text: 'Cancel', style: 'cancel' }, { text: 'Decline', style: 'destructive', onPress: () => run(async () => { await api.delivery(`/assignments/${selected.id}/decline`, { reason: 'Agent unavailable' }, 'POST'); setSelected(null); }) }])}>Decline / Refuser</Button>}
        <Button secondary onPress={() => setIssue(!issue)}>{l.issue}</Button>
        {issue && <><View style={s.row}>{['CUSTOMER_UNAVAILABLE', 'ADDRESS', 'KITCHEN_DELAY', 'PACKAGE', 'PAYMENT', 'SAFETY', 'OTHER'].map(c => <Pressable key={c} onPress={() => setCategory(c)} style={s.chip}><Text style={{ color: c === category ? '#D71920' : '#555' }}>{c.replaceAll('_', ' ')}</Text></Pressable>)}</View><Input label={l.issue} value={description} onChangeText={setDescription} multiline /><Button disabled={busy} onPress={() => run(async () => { await api.delivery(`/assignments/${selected.id}/report-issue`, { category, description }, 'POST'); setIssue(false); setDescription(''); })}>{l.issue}</Button></>}
      </> : <>
        {tab === 'home' && <><View style={s.row}><Text>{agent.status === 'OFFLINE' ? l.offline : l.online}</Text><Switch accessibilityLabel={l.online} value={agent.status !== 'OFFLINE'} disabled={busy || offline} onValueChange={online => run(async () => { const response = await api.delivery('/availability', { status: online ? 'ONLINE' : 'OFFLINE' }, 'PATCH'); setAgent(response.agent); })} /></View><Text>{agent.zones?.join(', ')}</Text><View style={s.card}><Text>{l.today}: {data?.completedToday ?? '—'}</Text><Text>{l.earned}: {money(data?.earningsToday)}</Text>{Object.entries(data?.counts || {}).map(([status, count]) => <Text key={status}>{status.replaceAll('_', ' ')}: {count}</Text>)}</View>{orders.slice(0, 1).map(card)}<Text style={s.title}>{l.notifications}</Text>{data?.notifications?.map(n => <View key={n.id} style={s.card}><Text>{n.title}</Text><Text>{n.body}</Text><Text style={s.small}>{stamp(n.createdAt)}</Text></View>)}</>}
        {tab === 'deliveries' && <><View style={s.row}><Button secondary onPress={() => setHistory(false)}>{l.active}</Button><Button secondary onPress={() => setHistory(true)}>{l.history}</Button></View>{orders.length ? orders.map(card) : <Text>{l.empty}</Text>}{offset !== null && <Button secondary disabled={busy} onPress={() => run(async () => { const result = await api.delivery(`/assignments?${history ? 'history' : 'active'}=true&offset=${offset}`); setOrders(current => [...current, ...result.items]); setOffset(result.nextOffset); })}>{l.more}</Button>}</>}
        {tab === 'schedule' && <><Text>Africa/Douala</Text><Input label={l.date} value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" /><ScrollView horizontal>{Array.from({ length: 7 }, (_, n) => { const d = new Date(`${date}T12:00:00+01:00`); if (!Number.isFinite(+d)) return null; d.setUTCDate(d.getUTCDate() + n); const key = d.toISOString().slice(0, 10); return <Pressable key={key} style={s.chip} onPress={() => setDate(key)}><Text>{key.slice(5)}</Text></Pressable>; })}</ScrollView><Text style={s.title}>{l.shifts}</Text>{schedule?.shifts?.map(shift => <Text key={shift.id}>{stamp(shift.startsAt)} → {stamp(shift.endsAt)} · {shift.zone}</Text>)}{schedule?.orders?.filter(o => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Douala' }).format(new Date(o.scheduledAt)) === date).map(card)}{schedule?.batches?.map(b => <View key={b.id} style={s.card}><Text>{b.reference} · {b.zone}</Text><Text>{stamp(b.scheduledAt)} → {stamp(b.windowEnd)}</Text><Text>{b.orders.filter(o => o.status === 'DELIVERED').length}/{b.orders.length}</Text></View>)}</>}
        {tab === 'earnings' && <><Text>{l.balance}: {money(earnings?.totals?.balance)}</Text><Text>{l.outstanding}: {money(earnings?.totals?.outstandingCash)}</Text>{earnings?.items?.map(entry => <View key={entry.id} style={s.card}><Text>{entry.type.replaceAll('_', ' ')} · {money(entry.amount)}</Text><Text>{stamp(entry.createdAt)}</Text><Text style={s.small}>{entry.reference}</Text></View>)}</>}
        {tab === 'profile' && <><Text>{agent.code} · {agent.phone}</Text><Text>{agent.vehicleInfo}</Text><Text>{agent.employmentType}</Text><Text>{agent.accountStatus}</Text><Text>{agent.zones?.join(', ')}</Text><Button onPress={signOut}>{l.logout}</Button></>}
      </>}
    </ScrollView>
    {agent && <View style={s.nav}>{[['home', 'home-outline'], ['deliveries', 'bicycle-outline'], ['schedule', 'calendar-outline'], ['earnings', 'cash-outline'], ['profile', 'person-outline']].map(([key, icon]) => <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: tab === key }} style={s.navItem} onPress={() => { setTab(key); setSelected(null); }}><Ionicons name={icon} size={24} color={tab === key ? '#D71920' : '#666'} /><Text style={s.small}>{l[key]}</Text></Pressable>)}</View>}
  </View>;
}
const s = StyleSheet.create({ root: { flex: 1, backgroundColor: '#F8F9FB' }, content: { padding: 18, gap: 14, paddingBottom: 110 }, heading: { fontSize: 23, fontWeight: '600', color: '#171B25' }, title: { fontSize: 17, fontWeight: '600' }, card: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#edf0f2', padding: 16, borderRadius: 16, gap: 7 }, input: { backgroundColor: '#fff', minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: '#ccc', padding: 12 }, button: { minHeight: 48, padding: 14, backgroundColor: '#D71920', borderRadius: 12, alignItems: 'center' }, secondary: { backgroundColor: '#eee' }, row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 }, nav: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', backgroundColor: '#fff', borderTopWidth: 1, borderColor: '#eee', paddingVertical: 12 }, navItem: { flex: 1, alignItems: 'center', minHeight: 48, justifyContent: 'center' }, small: { fontSize: 11, color: '#666' }, error: { color: '#a00' }, banner: { padding: 12, backgroundColor: '#fff3cd' }, chip: { padding: 12, backgroundColor: '#fff', borderRadius: 8, marginRight: 5 } });
