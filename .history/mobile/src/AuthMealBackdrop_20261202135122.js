import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, StyleSheet, View } from 'react-native';

export default function AuthMealBackdrop({ items, compact = false }) {
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState([]);
  const [reduceMotion, setReduceMotion] = useState(true);
  const [appState, setAppState] = useState(AppState.currentState);

  const opacity = useRef(new Animated.Value(1)).current;

  const photos = useMemo(
    () => [
      ...new Set(
        items
          .map(item => item.imageUrl)
          .filter(url => typeof url === 'string' && url.trim())
      )
    ].filter(url => !failed.includes(url)),
    [items, failed]
  );  
  console.log('Available carousel images:', photos.length, photos);
  const photo = photos.length ? photos[index % photos.length] : null;

  useEffect(() => {
    let mounted = true;

    AccessibilityInfo.isReduceMotionEnabled()
      .then(value => {
        if (mounted) setReduceMotion(value);
      })
      .catch(() => {});

    const motion = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduceMotion
    );

    const state = AppState.addEventListener('change', setAppState);

    return () => {
      mounted = false;
      motion.remove();
      state.remove();
    };
  }, []);

  useEffect(() => {
    if (reduceMotion || appState !== 'active' || photos.length < 2) return;

    const timer = setInterval(() => {
      setIndex(current => (current + 1) % photos.length);
    }, 4000);

    return () => clearInterval(timer);
  }, [photos.length, reduceMotion, appState]);

  useEffect(() => {
    opacity.setValue(reduceMotion ? 1 : 0);

    Animated.timing(opacity, {
      toValue: 1,
      duration: reduceMotion ? 0 : 700,
      useNativeDriver: true
    }).start();

    return () => opacity.stopAnimation();
  }, [photo, reduceMotion, opacity]);

  return (
    <View style={[styles.hero, compact && styles.compact]}>
      {photo && (
        <Animated.Image
          key={photo}
          source={{ uri: photo }}
          style={[styles.photo, { opacity }]}
          resizeMode="cover"
          accessible={false}
          onError={() => setFailed(current => [...current, photo])}
        />
      )}

      <View style={styles.wash} pointerEvents="none" />
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    height: 290,
    width: '100%',
    backgroundColor: '#FFF9ED',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: 'hidden'
  },

  compact: {
    height: 220,
    borderRadius: 20
  },

  photo: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%'
  },

  wash: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.08)'
  }
});
