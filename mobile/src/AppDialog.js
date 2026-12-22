import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { AccessibilityInfo, BackHandler, findNodeHandle, Keyboard, Modal as NativeModal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { BlurTargetView, BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Typography';
import tokens from '../../shared/designTokens.json';
import { createDialogQueue, dialogCancelSelection } from '../../shared/dialogQueue';

const queue = createDialogQueue();
let hosts = [];
const listeners = new Set();
const subscribeHosts = listener => { listeners.add(listener); return () => listeners.delete(listener); };
const topHost = () => hosts[hosts.length - 1] || null;
const notifyHosts = () => listeners.forEach(listener => listener());

export const AppDialog = {
  alert(title, message, buttons = [{ text: 'Got it' }], options = {}) {
    Keyboard.dismiss();
    const actions = buttons.length ? buttons : [{ text: 'Got it' }];
    void queue.open({ title, message, buttons: actions, cancelable: options.cancelable ?? false, onDismiss: options.onDismiss })
      .then(index => {
        if (index === null) return options.onDismiss?.();
        return actions[index]?.onPress?.();
      }).catch(() => AppDialog.alert('Something went wrong', 'Please try again.'));
  }
};

function dismiss(current) {
  queue.settle(current.id, dialogCancelSelection(current.buttons));
}

export function DialogProvider({ children }) {
  const blurTarget = useRef(null);
  const current = useSyncExternalStore(queue.subscribe, queue.getSnapshot);
  const activeHost = useSyncExternalStore(subscribeHosts, topHost);
  const active = current && !activeHost;
  return <View style={s.fill}>
    <BlurTargetView ref={blurTarget} style={s.fill} accessibilityElementsHidden={Boolean(active)} importantForAccessibility={active ? 'no-hide-descendants' : 'auto'}>{children}</BlurTargetView>
    {active ? <DialogCard key={current.id} current={current} blurTarget={blurTarget} /> : null}
  </View>;
}

// Mount inside existing native modals so dialogs also work over checkout on iOS.
export function DialogModal({ visible = true, children, onRequestClose, ...props }) {
  return <NativeModal {...props} visible={visible} onRequestClose={() => {
    const current = queue.getSnapshot();
    if (current) dismiss(current); else onRequestClose?.();
  }}>{visible ? <ModalContent>{children}</ModalContent> : null}</NativeModal>;
}

function ModalContent({ children }) {
  const blurTarget = useRef(null);
  const id = useRef(Symbol('dialog-host')).current;
  const current = useSyncExternalStore(queue.subscribe, queue.getSnapshot);
  const activeHost = useSyncExternalStore(subscribeHosts, topHost);
  useLayoutEffect(() => {
    hosts = [...hosts, id]; notifyHosts();
    return () => { hosts = hosts.filter(host => host !== id); notifyHosts(); };
  }, [id]);
  const active = current && activeHost === id;
  return <View style={s.fill}>
    <BlurTargetView ref={blurTarget} style={s.fill} accessibilityElementsHidden={Boolean(active)} importantForAccessibility={active ? 'no-hide-descendants' : 'auto'}>{children}</BlurTargetView>
    {active ? <DialogCard key={current.id} current={current} blurTarget={blurTarget} /> : null}
  </View>;
}

function DialogCard({ current, blurTarget }) {
  const titleRef = useRef(null);
  const insets = useSafeAreaInsets();
  const destructive = current.buttons.some(button => button.style === 'destructive');
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => { dismiss(current); return true; });
    const timer = setTimeout(() => {
      const handle = findNodeHandle(titleRef.current);
      if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
    }, 150);
    return () => { clearTimeout(timer); back.remove(); };
  }, []);
  return <View style={[s.overlay, { paddingVertical: Math.max(insets.top, insets.bottom, 24) + 16 }]} accessibilityViewIsModal onAccessibilityEscape={() => dismiss(current)}>
    <BlurView pointerEvents="none" blurTarget={blurTarget} blurMethod="dimezisBlurView" intensity={70} tint="dark" style={StyleSheet.absoluteFillObject} />
    <View pointerEvents="none" style={s.scrim} />
    <View style={s.card}>
      <ScrollView bounces={false} style={s.scroll} contentContainerStyle={s.content}>
        <View style={[s.icon, destructive && s.dangerIcon]}><Ionicons name={destructive ? 'warning-outline' : 'information-circle-outline'} size={28} color={destructive ? '#c32929' : tokens.colors.primary} /></View>
        <Text style={s.brand}>CHOPASAP</Text>
        <Text ref={titleRef} accessibilityRole="header" style={s.title}>{current.title}</Text>
        {current.message ? <Text selectable style={s.message}>{current.message}</Text> : null}
        <View style={s.actions}>
          {current.buttons.map((button, index) => <Pressable key={index} accessibilityRole="button" onPress={() => queue.settle(current.id, index)}
            style={({ pressed }) => [s.button, button.style === 'cancel' && s.secondary, button.style === 'destructive' && s.destructive, pressed && s.pressed]}>
            <Text style={[s.buttonText, button.style === 'cancel' && s.secondaryText]}>{button.text || 'OK'}</Text>
          </Pressable>)}
        </View>
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel="Close dialog" onPress={() => dismiss(current)} style={({ pressed }) => [s.close, pressed && s.pressed]}>
        <Ionicons name="close" size={22} color="#45404b" />
      </Pressable>
    </View>
  </View>;
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 10000, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(23,18,32,0.22)' },
  card: { width: '100%', maxWidth: 440, maxHeight: '100%', flexShrink: 1, backgroundColor: '#fff', borderRadius: 24, overflow: 'hidden', elevation: 20, shadowColor: '#241025', shadowOffset: { width: 0, height: 16 }, shadowOpacity: 0.2, shadowRadius: 24 },
  scroll: { flexGrow: 0 },
  close: { position: 'absolute', top: 12, right: 12, zIndex: 1, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#e9e5e1', backgroundColor: '#f5f4f2' },
  content: { padding: 26 },
  icon: { width: 56, height: 56, borderRadius: 18, backgroundColor: '#fff0e5', alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  dangerIcon: { backgroundColor: '#fff0ef' },
  brand: { fontSize: 10, fontWeight: '700', letterSpacing: 2, color: '#a3663d', marginBottom: 8 },
  title: { fontSize: 23, fontWeight: '700', color: '#242124', marginBottom: 12 },
  message: { fontSize: 14, lineHeight: 24, color: '#62616b', marginBottom: 24 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  button: { flexGrow: 1, flexBasis: 120, minHeight: 48, paddingVertical: 13, paddingHorizontal: 16, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: tokens.colors.primary },
  buttonText: { fontSize: 14, fontWeight: '600', color: '#fff', textAlign: 'center' },
  secondary: { backgroundColor: '#f5f4f2', borderWidth: 1, borderColor: '#e9e5e1' },
  secondaryText: { color: '#45404b' },
  destructive: { backgroundColor: '#c32929' },
  pressed: { opacity: 0.75 }
});
