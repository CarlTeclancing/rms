
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Image, StyleSheet, View } from 'react-native';

export default function AuthMealBackdrop({ items = [], compact = false }) {
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState([]);
  const [appState, setAppState] = useState(AppState.currentState);
  const [containerWidth, setContainerWidth] = useState(0);

  const slideX = useRef(new Animated.Value(0)).current;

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

  const currentIndex = photos.length ? index % photos.length : 0;
  const currentPhoto = photos[currentIndex];
  const nextPhoto = photos.length > 1
    ? photos[(currentIndex + 1) % photos.length]
    : currentPhoto;

  useEffect(() => {
    const state = AppState.addEventListener('change', setAppState);
    return () => state.remove();
  }, []);

  useEffect(() => {
    setIndex(current => photos.length ? current % photos.length : 0);
    slideX.setValue(0);
  }, [photos.length, slideX]);

  useEffect(() => {
    if (photos.length < 2 || containerWidth === 0 || appState !== 'active') {
      return;
    }

    const timer = setInterval(() => {
      Animated.timing(slideX, {
        toValue: -containerWidth,
        duration: 400,
        useNativeDriver: true
      }).start(({ finished }) => {
        if (finished) {
          setIndex(current => (current + 1) % photos.length);
          slideX.setValue(0);
        }
      });
    }, 4000);

    return () => {
      clearInterval(timer);
      slideX.stopAnimation();
      slideX.setValue(0);
    };
  }, [photos.length, containerWidth, appState, slideX]);

  const handleImageError = (url) => {
    setFailed(current =>
      current.includes(url) ? current : [...current, url]
    );
  };

  return (
    <View
      style={[styles.hero, compact && styles.compact]}
      onLayout={event => setContainerWidth(event.nativeEvent.layout.width)}
    >
      {photos.length > 0 && (
        <Animated.View
          style={[
            styles.track,
            {
              width: containerWidth * 2,
              transform: [{ translateX: slideX }]
            }
          ]}
        >
          <Image
            source={{ uri: currentPhoto }}
            style={{ width: containerWidth, height: '100%' }}
            resizeMode="cover"
            onError={() => handleImageError(currentPhoto)}
          />

          {photos.length > 1 && (
            <Image
              source={{ uri: nextPhoto }}
              style={{ width: containerWidth, height: '100%' }}
              resizeMode="cover"
              onError={() => handleImageError(nextPhoto)}
            />
          )}
        </Animated.View>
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

  track: {
    height: '100%',
    flexDirection: 'row'
  },

  wash: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.30)'
  }
});
