import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Image, StyleSheet, View } from 'react-native';

export default function AuthMealBackdrop({ items, compact = false }) {
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState([]);
  const [reduceMotion, setReduceMotion] = useState(true);
  const [appState, setAppState] = useState(AppState.currentState);
  const opacity = useRef(new Animated.Value(1)).current;
  const photos = useMemo(() => [...new Set(items.map(item => item.imageUrl).filter(url => typeof url === 'string' && url.trim()))].filter(url => !failed.includes(url)).slice(0, 8), [items, failed]);
  const photo = photos[index % photos.length];
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReduceMotion(value); }).catch(() => {});
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    const state = AppState.addEventListener('change', setAppState);
    return () => { mounted = false; motion.remove(); state.remove(); };
  }, []);
  useEffect(() => {
    if (reduceMotion || appState !== 'active' || photos.length < 2) return;
    const timer = setInterval(() => setIndex(current => (current + 1) % photos.length), 4500);
    return () => clearInterval(timer);
  }, [photos.length, reduceMotion, appState]);
  useEffect(() => {
    opacity.setValue(reduceMotion ? 1 : 0);
    Animated.timing(opacity, { toValue: 1, duration: reduceMotion ? 0 : 700, useNativeDriver: true }).start();
    return () => opacity.stopAnimation();
  }, [photo, reduceMotion, opacity]);
  return <View style={[styles.hero, compact && styles.compact]}>
    {photo && <Animated.Image key={photo} source={{ uri: photo }} style={[styles.photo, { opacity }]} resizeMode="cover" blurRadius={4} accessible={false}
      onError={() => setFailed(current => [...current, photo])} />}
    <View style={styles.wash} pointerEvents="none" />
    <Image source={require('../assets/chopasap-logo.png')} style={[styles.logo, compact && styles.compactLogo]} resizeMode="contain" accessibilityLabel="ChopASAP" />
  </View>;
}

const styles = StyleSheet.create({
  hero: { height: 210, width: '100%', backgroundColor: '#FFF9ED', borderBottomLeftRadius: 24, borderBottomRightRadius: 24, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  compact: { height: 170, borderRadius: 20 },
  photo: { position: 'absolute', top: -8, left: -8, right: -8, bottom: -8, width: undefined, height: undefined },
  wash: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(255,255,255,0.3)' },
  logo: { width: 150, height: 150, borderRadius: 20, backgroundColor: '#fff' },
  compactLogo: { width: 130, height: 130 },
});
