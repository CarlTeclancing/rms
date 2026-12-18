import { homeCategoryPresentation } from '../shared/homeFeed';
import { groupMealsByCategory } from '../shared/mealCategories';
import { orderWhatsAppUrl, newOrderRequestId, orderStatusLabels, fcfa } from '../shared/orderExperience';
import { loyaltyQuote, loyaltyRules } from '../shared/loyalty';
import { isYaoundeLocation } from '../shared/cameroonLocations';
import { normalizeCameroonPhone, PHONE_MESSAGE } from '../shared/phone';
import { displayedPopularityCount, mealPopularitySections } from '../shared/mealPopularity';
import tokens from '../shared/designTokens.json';
import mealGreetings from '../shared/mealGreetings.json';
import privacyPolicy from '../shared/customerPrivacy.json';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import * as Linking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Text, TextInput, appFonts } from './src/Typography';
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  AccessibilityInfo,
  Alert,
  Animated,
  Image,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  useWindowDimensions,
  View
} from 'react-native';
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics } from 'react-native-safe-area-context';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { API_URL, api, setCustomerToken, uploadCustomerAvatar, uploadPromotionImage } from './src/api';
import { t } from './src/i18n';
import AuthScreens, { AuthSplash, CameroonLocationPicker } from './src/AuthScreens';
import LoyaltyCard from './src/LoyaltyCard';

const CartActionsContext = createContext(null);
const logo = require('./assets/chopasap-logo.png');
const fallbackImage = 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&q=80';
const subscriptionIcon = require('./assets/icons/subscription-icon.png');
const portalUrl = process.env.EXPO_PUBLIC_PORTAL_URL || 'https://www.app.chopasap.com';
const brandRed = tokens.colors.primary;
const customerKey = 'chopasap_mobile_customer';
const favoritesKey = 'chopasap_mobile_favorites';
const languageKey = 'chopasap_mobile_language';
const activeOrdersKey = 'chopasap_mobile_active_orders';
const flashSaleDismissedKey = 'chopasap_mobile_flash_sale_dismissed';
const driverCodeKey = 'chopasap_mobile_driver_code';
const driverPhotoKey = 'chopasap_mobile_driver_photo';
const appModeKey = 'chopasap_mobile_mode';
const splashProductsKey = 'chopasap_mobile_splash_products';
const brandName = require('./assets/brand-name.png');
const brandSymbol = require('./assets/brand-symbol.png');
const defaultRestaurantLocation = 'Maison Damas, Yaoundé, Cameroon';

const requestOrderLocation = async () => {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== 'granted') {
    throw new Error('Allow one-time location access to confirm that ChopASAP serves your area.');
  }
  const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return {
    availabilityLatitude: position.coords.latitude,
    availabilityLongitude: position.coords.longitude
  };
};

const emptyReservationForm = {
  customerName: '',
  customerPhone: '',
  customerEmail: '',
  partySize: '2',
  reservationAt: '',
  mealPreference: '',
  note: ''
};

const emptyPromotionForm = {
  businessName: '',
  contactName: '',
  contactPhone: '',
  contactEmail: '',
  title: '',
  description: '',
  imageUrl: '',
  ctaUrl: ''
};

const supportFaqs = [
  {
    question: 'How does ChopASAP ordering work?',
    answer: 'Choose meals, confirm order details, then send the prepared WhatsApp message so the restaurant can process it quickly.'
  },
  {
    question: 'Do I pay inside the app?',
    answer: 'No. ChopASAP sends the order first. The restaurant confirms payment or reserve details directly with you.'
  },
  {
    question: 'Can I reserve a meal or table?',
    answer: 'Yes. Use the reservation action and the restaurant team will confirm your request.'
  },
  {
    question: 'How do flash sale codes work?',
    answer: 'Copy or share the code shown in the app and present it at the restaurant, subject to the offer terms.'
  }
];

const formatMoney = fcfa;

const cleanPhone = (phone = '') => String(phone).replace(/\D/g, '');
const mealVariations = (item) => (Array.isArray(item?.variations) ? item.variations.filter((variation) => variation?.name) : []);
const mealPrice = (item, variationName) => Number(mealVariations(item).find((entry) => entry.name === variationName)?.price ?? item?.price ?? 0);
const cartKeyFor = (id, variationName) => `${id}:${variationName || 'base'}`;
const orderItemTotal = (item) => Number(item.total ?? Number(item.price || item.unitPrice || 0) * Number(item.quantity || 0));
const orderItemName = (item) => item.menuItem?.name || item.name || 'Menu item';
const isValidImageUri = (uri) => {
  if (typeof uri !== 'string') return false;
  const value = uri.trim();
  if (!value) return false;
  return /^(https?:\/\/|file:\/\/\/|content:\/\/|asset:\/\/|data:image\/|blob:|ph:\/\/)/i.test(value);
};
const imageSource = (uri, fallback = logo) => {
  if (isValidImageUri(uri)) return { uri: uri.trim() };
  if (typeof fallback === 'string' && isValidImageUri(fallback)) return { uri: fallback.trim() };
  if (fallback != null && typeof fallback === 'object') return fallback;
  return logo;
};
const deliveryStatusLabels = {
  PENDING: 'Order received',
  ACCEPTED: 'Restaurant accepted',
  PREPARING: 'Preparing',
  READY: 'Meal ready',
  DRIVER_ASSIGNED: 'Driver assigned',
  DRIVER_TO_RESTAURANT: 'Driver to restaurant',
  DRIVER_ARRIVED: 'Driver arrived',
  PICKED_UP: 'Picked up',
  OUT_FOR_DELIVERY: 'On the way',
  DRIVER_NEARBY: 'Driver nearby',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled'
};
const deliveryMilestones = ['PENDING', 'ACCEPTED', 'PREPARING', 'READY', 'DRIVER_ASSIGNED', 'DRIVER_TO_RESTAURANT', 'DRIVER_ARRIVED', 'PICKED_UP', 'OUT_FOR_DELIVERY', 'DRIVER_NEARBY', 'DELIVERED'];

function RewardRank(points = 0) {
  const value = Number(points || 0);
  if (value >= 150) return { title: 'ChopASAP Royalty', next: 'Top customer tier unlocked' };
  if (value >= 50) return { title: 'Taste Champion', next: `${150 - value} points to ChopASAP Royalty` };
  return { title: 'Food Explorer', next: `${50 - value} points to Taste Champion` };
}

const customerFacingMarketingTypes = ['HOMEPAGE_BANNER', 'CAMPAIGN', 'FLASH_DEAL', 'FEATURED_RESTAURANT', 'ANNOUNCEMENT', 'COUPON'];
const fallbackPromotionSlide = {
  id: 'default-home-offer',
  label: 'ChopASAP',
  title: 'Fresh meals, offers, and rewards will appear here',
  description: 'Check back for active campaigns, flash deals, and featured restaurant offers.'
};
const googleMapsApiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;

const rewardClaimTypes = ['DAILY_REWARD', 'DAILY_STREAK', 'LOYALTY_PROGRAM', 'CHALLENGE', 'REFERRAL_PROGRAM'];
const driverRanks = [
  { threshold: 0, title: 'Rookie Rider', next: 'Reach 5 completed deliveries' },
  { threshold: 5, title: 'Delivery Pro', next: 'Reach 15 completed deliveries' },
  { threshold: 15, title: 'Routing Expert', next: 'Reach 30 completed deliveries' },
  { threshold: 30, title: 'ChopASAP Elite', next: 'Keep delivering great service' }
];
const splashMessages = [
  'Fresh meals from restaurants near you.',
  'Fast delivery to your doorstep.',
  'Discover local favorites.',
  'Order in minutes.'
];
const splashLoadingMessages = [
  'Loading nearby restaurants...',
  "Preparing today's recommendations...",
  'Finding the fastest delivery routes...',
  'Checking available offers...',
  'Personalizing your experience...'
];
const defaultSplashProducts = [
  {
    name: 'Achu and Yellow Soup',
    imageUrl: 'https://res.cloudinary.com/dpzzy5erq/image/upload/v1784715469/restaurant-system/menu/mctj24atiwjqcnp2dtqh.jpg'
  },
  {
    name: 'Crispy Chicken',
    imageUrl: 'https://res.cloudinary.com/dpzzy5erq/image/upload/v1785500852/restaurant-system/menu/asughecgnf37zm4qryrb.jpg'
  },
  {
    name: 'Fried Chicken and Fries',
    imageUrl: 'https://res.cloudinary.com/dpzzy5erq/image/upload/v1785501135/restaurant-system/menu/dm5eqrmritukxx2pqusy.jpg'
  },
  {
    name: 'Fried Rice',
    imageUrl: 'https://res.cloudinary.com/dpzzy5erq/image/upload/v1784717286/restaurant-system/menu/kiy3vwg2ljhhvhtno2sf.jpg'
  },
  {
    name: 'Fufu Corn and Khati Khati',
    imageUrl: 'https://res.cloudinary.com/dpzzy5erq/image/upload/v1784716934/restaurant-system/menu/jtlesye5zt0rafyvivw6.jpg'
  },
  {
    name: 'Garri and Eru',
    imageUrl: 'https://res.cloudinary.com/dpzzy5erq/image/upload/v1784717535/restaurant-system/menu/jwf2opr0ekzpkwjlcpeg.jpg'
  },
  {
    name: 'Grilled Chicken and Fries',
    imageUrl: 'https://res.cloudinary.com/dpzzy5erq/image/upload/v1785501641/restaurant-system/menu/qwo4qemgzxc0kgaoo0cs.jpg'
  },
  {
    name: 'Rice and Tomato Stew',
    imageUrl: 'https://res.cloudinary.com/dpzzy5erq/image/upload/v1784718445/restaurant-system/menu/sr1ug42pkfw6bs9bqsnj.jpg'
  },
  {
    name: 'Roasted Fish and Plantain',
    imageUrl: 'https://res.cloudinary.com/dpzzy5erq/image/upload/v1785500945/restaurant-system/menu/ngfdzwbdnmajumeybx6a.jpg'
  }
];

const categoryIconSources = {
  'African': require('./assets/icons/african.png'),
  'All Meals': require('./assets/icons/all-meals.png'),
  'Breakfast': require('./assets/icons/breakfast.png'),
  'Desserts': require('./assets/icons/desserts.png'),
  'Drinks': require('./assets/icons/drinks.png'),
  'Fruit Juice': require('./assets/icons/fruit-juice.png'),
  'Mains': require('./assets/icons/mains.png'),
  'Sweet Drinks': require('./assets/icons/sweet-drinks.png'),
  'Western': require('./assets/icons/western.png'),
  'Alcohol': require('./assets/icons/alcohol.png'),
  'Ice Cream': require('./assets/icons/ice-cream.png'),
  'Grocery': require('./assets/icons/grocery.png'),
};



const validProductImage = (item) => item?.name && /^https?:\/\//i.test(String(item.imageUrl || ''));
const freshSplashProducts = (products = defaultSplashProducts, count = 3) => {
  const pool = (products.length ? products : defaultSplashProducts).filter(validProductImage);
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return [...shuffled, ...defaultSplashProducts].filter(validProductImage).slice(0, count);
};
const menuSplashProducts = (items = []) => items.filter(validProductImage).map((item) => ({ name: item.name, imageUrl: item.imageUrl }));
const normalizeExternalUrl = (url = '') => {
  const value = String(url || '').trim();
  if (!value) return '';
  if (/^(https?:\/\/|mailto:|tel:|whatsapp:\/\/)/i.test(value)) return value;
  if (/^www\./i.test(value)) return `https://${value}`;
  return '';
};

const openExternalUrl = async (url, fallback) => {
  const normalized = normalizeExternalUrl(url);
  if (!normalized) {
    fallback?.();
    return false;
  }
  try {
    await Linking.openURL(normalized);
    return true;
  } catch {
    fallback?.();
    return false;
  }
};

function campaignActionFor(slide = {}) {
  const text = `${slide.type || ''} ${slide.title || ''} ${slide.ctaLabel || ''} ${slide.deepLink || ''}`.toLowerCase();
  if (rewardClaimTypes.includes(slide.type) || text.includes('reward') || text.includes('claim') || text.includes('point') || text.includes('streak')) return 'reward';
  if (slide.type === 'FLASH_DEAL' || text.includes('flash') || text.includes('deal') || text.includes('offer')) return 'flash';
  if (text.includes('support') || text.includes('promote')) return 'support';
  return 'meals';
}

function trackingMapUrl(order = {}) {
  if (!googleMapsApiKey || !order.driverLatitude || !order.driverLongitude || !order.latitude || !order.longitude) return '';
  const driver = `${order.driverLatitude},${order.driverLongitude}`;
  const customer = `${order.latitude},${order.longitude}`;
  return `https://maps.googleapis.com/maps/api/staticmap?size=640x320&scale=2&maptype=roadmap&markers=color:red%7Clabel:D%7C${driver}&markers=color:green%7Clabel:H%7C${customer}&path=color:0xd71920ff%7Cweight:5%7C${driver}%7C${customer}&key=${googleMapsApiKey}`;
}

function Loader({ label = 'Loading', products = defaultSplashProducts }) {
  const [messageIndex, setMessageIndex] = useState(0);
  const [loadingIndex, setLoadingIndex] = useState(0);
  const [visibleProducts, setVisibleProducts] = useState(() => freshSplashProducts(products));
  const [reduceMotion, setReduceMotion] = useState(false);
  const reveal = useRef(new Animated.Value(0)).current;
  const float = useRef(new Animated.Value(0)).current;
  const route = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    setVisibleProducts(freshSplashProducts(products));
  }, [products]);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => setReduceMotion(false));
    const subscription = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReduceMotion);
    return () => subscription?.remove?.();
  }, []);

  useEffect(() => {
    const messageTimer = setInterval(() => setMessageIndex((current) => (current + 1) % splashMessages.length), 1700);
    const loadingTimer = setInterval(() => setLoadingIndex((current) => (current + 1) % splashLoadingMessages.length), 2400);
    return () => {
      clearInterval(messageTimer);
      clearInterval(loadingTimer);
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      reveal.setValue(1);
      float.setValue(1);
      route.setValue(1);
      return undefined;
    }
    Animated.timing(reveal, { toValue: 1, duration: 850, useNativeDriver: true }).start();
    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(float, { toValue: 1, duration: 1800, useNativeDriver: true }),
        Animated.timing(float, { toValue: 0, duration: 1800, useNativeDriver: true })
      ])
    );
    const routeLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(route, { toValue: 1, duration: 2200, useNativeDriver: false }),
        Animated.timing(route, { toValue: 0, duration: 200, useNativeDriver: false })
      ])
    );
    floatLoop.start();
    routeLoop.start();
    return () => {
      floatLoop.stop();
      routeLoop.stop();
    };
  }, [float, reduceMotion, reveal, route]);

  const heroTranslate = float.interpolate({ inputRange: [0, 1], outputRange: [0, -10] });
  const scooterTranslate = route.interpolate({ inputRange: [0, 1], outputRange: [0, 132] });
  const routeWidth = route.interpolate({ inputRange: [0, 1], outputRange: ['18%', '72%'] });

  return (
    <View style={styles.loader}>
      <Animated.View
        style={[
          styles.splashShell,
          {
            opacity: reveal,
            transform: [{ scale: reveal.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) }]
          }
        ]}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={`${label}. ${splashLoadingMessages[loadingIndex]}`}
      >
        <View style={styles.splashTop}>
          <Animated.View style={[styles.splashLogoWrap, { transform: [{ translateY: heroTranslate }] }]}>
            <View style={styles.splashLogoGlow} />
            <Image source={logo} style={styles.splashLogo} />
          </Animated.View>
          <Text style={styles.splashBrand}>CHOP ASAP</Text>
          <Text style={styles.splashTagline}>Fresh food, delivered fast.</Text>
        </View>

        <View style={styles.splashFoodStage}>
          <Animated.View style={[styles.splashFoodCard, styles.splashFoodCardLeft, { transform: [{ translateY: heroTranslate }] }]}>
            <Image source={imageSource(visibleProducts[0].imageUrl)} style={styles.splashFoodImage} />
            <Text style={styles.splashFoodLabel} numberOfLines={2}>{visibleProducts[0].name}</Text>
          </Animated.View>
          <Animated.View style={[styles.splashFoodCard, styles.splashFoodCardMain, { transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [-4, 5] }) }] }]}>
            <Image source={imageSource(visibleProducts[1].imageUrl)} style={styles.splashFoodImage} />
            <Text style={styles.splashFoodLabel} numberOfLines={2}>{visibleProducts[1].name}</Text>
          </Animated.View>
          <Animated.View style={[styles.splashFoodCard, styles.splashFoodCardRight, { transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [7, -5] }) }] }]}>
            <Image source={imageSource(visibleProducts[2].imageUrl)} style={styles.splashFoodImage} />
            <Text style={styles.splashFoodLabel} numberOfLines={2}>{visibleProducts[2].name}</Text>
          </Animated.View>
          <View style={styles.splashSteamOne} />
          <View style={styles.splashSteamTwo} />
        </View>

        <View style={styles.splashRouteBox}>
          <View style={styles.splashRouteRail}>
            <Animated.View style={[styles.splashRouteFill, { width: routeWidth }]} />
            <Animated.View style={[styles.splashScooter, { transform: [{ translateX: scooterTranslate }] }]}>
              <Ionicons name="bicycle" size={20} color="#fff" />
            </Animated.View>
          </View>
          <View style={styles.splashRouteMeta}>
            <View style={styles.splashRoutePill}><Ionicons name="restaurant-outline" size={14} color={brandRed} /><Text style={styles.splashRouteText}>Restaurants</Text></View>
            <View style={styles.splashRoutePill}><Ionicons name="home-outline" size={14} color="#19a463" /><Text style={styles.splashRouteText}>Doorstep</Text></View>
          </View>
        </View>

        <View style={styles.splashMessageBox}>
          <Text style={styles.splashMessage}>{splashMessages[messageIndex]}</Text>
          <Text style={styles.splashLoadingText}>{splashLoadingMessages[loadingIndex]}</Text>
          <View style={styles.splashProgressTrack}>
            <Animated.View style={[styles.splashProgressFill, { width: routeWidth }]} />
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

function LanguagePrompt({ visible, language, onChoose }) {
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={styles.languageCard}>
          <View style={styles.languageIcon}>
            <Ionicons name="language" size={30} color={brandRed} />
          </View>
          <Text style={styles.modalTitle}>{t(language, 'chooseLanguage')}</Text>
          <Text style={styles.mutedCenter}>{t(language, 'chooseLanguageHint')}</Text>
          <Pressable style={[styles.languageOption, language === 'en' && styles.languageOptionActive]} onPress={() => onChoose('en')}>
            <Text style={[styles.languageOptionText, language === 'en' && styles.languageOptionTextActive]}>English</Text>
          </Pressable>
          <Pressable style={[styles.languageOption, language === 'fr' && styles.languageOptionActive]} onPress={() => onChoose('fr')}>
            <Text style={[styles.languageOptionText, language === 'fr' && styles.languageOptionTextActive]}>Français</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function Field({ label, icon, style, ...props }) {
  return (
    <View style={[styles.field, style]}>
      <View style={styles.fieldLabelRow}>
        {icon ? <Ionicons name={icon} size={16} color="#5f6770" style={styles.fieldIcon} /> : null}
        <Text style={styles.fieldLabel}>{label}</Text>
      </View>
      <TextInput style={styles.input} placeholderTextColor="#9aa4ad" {...props} />
    </View>
  );
}

function MealCard({ item, favorite, onOpen, onFavorite, onShare, badge, highlighted, feed = false, cardStyle }) {
  const onAdd = useContext(CartActionsContext);
  return (
    <Pressable style={[styles.mealCard, highlighted && { borderColor: '#e9af59', backgroundColor: '#fffcf6' }, cardStyle]} onPress={() => onOpen(item)}>
      <Image source={imageSource(item.imageUrl, fallbackImage)} style={[styles.mealImage, feed && { height: 116, aspectRatio: undefined }]} />
      <Pressable style={styles.favoriteButton} accessibilityLabel="Toggle favourite" onPress={(event) => { event.stopPropagation(); onFavorite(item.id); }}>
        <Ionicons name={favorite ? 'heart' : 'heart-outline'} size={18} color={favorite ? brandRed : '#666'} />
      </Pressable>
      <View style={[styles.mealBody, feed && { padding: 10, flex: 1 }]}>
        {badge ? <Text style={styles.feedBadge}>{badge}</Text> : null}
        <Text style={[styles.mealName, feed && { fontSize: 14, lineHeight: 20, minHeight: 40 }]} numberOfLines={2}>{item.name}</Text>
        {!feed && <Text style={styles.mealMeta}>{item.category?.name || 'Kitchen'}</Text>}
        {feed && item.isAvailable === false ? <Text style={styles.mealMeta}>Currently unavailable</Text> : null}

        <View style={[styles.mealFooter, feed && { marginTop: 6 }]}>
          <Text style={styles.mealPrice}>{formatMoney(item.price)}</Text>
          {!feed && <Pressable style={styles.addCircle} accessibilityLabel={`Add ${item.name} to cart`} disabled={item.isAvailable === false} onPress={(event) => { event.stopPropagation(); mealVariations(item).length || !onAdd ? onOpen(item) : onAdd(item); }}><Ionicons name="add" size={20} color="#fff" /></Pressable>}
        </View>
        {feed && item.isAvailable !== false ? <Pressable style={styles.feedOrder} accessibilityLabel={`Order ${item.name}`} onPress={event => { event.stopPropagation(); onOpen(item); }}><Text style={styles.feedOrderText}>Order now</Text></Pressable> : null}
      </View>
    </Pressable>
  );
}

function MealDetail({ item, visible, customer, settings, language, onClose, onAdd, onShare, favorite, onFavorite, relatedItems = [], onOpenRelated }) {
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');
  const variations = mealVariations(item);
  const [variation, setVariation] = useState('');
  const [reviews, setReviews] = useState([]);
  const [showAllReviews, setShowAllReviews] = useState(false);

  useEffect(() => {
    setQuantity(1);
    setNote('');
    setVariation('');
    setShowAllReviews(false);
  }, [item?.id]);

  useEffect(() => {
    if (!visible || !item?.id) return;
    api.mealReviews(item.id)
      .then((data) => setReviews(data.items || []))
      .catch(() => setReviews(item.reviews || []));
  }, [visible, item?.id]);

  if (!item) return null;
  const price = mealPrice(item, variation);
  const visibleReviews = showAllReviews ? reviews : [];
  const averageRating = reviews.length
    ? (reviews.reduce((sum, review) => sum + Number(review.rating || 0), 0) / reviews.length).toFixed(1)
    : item.averageRating || 0;

  return (
    <Modal visible={visible} animationType="slide">
      <SafeAreaView style={styles.detailScreen}>
        <ScrollView contentContainerStyle={styles.detailContent}>
          <Image source={imageSource(item.imageUrl, fallbackImage)} style={styles.detailImage} />
          <Pressable style={[styles.detailIcon, styles.detailShare]} onPress={() => onShare(item)}>
            <Ionicons name="share-social-outline" size={22} color="#07142a" />
          </Pressable>
          <Pressable style={[styles.detailIcon, styles.detailFavorite]}  accessibilityLabel="Toggle favourite"  onPress={() => onFavorite(item.id)}>
            <Ionicons  name={favorite ? 'heart' : 'heart-outline'} size={22}  color={favorite ? brandRed : '#07142a'}  />
          </Pressable>
          <Pressable style={styles.detailIcon} onPress={onClose}>
            <Ionicons name="close" size={24} color="#07142a" />
          </Pressable>
          <View style={styles.detailBody}>
            <Text style={styles.detailTitle}>{item.name}</Text>
            <Text style={styles.detailPrice}>{formatMoney(price)}</Text>
            <View style={styles.restaurantInfoCard}>
              <Image source={logo} style={styles.restaurantLogo} />
              <View style={styles.restaurantInfoText}>
                <Text style={styles.restaurantName}>{settings?.restaurantName || 'ChopASAP'}</Text>
                <Text style={styles.restaurantMeta}>{t(language, 'restaurantKitchen')}</Text>
                <Text style={styles.restaurantMeta}>{settings?.restaurantLocation || defaultRestaurantLocation}</Text>
              </View>
              <View style={styles.openBadge}><Text style={styles.openBadgeText}>{settings?.publicOrdering === false ? 'Closed' : 'Open now'}</Text></View>
            </View>
            <Text style={styles.detailCopy}>{item.description || 'Freshly prepared ChopASAP meal served hot for reserve or delivery.'}</Text>
            {variations.length ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>{t(language, 'extrasAndVariations')}</Text>
                <Text style={styles.optionHelp}>{t(language, 'optionalAddons')}</Text>
                {variations.map((entry) => (
                  <Pressable key={entry.name} style={[styles.variationCard, variation === entry.name && styles.variationCardActive]} onPress={() => setVariation(variation === entry.name ? '' : entry.name)}>
                    <Ionicons name={variation === entry.name ? 'radio-button-on' : 'radio-button-off'} size={20} color={brandRed} />
                    <View style={styles.variationTextBox}>
                      <Text style={styles.optionText}>{entry.name}</Text>
                      <Text style={styles.mealMeta}>{formatMoney(entry.price ?? item.price)}</Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            ) : null}
            {/* <Pressable style={styles.secondaryButton} accessibilityLabel="Toggle favourite" onPress={() => onFavorite(item.id)}><Ionicons name={favorite ? 'heart' : 'heart-outline'} size={20} color={brandRed} /><Text style={styles.secondaryButtonText}>{favorite ? 'Saved to favourites' : 'Save to favourites'}</Text></Pressable> */}
            <View style={styles.specialInstructionsField}>
              <Text style={styles.fieldLabel}>Special preparation instructions</Text>
              <TextInput
                style={styles.specialInstructionsInput}
                value={note}
                onChangeText={setNote}
                multiline
                maxLength={500}
                placeholder="Less pepper, no onions?"
                placeholderTextColor="#9aa4ad"
              />
            </View>
            
            {relatedItems.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Related meals</Text>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.relatedMealRail}
                >
                  {relatedItems.map((meal) => (
                    <Pressable
                      key={meal.id}
                      style={styles.relatedMealCard}
                      accessibilityRole="button"
                      accessibilityLabel={`View ${meal.name}, ${fcfa(meal.price)}`}
                      onPress={() => onOpenRelated(meal)}
                    >
                    <Image
                      source={imageSource(meal.imageUrl, fallbackImage)}
                      style={styles.relatedMealImage}
                      resizeMode="cover"
                    />

                    <Text style={styles.relatedMealName} numberOfLines={2}>
                      {meal.name}
                    </Text>

                    <Text style={styles.relatedMealPrice}>
                      {fcfa(meal.price)}
                    </Text>
                    {meal.isAvailable === false && <Text style={styles.relatedMealStatus}>Unavailable</Text>}
                    </Pressable>
                  ))}
                  </ScrollView>
              </View>
            )}

            <View style={styles.reviewSection}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>  {t(language, 'mealReviews')} ({reviews.length}) </Text>
                <Text style={styles.reviewScore}>
                  {averageRating ? `${averageRating} ★` : 'No ratings'}
                </Text>
              </View>
              {reviews.length > 0 ? (
                <>
                  <Pressable  style={styles.seeReviewsButton} onPress={() => setShowAllReviews((current) => !current)}  >
                    <Text style={styles.seeReviewsButtonText}>
                      {showAllReviews ? 'Hide reviews' : 'See reviews'}
                    </Text>
                    <Ionicons
                      name={showAllReviews ? 'chevron-up' : 'chevron-down'}
                      size={18}
                      color={brandRed}
                    />
                  </Pressable>

                  {visibleReviews.map((review) => (
                    <View  key={review.id || `${review.customerName}-${review.createdAt}`}  style={styles.reviewCard}  >
                      <View style={styles.sectionHeaderRow}>
                        <Text style={styles.cardTitle}>{review.customerName}</Text>
                        <Text style={styles.reviewStars}>
                          {'★'.repeat(Number(review.rating || 0))}
                        </Text>
                      </View>
                  
                      {review.comment ? (
                        <Text style={styles.cardCopy}>{review.comment}</Text>
                      ) : null}
                    </View>
                  ))}
                </>
              ) : (
                <Text style={styles.cardCopy}>{t(language, 'noReviewsYet')}</Text>
              )}
            </View>
          </View>
        </ScrollView>
        <View style={styles.detailFooter}>
         <View style={styles.qtyBox}>
            <Pressable  style={styles.qtyControl}  onPress={() => setQuantity(Math.max(1, quantity - 1))} >
              <Ionicons name="remove" size={18} />
            </Pressable>
            <Text style={styles.qtyText}>{quantity}</Text>
            <Pressable style={styles.qtyControl} onPress={() => setQuantity(Math.min(99, quantity + 1))} >
              <Ionicons name="add" size={18} />
            </Pressable>
          </View>
          <Pressable style={[styles.primaryButton, styles.detailAddButton]} disabled={item.isAvailable === false} onPress={() => onAdd(item, quantity, variation, note)}>
            <Text style={styles.primaryButtonText}>{t('en', 'addToCart')} {formatMoney(price * quantity)}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

function MealSkeleton() {
  return <SafeAreaView style={{ flex: 1, backgroundColor: tokens.colors.background, padding: 16 }} accessibilityLabel="Loading meals" accessibilityRole="progressbar"><View style={{ height: 48, marginBottom: 24, borderRadius: 12, backgroundColor: tokens.colors.border }} /><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{[0,1,2,3,4,5].map(id => <View key={id} style={{ width: '48%', height: 200, borderRadius: 16, backgroundColor: '#fff', padding: 12 }}><View style={{ height: 120, borderRadius: 12, backgroundColor: tokens.colors.border }} /><View style={{ height: 16, marginTop: 16, borderRadius: 4, backgroundColor: tokens.colors.border }} /></View>)}</View></SafeAreaView>;
}

function StatPill({ icon, label, value }) {
  return (
    <View style={styles.statPill}>
      <Ionicons name={icon} size={21} color={brandRed} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function DriverGate({ code, setCode, saving, onSubmit, onCustomerMode }) {
  return (
    <View style={styles.gate}>
      <View style={styles.gateCard}>
        <View style={styles.driverGateHeader}>
          <Ionicons name="bicycle-outline" size={42} color="#fff" />
          <Text style={styles.gateTitle}>Delivery agent</Text>
          <Text style={styles.gateCopy}>Enter your driver code to see delivery requests assigned to you.</Text>
        </View>
        <View style={styles.formBody}>
          <Field label="Driver code" value={code} onChangeText={setCode} placeholder="DRV001" autoCapitalize="characters" />
          <Pressable style={[styles.primaryButton, (!code.trim() || saving) && styles.disabled]} disabled={!code.trim() || saving} onPress={onSubmit}>
            <Text style={styles.primaryButtonText}>{saving ? 'Checking...' : 'Open delivery requests'}</Text>
          </Pressable>
          <Pressable style={styles.driverModeButton} onPress={onCustomerMode}>
            <Ionicons name="person-outline" size={18} color={brandRed} />
            <Text style={styles.driverModeText}>Customer mode</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function DriverDashboard({ agent, requests, code, refreshing, savingId, driverPhoto, selectedOrder, driverTab, driverTrackingUpdates, setDriverTab, setSelectedOrder, driverDetailOpen, setDriverDetailOpen, setDriverTrackingUpdates, onRefresh, onAccept, onDeliver, onLogout, onPickPhoto, onUpdateTracking }) {
  const activeOrders = requests.filter((order) => !['DELIVERED', 'CANCELLED'].includes(order.status));
  const historyOrders = requests.filter((order) => ['DELIVERED', 'CANCELLED'].includes(order.status));
  const activeCount = activeOrders.length;
  const completedCount = historyOrders.filter((order) => order.status === 'DELIVERED').length;
  const earned = requests.reduce((sum, order) => sum + Number(order.driverCommission || 0), 0);
  const pendingEarnings = activeOrders.reduce((sum, order) => sum + Number(order.driverCommission || 0), 0);
  const rank = driverRanks.slice().reverse().find((entry) => completedCount >= entry.threshold) || driverRanks[0];
  const tabs = [
    { id: 'home', title: 'Home' },
    { id: 'active', title: 'Active' },
    { id: 'history', title: 'History' },
    { id: 'wallet', title: 'Wallet' },
    { id: 'profile', title: 'Profile' }
  ];
  const visibleOrders = driverTab === 'active' ? activeOrders : driverTab === 'history' ? historyOrders : requests;

  useEffect(() => {
    if (!selectedOrder) return;
    setDriverTrackingUpdates({
      latitude: String(selectedOrder.driverLatitude || ''),
      longitude: String(selectedOrder.driverLongitude || ''),
      status: selectedOrder.status || ''
    });
  }, [selectedOrder]);

  const renderOrderCard = (order) => {
    const status = order.status || 'PENDING';
    const canAccept = status === 'DRIVER_ASSIGNED';
    const canDeliver = ['DRIVER_TO_RESTAURANT', 'DRIVER_ARRIVED', 'PICKED_UP', 'OUT_FOR_DELIVERY', 'DRIVER_NEARBY'].includes(status);
    const commission = Number(order.driverCommission || Number(order.deliveryFee || 0) * 0.5);

    return (
      <Pressable key={order.id} style={styles.driverOrderCard} onPress={() => { setSelectedOrder(order); setDriverDetailOpen(true); }}>
        <View style={styles.orderCardTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.orderNo}>{order.orderNo}</Text>
            <Text style={styles.status}>{status.replaceAll('_', ' ')}</Text>
          </View>
          <Text style={styles.driverCommission}>{formatMoney(commission)}</Text>
        </View>
        <Text style={styles.orderMeta}>{order.customerName} - {order.customerPhone}</Text>
        <Text style={styles.orderMeta}>{order.deliveryAddress}</Text>
        <View style={styles.driverItemsBox}>
          {(order.items || []).slice(0, 3).map((item) => (
            <View key={item.id} style={styles.driverItemRow}>
              <Image source={imageSource(item.menuItem?.imageUrl || fallbackImage)} style={styles.driverItemImage} />
              <Text style={styles.driverItemName} numberOfLines={1}>{item.quantity} x {orderItemName(item)}</Text>
            </View>
          ))}
          {order.items?.length > 3 ? <Text style={styles.driverMoreItems}>+{order.items.length - 3} more items</Text> : null}
        </View>
        <View style={styles.driverActionRow}>
          {canAccept ? (
            <Pressable style={[styles.primaryButton, savingId === order.id && styles.disabled]} disabled={savingId === order.id} onPress={() => onAccept(order.id)}>
              <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
              <Text style={styles.primaryButtonText}>Accept delivery</Text>
            </Pressable>
          ) : null}
          {canDeliver ? (
            <Pressable style={[styles.primaryButton, savingId === order.id && styles.disabled]} disabled={savingId === order.id} onPress={() => onDeliver(order.id)}>
              <Ionicons name="flag-outline" size={18} color="#fff" />
              <Text style={styles.primaryButtonText}>Mark delivered</Text>
            </Pressable>
          ) : null}
          {!canAccept && !canDeliver ? <Text style={styles.driverHint}>Tap for details, then update status or location.</Text> : null}
        </View>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.appSafe}>
      <StatusBar style="dark" />
      <View style={styles.driverHeader}>
        <View style={styles.driverProfileRow}>
          <View style={styles.driverAvatarCard}>
            <Image source={imageSource(driverPhoto, logo)} style={styles.driverAvatar} />
          </View>
          <View style={styles.driverHeaderDetails}>
            <Text style={styles.brand}>CHOP ASAP</Text>
            <Text style={styles.driverHeaderTitle}>{agent?.name || 'Delivery agent'}</Text>
            <Text style={styles.driverHeaderMeta}>Code {agent?.code || code}</Text>
            <Text style={styles.driverBadge}>{rank.title}</Text>
            <Text style={styles.driverBadgeMeta}>{rank.next}</Text>
          </View>
        </View>
        <Pressable style={styles.headerIconButton} onPress={onLogout}>
          <Ionicons name="swap-horizontal-outline" size={22} color="#171B25" />
        </Pressable>
      </View>

      <ScrollView
        style={styles.content}
        contentContainerStyle={[styles.contentBody, { paddingBottom: 150 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[brandRed]} tintColor={brandRed} />}
      >
        <View style={styles.driverStatsRow}>
          <View style={styles.driverStatCard}>
            <Text style={styles.driverStatValue}>{activeCount}</Text>
            <Text style={styles.driverStatLabel}>Active</Text>
          </View>
          <View style={styles.driverStatCard}>
            <Text style={styles.driverStatValue}>{completedCount}</Text>
            <Text style={styles.driverStatLabel}>Delivered</Text>
          </View>
          <View style={styles.driverStatCard}>
            <Text style={styles.driverStatValue}>{formatMoney(pendingEarnings)}</Text>
            <Text style={styles.driverStatLabel}>Pending earnings</Text>
          </View>
        </View>

        {driverTab === 'home' ? (
          <View>
            <Text style={styles.pageTitle}>Agent dashboard</Text>
            <View style={styles.supportCard}>
              <Ionicons name="rocket-outline" size={28} color={brandRed} />
              <Text style={styles.supportTitle}>Ready for delivery</Text>
              <Text style={styles.supportText}>Switch tabs to manage active orders, review delivery history, update your wallet, or manage your profile.</Text>
            </View>
            <View style={styles.driverHomeGrid}>
              <View style={styles.driverMetricCard}>
                <Text style={styles.driverMetricValue}>{requests.length}</Text>
                <Text style={styles.driverMetricLabel}>Total orders</Text>
              </View>
              <View style={styles.driverMetricCard}>
                <Text style={styles.driverMetricValue}>{formatMoney(earned)}</Text>
                <Text style={styles.driverMetricLabel}>Total commission</Text>
              </View>
            </View>
          </View>
        ) : null}

        {driverTab === 'active' ? (
          <View>
            <Text style={styles.pageTitle}>Active deliveries</Text>
            {visibleOrders.length ? visibleOrders.map(renderOrderCard) : (
              <View style={styles.supportCard}>
                <Ionicons name="bicycle-outline" size={32} color={brandRed} />
                <Text style={styles.supportTitle}>No active orders</Text>
                <Text style={styles.supportText}>Keep your status ready and pull to refresh for new assigned jobs.</Text>
              </View>
            )}
          </View>
        ) : null}

        {driverTab === 'history' ? (
          <View>
            <Text style={styles.pageTitle}>Delivery history</Text>
            {visibleOrders.length ? visibleOrders.map(renderOrderCard) : (
              <View style={styles.supportCard}>
                <Ionicons name="time-outline" size={32} color={brandRed} />
                <Text style={styles.supportTitle}>No completed deliveries yet</Text>
                <Text style={styles.supportText}>Start your first delivery and it will appear here.</Text>
              </View>
            )}
          </View>
        ) : null}

        {driverTab === 'wallet' ? (
          <View>
            <Text style={styles.pageTitle}>Wallet</Text>
            <View style={styles.walletCard}>
              <Text style={styles.walletLabel}>Available balance</Text>
              <Text style={styles.walletBalance}>{formatMoney(earned)}</Text>
              <Text style={styles.walletText}>Withdrawals and payout details are managed by the ChopASAP operations team.</Text>
            </View>
            <View style={styles.walletCard}> 
              <Text style={styles.walletLabel}>Pending pay</Text>
              <Text style={styles.walletBalance}>{formatMoney(pendingEarnings)}</Text>
              <Text style={styles.walletText}>Orders currently in transit or waiting settlement.</Text>
            </View>
          </View>
        ) : null}

        {driverTab === 'profile' ? (
          <View>
            <Text style={styles.pageTitle}>Profile</Text>
            <View style={styles.driverProfileCard}>
              <View style={styles.driverProfileHeader}>
                <View style={styles.driverProfileAvatarWrapper}>
                  <Image source={imageSource(driverPhoto, logo)} style={styles.driverAvatarLarge} />
                </View>
                <View style={styles.driverProfileHeaderText}>
                  <Text style={styles.driverProfileTitle}>{agent?.name || 'Driver profile'}</Text>
                  <Text style={styles.driverProfileSubtitle}>{agent?.phone || 'No phone number'}</Text>
                </View>
              </View>
              <View style={styles.driverProfileStatsRow}>
                <View style={styles.driverProfileStatCard}>
                  <Text style={styles.driverProfileStatValue}>{code}</Text>
                  <Text style={styles.driverProfileStatLabel}>Driver code</Text>
                </View>
                <View style={styles.driverProfileStatCard}>
                  <Text style={styles.driverProfileStatValue}>{rank.title}</Text>
                  <Text style={styles.driverProfileStatLabel}>Rank</Text>
                </View>
              </View>
              <View style={styles.driverProfileDetailsRow}>
                <View style={styles.driverProfileDetailItem}>
                  <Text style={styles.driverProfileLabel}>Next target</Text>
                  <Text style={styles.driverProfileValue}>{rank.next}</Text>
                </View>
                <View style={styles.driverProfileDetailItem}>
                  <Text style={styles.driverProfileLabel}>Completed</Text>
                  <Text style={styles.driverProfileValue}>{completedCount}</Text>
                </View>
              </View>
              <Pressable style={styles.primaryButton} onPress={onPickPhoto}>
                <Ionicons name="camera-outline" size={18} color="#fff" />
                <Text style={styles.primaryButtonText}>Upload profile image</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.driverBottomNav}>
        {tabs.map((tabItem) => {
          const iconName = tabItem.id === 'home' ? 'home-outline'
            : tabItem.id === 'active' ? 'bicycle-outline'
            : tabItem.id === 'history' ? 'time-outline'
            : tabItem.id === 'wallet' ? 'wallet-outline'
            : 'person-outline';
          const active = driverTab === tabItem.id;
          return (
            <Pressable
              key={tabItem.id}
              style={[styles.driverBottomNavButton, active && styles.driverBottomNavButtonActive]}
              onPress={() => setDriverTab(tabItem.id)}
            >
              <Ionicons name={iconName} size={20} color={active ? brandRed : '#5f6770'} />
              <Text style={[styles.driverBottomNavText, active && styles.driverBottomNavTextActive]}>{tabItem.title}</Text>
            </Pressable>
          );
        })}
      </View>

      <Modal visible={Boolean(driverDetailOpen && selectedOrder)} transparent animationType="slide">
        <View style={styles.overlay}>
          <View style={styles.orderDetailModal}>
            <ScrollView style={{ width: '100%' }} contentContainerStyle={{ gap: 12 }}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Order details</Text>
                <Pressable onPress={() => { setDriverDetailOpen(false); setSelectedOrder(null); }}>
                  <Ionicons name="close" size={24} color="#171B25" />
                </Pressable>
              </View>
              <Text style={styles.orderMeta}>Order {selectedOrder?.orderNo}</Text>
              <Text style={styles.orderMeta}>{deliveryStatusLabels[selectedOrder?.status] || selectedOrder?.status}</Text>
              <Text style={styles.orderMeta}>{selectedOrder?.customerName} • {selectedOrder?.customerPhone}</Text>
              <Text style={styles.orderMeta}>{selectedOrder?.deliveryAddress}</Text>
              <View style={styles.driverItemsBox}>
                {(selectedOrder?.items || []).map((item) => (
                  <View key={item.id} style={styles.driverItemRow}>
                    <Text style={styles.driverItemName}>{item.quantity} x {orderItemName(item)}</Text>
                    <Text style={styles.driverCommission}>{formatMoney(orderItemTotal(item))}</Text>
                  </View>
                ))}
              </View>
              {trackingMapUrl(selectedOrder) ? (
                <Image source={imageSource(trackingMapUrl(selectedOrder))} style={styles.mapPreview} />
              ) : null}
              <View style={styles.field}> 
                <Text style={styles.fieldLabel}>Driver latitude</Text>
                <TextInput style={styles.input} value={driverTrackingUpdates.latitude} onChangeText={(value) => setDriverTrackingUpdates((current) => ({ ...current, latitude: value }))} keyboardType="numeric" />
              </View>
              <View style={styles.field}> 
                <Text style={styles.fieldLabel}>Driver longitude</Text>
                <TextInput style={styles.input} value={driverTrackingUpdates.longitude} onChangeText={(value) => setDriverTrackingUpdates((current) => ({ ...current, longitude: value }))} keyboardType="numeric" />
              </View>
              <View style={styles.field}> 
                <Text style={styles.fieldLabel}>Delivery status</Text>
                <TextInput style={styles.input} value={driverTrackingUpdates.status} onChangeText={(value) => setDriverTrackingUpdates((current) => ({ ...current, status: value }))} placeholder="e.g. OUT_FOR_DELIVERY" />
              </View>
              <Pressable style={styles.primaryButton} onPress={onUpdateTracking}>
                <Ionicons name="location-outline" size={18} color="#fff" />
                <Text style={styles.primaryButtonText}>Update location</Text>
              </Pressable>
              <Pressable style={[styles.softButton, { marginTop: 8 }]} onPress={() => { setDriverDetailOpen(false); setSelectedOrder(null); }}>
                <Text style={styles.softButtonText}>Close</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function MealGreetingSlider() {
  const [index, setIndex] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(true);
  const transition = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (mounted) setReduceMotion(value);
    }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { mounted = false; subscription.remove(); };
  }, []);
  useEffect(() => {
    transition.setValue(1);
    if (reduceMotion) return;
    const timer = setInterval(() => {
      Animated.timing(transition, { toValue: 0, duration: 220, useNativeDriver: true }).start(({ finished }) => {
        if (!finished) return;
        setIndex(current => (current + 1) % mealGreetings.length);
        Animated.timing(transition, { toValue: 1, duration: 320, useNativeDriver: true }).start();
      });
    }, 4000);
    return () => { clearInterval(timer); transition.stopAnimation(); };
  }, [reduceMotion, transition]);
  return (
    <View style={styles.welcome}>
      <Animated.View style={{ opacity: transition, transform: [{ translateY: transition.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>
        <Text style={styles.greetingTitle}>{mealGreetings[index].text}</Text>
      </Animated.View>
      <View style={styles.greetingDots} accessible={false} importantForAccessibility="no-hide-descendants">
        {mealGreetings.map((greeting, position) => <View key={greeting.language} style={[styles.greetingDot, position === index && styles.greetingDotActive]} />)}
      </View>
    </View>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts(appFonts);
  if (!fontsLoaded && !fontError) return <View style={{ flex: 1, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Image source={require('./assets/auth-cart.png')} style={{ width: 150, height: 101 }} /></View>;
  return <SafeAreaProvider initialMetrics={initialWindowMetrics}><AppContent /></SafeAreaProvider>;
}

function AppContent() {
  const orderSubmittingRef = useRef(false);
  const orderAttemptRef = useRef(null);
  const [language, setLanguage] = useState('en');
  const [languagePrompt, setLanguagePrompt] = useState(false);
  const [appMode, setAppMode] = useState('customer');
  const [driverCode, setDriverCode] = useState('');
  const [driverAgent, setDriverAgent] = useState(null);
  const [driverRequests, setDriverRequests] = useState([]);
  const [driverSavingId, setDriverSavingId] = useState('');
  const [driverTab, setDriverTab] = useState('home');
  const [selectedDriverOrder, setSelectedDriverOrder] = useState(null);
  const [driverPhoto, setDriverPhoto] = useState(null);
  const [driverTrackingUpdates, setDriverTrackingUpdates] = useState({ latitude: '', longitude: '', status: '' });
  const [driverDetailOpen, setDriverDetailOpen] = useState(false);
  const [tab, setTab] = useState('home');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  // const [readNotificationIds, setReadNotificationIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [customer, setCustomer] = useState(null);
  const [serviceToastVisible, setServiceToastVisible] = useState(false);
  const serviceToastTimerRef = useRef(null);
  const [customerForm, setCustomerForm] = useState({ name: '', phone: '', address: '', email: '', region: '', city: '', referralCode: '' });
  const [items, setItems] = useState([]);
  const [menuCategories, setMenuCategories] = useState([]);
  const [settings, setSettings] = useState({});
  const [promotions, setPromotions] = useState([]);
  const [marketing, setMarketing] = useState({ items: [], hero: null, floatingRewards: [], flashDeal: null });
  const [splashProducts, setSplashProducts] = useState(() => freshSplashProducts(defaultSplashProducts, 9));
  const [flashSale, setFlashSale] = useState(null);
  const [orders, setOrders] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [ordersHasMore, setOrdersHasMore] = useState(false);
  const [loadingMoreOrders, setLoadingMoreOrders] = useState(false);
  const [notificationsHasMore, setNotificationsHasMore] = useState(false);
  const [loadingMoreNotifications, setLoadingMoreNotifications] = useState(false);
  const [activeOrders, setActiveOrders] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [search, setSearch] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Filters currently selected by the user in the dropdown
  const [draftCategories, setDraftCategories] = useState([]);
  const [draftMinPrice, setDraftMinPrice] = useState('');
  const [draftMaxPrice, setDraftMaxPrice] = useState('');
  // Filters that have been applied to the menu
  const [appliedCategories, setAppliedCategories] = useState([]);
  const [appliedMinPrice, setAppliedMinPrice] = useState('');
  const [appliedMaxPrice, setAppliedMaxPrice] = useState('');
  const [cart, setCart] = useState([]);
  const [selectedMeal, setSelectedMeal] = useState(null);
  const [recentMealIds, setRecentMealIds] = useState([]);
  const [menuError, setMenuError] = useState('');
  const ordersCursorRef = useRef(null);
  const ordersHasMoreRef = useRef(false);
  const ordersLoadingRef = useRef(false);
  const notificationsCursorRef = useRef(null);
  const notificationsHasMoreRef = useRef(false);
  const notificationsLoadingRef = useRef(false);
  const openMeal = item => {
    setSelectedMeal(item);
    setRecentMealIds(current => [item.id, ...current.filter(id => id !== item.id)].slice(0, 6));
    api.recordMealView(item.id)
      .then(({ viewCount }) => setItems(current => current.map(meal => meal.id === item.id ? { ...meal, viewCount } : meal)))
      .catch(() => Alert.alert('ChopASAP', 'Could not update meal view count.'));
  };
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutSuccess, setCheckoutSuccess] = useState(null);
  const [checkoutStep, setCheckoutStep] = useState('cart');
  const [usePoints, setUsePoints] = useState(false);
  const [useMonthlyReward, setUseMonthlyReward] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [homeCategoryLimit, setHomeCategoryLimit] = useState(3);
  const [reservationOpen, setReservationOpen] = useState(false);
  const [promotionOpen, setPromotionOpen] = useState(false);
  const [rewardOpen, setRewardOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [privacyPolicyOpen, setPrivacyPolicyOpen] = useState(false);
  const [flashSaleOpen, setFlashSaleOpen] = useState(false);
  const [fulfillment, setFulfillment] = useState('delivery');
  const [orderForm, setOrderForm] = useState({ customerName: '', customerPhone: '', customerEmail: '', deliveryAddress: '', deliveryNote: '', isGift: false, recipientName: '', recipientPhone: '', recipientAddress: '' });
  const [reservationForm, setReservationForm] = useState(emptyReservationForm);
  const [promotionForm, setPromotionForm] = useState(emptyPromotionForm);
  const [profileTab, setProfileTab] = useState('referral');
  const [refreshing, setRefreshing] = useState(false);
  const [orderStatusFilter, setOrderStatusFilter] = useState('ALL');
  const [rewardClaimingId, setRewardClaimingId] = useState('');
  const [rewardClaim, setRewardClaim] = useState(null);
  const activeOrderPulse = useRef(new Animated.Value(1)).current;
  const rewardBurst = useRef(new Animated.Value(0)).current;
  const socketRef = useRef(null);
  const driverCodeRef = useRef('');
  const driverAgentRef = useRef(null);

  useEffect(() => {
    if (serviceToastTimerRef.current) clearTimeout(serviceToastTimerRef.current);
    serviceToastTimerRef.current = null;
    if (!customer || !isYaoundeLocation(customer.region, customer.city)) {
      setServiceToastVisible(false);
      return undefined;
    }

    setServiceToastVisible(true);
    serviceToastTimerRef.current = setTimeout(() => {
      serviceToastTimerRef.current = null;
      setServiceToastVisible(false);
    }, 3000);
    return () => {
      if (serviceToastTimerRef.current) clearTimeout(serviceToastTimerRef.current);
      serviceToastTimerRef.current = null;
    };
  }, [customer?.id, customer?.region, customer?.city]);

  const dismissServiceToast = () => {
    if (serviceToastTimerRef.current) clearTimeout(serviceToastTimerRef.current);
    serviceToastTimerRef.current = null;
    setServiceToastVisible(false);
  };

  const priceBounds = useMemo(() => {
    const prices = items
      .map(item => Number(item.price)) .filter(price => Number.isFinite(price));
    return {
      min: prices.length ? Math.min(...prices) : 0, max: prices.length ? Math.max(...prices) : 0,
    };
  }, [items]);
  const filteredItems = useMemo(() => {
  const minPrice = appliedMinPrice.trim() === '' ? null : Number(appliedMinPrice);
  const maxPrice = appliedMaxPrice.trim() === '' ? null : Number(appliedMaxPrice);
  return items.filter(item => {
    const itemPrice = Number(item.price);
    const matchesCategory = appliedCategories.length === 0 || appliedCategories.includes(item.category?.name);
    const matchesMinPrice = minPrice === null || itemPrice >= minPrice;
    const matchesMaxPrice = maxPrice === null || itemPrice <= maxPrice;
    const matchesSearch = `${item.name} ${item.category?.name || ''}`   .toLowerCase()   .includes(search.toLowerCase());
    return (
      matchesCategory &&
      matchesMinPrice &&
      matchesMaxPrice &&
      matchesSearch
    );
  });
  }, [
    items,
    search,
    appliedCategories,
    appliedMinPrice,
    appliedMaxPrice,
  ]);
  const hasAppliedFilters = appliedCategories.length > 0 || appliedMinPrice !== '' || appliedMaxPrice !== '';
  const toggleDraftCategory = (categoryName) => { setDraftCategories(current => current.includes(categoryName) ? current.filter(name => name !== categoryName) : [...current, categoryName] ); };
  const toggleFilters = () => {
    if (!filtersOpen) {
      // Restore the last applied filters when opening the dropdown
      setDraftCategories(appliedCategories);
      setDraftMinPrice(appliedMinPrice);
      setDraftMaxPrice(appliedMaxPrice);
    }
    setFiltersOpen(current => !current);
  };
  const applyFilters = () => { const min = draftMinPrice.trim() === '' ? null : Number(draftMinPrice); const max = draftMaxPrice.trim() === '' ? null : Number(draftMaxPrice);
    if ( min !== null && max !== null && min > max ) {
      Alert.alert(
        'Invalid price range',
        'The minimum price cannot be greater than the maximum price.'
      );
      return;
    } 
    setAppliedCategories(draftCategories);
    setAppliedMinPrice(draftMinPrice);
    setAppliedMaxPrice(draftMaxPrice);
    setFiltersOpen(false);
  };

  const clearAllFilters = () => {
    setDraftCategories([]);
    setDraftMinPrice('');
    setDraftMaxPrice('');
    setAppliedCategories([]);
    setAppliedMinPrice('');
    setAppliedMaxPrice('');
    setFiltersOpen(false);
  };
  const favoriteItems = useMemo(() => items.filter((item) => favorites.includes(item.id)), [items, favorites]);
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const deliveryFee = fulfillment === 'delivery' ? Number(settings.deliveryFee || 0) : 0;
  const serviceFee = Number(settings.serviceFee || 0);
  const pointsBalance = Number(customer?.points || 0);
  const loyaltyPricing = loyaltyQuote({
    subtotal,
    deliveryFee,
    points: usePoints && pointsBalance >= loyaltyRules.minimumRedemption ? pointsBalance : 0,
    useMonthlyReward
  });
  const total = loyaltyPricing.total + serviceFee;
  const referralLink = customer?.referralCode ? `${portalUrl}/?ref=${customer.referralCode}` : '';
  const rank = RewardRank(customer?.points);
  const activeOrderCount = activeOrders.filter((order) => !['DELIVERED', 'CANCELLED'].includes(order.status)).length;

  useEffect(() => {
    bootstrap();
  }, []);

  useEffect(() => {
    driverCodeRef.current = driverCode;
  }, [driverCode]);

  useEffect(() => {
    driverAgentRef.current = driverAgent;
  }, [driverAgent]);

  useEffect(() => {
    const socketUrl = API_URL.replace(/\/api\/?$/, '');
    const socket = io(socketUrl, { transports: ['websocket'], reconnection: true, reconnectionAttempts: Infinity });
    socketRef.current = socket;
    socket.on('order:updated', (order) => {
      setSelectedOrder((current) => (current?.id === order.id ? { ...current, ...order } : current));
      setOrders((current) => current.map((entry) => (entry.id === order.id ? { ...entry, ...order } : entry)));
      setDriverRequests((current) => {
        if (!current.some((entry) => entry.id === order.id)) return current;
        return current.map((entry) => (entry.id === order.id ? { ...entry, ...order } : entry));
      });
      setActiveOrders((current) => {
        const next = current.map((entry) => (entry.id === order.id ? { ...entry, ...order } : entry));
        if (next.some((entry) => entry.id === order.id)) return next;
        return ['DELIVERED', 'CANCELLED'].includes(order.status) ? next : [order, ...next].slice(0, 10);
      });
    });
    socket.on('dispatch:order-updated', (order) => {
      setDriverRequests((current) => {
        const currentDriverCode = driverCodeRef.current;
        const currentAgent = driverAgentRef.current;
        const belongsToDriver = order.deliveryAgent?.code === currentDriverCode || order.deliveryAgent?.id === currentAgent?.id || order.deliveryAgentId === currentAgent?.id;
        const isClosed = ['DELIVERED', 'CANCELLED'].includes(order.status);
        const exists = current.some((entry) => entry.id === order.id);
        if (!belongsToDriver) return exists ? current.filter((entry) => entry.id !== order.id) : current;
        if (isClosed) return current.map((entry) => (entry.id === order.id ? { ...entry, ...order } : entry));
        return exists ? current.map((entry) => (entry.id === order.id ? { ...entry, ...order } : entry)) : [order, ...current];
      });
    });
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !selectedOrder?.id) return undefined;
    socket.emit('order:join', { id: selectedOrder.id, token: customer?.sessionToken });
    return () => socket.emit('order:leave', selectedOrder.id);
  }, [selectedOrder?.id, customer?.sessionToken]);

  useEffect(() => {
    if (!activeOrderCount) return undefined;
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(activeOrderPulse, { toValue: 0.35, duration: 650, useNativeDriver: true }),
        Animated.timing(activeOrderPulse, { toValue: 1, duration: 650, useNativeDriver: true })
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [activeOrderCount, activeOrderPulse]);

  useEffect(() => {
    AsyncStorage.setItem(favoritesKey, JSON.stringify(favorites));
  }, [favorites]);

  useEffect(() => {
    AsyncStorage.setItem(activeOrdersKey, JSON.stringify(activeOrders.slice(0, 10)));
  }, [activeOrders]);

  useEffect(() => {
    if (!activeOrders.length) return undefined;
    const timer = setInterval(async () => {
      const trackable = activeOrders.filter((order) => order.id && !['DELIVERED', 'CANCELLED'].includes(order.status));
      if (!trackable.length) return;
      const refreshed = await Promise.all(trackable.map((order) => api.order(order.id).catch(() => order)));
      const newlyDelivered = refreshed.some(latest => latest.status === 'DELIVERED'
        && activeOrders.find(order => order.id === latest.id)?.status !== 'DELIVERED');
      setActiveOrders((current) =>
        current.map((order) => refreshed.find((entry) => entry.id === order.id) || order)
      );
      if (newlyDelivered && customer?.id) await loadOrders(customer.id);
    }, 30000);
    return () => clearInterval(timer);
  }, [activeOrders]);

  const bootstrap = async () => {
    try {
      const [savedCustomer, savedFavorites, savedLanguage, savedActiveOrders, dismissedFlashSale, savedMode, savedDriverCode, savedDriverPhoto, savedSplashProducts, initialUrl] = await Promise.all([
        AsyncStorage.getItem(customerKey),
        AsyncStorage.getItem(favoritesKey),
        AsyncStorage.getItem(languageKey),
        AsyncStorage.getItem(activeOrdersKey),
        AsyncStorage.getItem(flashSaleDismissedKey),
        AsyncStorage.getItem(appModeKey),
        AsyncStorage.getItem(driverCodeKey),
        AsyncStorage.getItem(driverPhotoKey),
        AsyncStorage.getItem(splashProductsKey),
        Linking.getInitialURL()
      ]);

      const initialUrlParams = initialUrl
      ? Linking.parse(initialUrl).queryParams || {}
      : {};

      const nextLanguage = savedLanguage || 'en';
      setLanguage(nextLanguage);
      setLanguagePrompt(!savedLanguage);
      if (savedMode === 'driver') setAppMode('driver');
      if (savedDriverCode) {
        setDriverCode(savedDriverCode);
        if (savedMode === 'driver') {
          loadDriverRequests(savedDriverCode).catch(() => {});
        }
      }
      if (savedDriverPhoto) {
        setDriverPhoto(JSON.parse(savedDriverPhoto));
      }
      if (savedFavorites) setFavorites(JSON.parse(savedFavorites));
      if (savedActiveOrders) setActiveOrders(JSON.parse(savedActiveOrders));
      if (savedSplashProducts) {
        const parsedProducts = JSON.parse(savedSplashProducts);
        if (Array.isArray(parsedProducts) && parsedProducts.some(validProductImage)) {
          setSplashProducts(parsedProducts);
        }
      }
      if (savedCustomer) {
        const parsed = JSON.parse(savedCustomer);
        setCustomerToken(parsed.sessionToken);
        setCustomer(parsed);
        setCustomerForm({ name: parsed.name || '', phone: parsed.phone || '', email: parsed.email || '', address: parsed.address || '', region: parsed.region || '', city: parsed.city || '', profileImageUrl: parsed.profileImageUrl || '', referralCode: parsed.referralCode || '' });
        refreshCustomer(parsed)
          .then((freshCustomer) => loadOrders(freshCustomer?.id || parsed.id))
          .catch(() => loadOrders(parsed.id));
      } else {
        const params = initialUrlParams;
        setCustomerForm((current) => ({ ...current, referralCode: params.ref || '' }));
      }

      const [menuData, settingsData, promotionData, marketingData, flashSaleData] = await Promise.all([
        api.menu(),
        api.settings().catch(() => ({})),
        api.promotions().catch(() => ({ items: [] })),
        api.marketing().catch(() => ({ items: [], hero: null, floatingRewards: [], flashDeal: null })),
        api.flashSale().catch(() => ({ item: null }))
      ]);
      setMenuError('');
      setItems(menuData.items || []);
      const nextSplashProducts = menuSplashProducts(menuData.items || []);
      if (nextSplashProducts.length) {
        setSplashProducts(nextSplashProducts);
        AsyncStorage.setItem(splashProductsKey, JSON.stringify(nextSplashProducts.slice(0, 24))).catch(() => {});
      }
      setMenuCategories(menuData.categories || []);
      setSettings(settingsData || {});
      setPromotions(promotionData.items || []);
      setMarketing(marketingData || { items: [], hero: null, floatingRewards: [], flashDeal: null });
      setFlashSale(flashSaleData.item || null);
      if (flashSaleData.item?.id && dismissedFlashSale !== flashSaleData.item.id) {
        setFlashSaleOpen(true);
      }
      const mealId = initialUrlParams.meal;
      if (mealId) {
        const sharedMeal = (menuData.items || []).find((item) => item.id === mealId);
        if (sharedMeal) openMeal(sharedMeal);
      }
    } catch (error) {
        console.error('App bootstrap failed:', error);
        setMenuError('We could not load the menu. Check your connection and try again.');
  } finally {
      setLoading(false);
    }
  };

  const chooseLanguage = async (nextLanguage) => {
    setLanguage(nextLanguage);
    setLanguagePrompt(false);
    await AsyncStorage.setItem(languageKey, nextLanguage);
  };

  const saveCustomer = async (nextCustomer) => {
    const saved = { sessionToken: customer?.sessionToken, ...nextCustomer, orderCount: nextCustomer.orderCount || 0 };
    setCustomerToken(saved.sessionToken);
    setCustomer(saved);
    setCustomerForm({ name: saved.name || '', phone: saved.phone || '', email: saved.email || '', address: saved.address || '', region: saved.region || '', city: saved.city || '', profileImageUrl: saved.profileImageUrl || '', referralCode: saved.referralCode || '' });
    setOrderForm((current) => ({
      ...current,
      customerName: saved.name || current.customerName,
      customerPhone: saved.phone || current.customerPhone,
      customerEmail: saved.email || current.customerEmail,
      deliveryAddress: saved.address || current.deliveryAddress
    }));
    await AsyncStorage.setItem(customerKey, JSON.stringify(saved));
  };

  const refreshCustomer = async (currentCustomer = customer) => {
    if (!currentCustomer?.id) return null;
    const response = await api.customer(currentCustomer.id);
    await saveCustomer(response);
    return response;
  };

  const submitCustomerLogin = async () => {
    const phone = normalizeCameroonPhone(customerForm.phone);
    if (!customerForm.name.trim()) return Alert.alert('ChopASAP', 'Enter your name to log in.');
    if (!phone) return Alert.alert('ChopASAP', PHONE_MESSAGE);
    setSaving(true);
    try {
      const response = await api.customerSession({ name: customerForm.name.trim(), phone });
      await saveCustomer(response);
      await refreshApp();
      setTab('home');
    } catch (error) {
      Alert.alert('ChopASAP', error.message);
    } finally {
      setSaving(false);
    }
  };

  const submitCustomerRegistration = async () => {
    if (!customerForm.region || !customerForm.city) {
      return Alert.alert('ChopASAP', 'Select your region and city to create your account.');
    }
    setSaving(true);
    try {
      const response = await api.registerCustomer(customerForm);
      await saveCustomer(response);
      await refreshApp();
      setTab('home');
    } catch (error) {
      Alert.alert('ChopASAP', error.message);
    } finally {
      setSaving(false);
    }
  };
  const loadOrders = async (customerId = customer?.id) => {
    if (!customerId) return;
    try {
      const response = await api.customerOrders(customerId);
      setOrders(response.items || []);
      ordersCursorRef.current = response.nextCursor || null;
      ordersHasMoreRef.current = Boolean(response.hasMore);
      setOrdersHasMore(ordersHasMoreRef.current);
      if (response.customer) await saveCustomer(response.customer);
    } catch {
      Alert.alert('ChopASAP', 'Could not load your order history.');
    }
  };
  const loadMoreOrders = async () => {
    if (!customer?.id || !ordersHasMoreRef.current || ordersLoadingRef.current || !ordersCursorRef.current) return;
    ordersLoadingRef.current = true;
    setLoadingMoreOrders(true);
    try {
      const response = await api.customerOrders(customer.id, ordersCursorRef.current);
      setOrders(current => {
        const existingIds = new Set(current.map(order => order.id));
        return [...current, ...(response.items || []).filter(order => !existingIds.has(order.id))];
      });
      ordersCursorRef.current = response.nextCursor || null;
      ordersHasMoreRef.current = Boolean(response.hasMore);
      setOrdersHasMore(ordersHasMoreRef.current);
    } catch (error) {
      Alert.alert('ChopASAP', error.message || 'Could not load more orders.');
    } finally {
      ordersLoadingRef.current = false;
      setLoadingMoreOrders(false);
    }
  };
  const loadNotifications = async (customerId = customer?.id, cursor = null, append = false) => {
    if (!customerId || notificationsLoadingRef.current) return;
    notificationsLoadingRef.current = true;
    if (append) setLoadingMoreNotifications(true);
    try {
      const response = await api.customerNotifications(customerId, cursor);
      setNotifications(current => {
        if (!append) return response.items || [];
        const existingIds = new Set(current.map(notification => notification.id));
        return [...current, ...(response.items || []).filter(notification => !existingIds.has(notification.id))];
      });
      notificationsCursorRef.current = response.nextCursor || null;
      notificationsHasMoreRef.current = Boolean(response.hasMore);
      setNotificationsHasMore(notificationsHasMoreRef.current);
    } catch (error) {
      Alert.alert('ChopASAP', error.message || 'Could not load notifications.');
    } finally {
      notificationsLoadingRef.current = false;
      setLoadingMoreNotifications(false);
    }
  };
  const loadMoreNotifications = () => {
    if (!notificationsHasMoreRef.current || notificationsLoadingRef.current || !notificationsCursorRef.current) return;
    loadNotifications(customer?.id, notificationsCursorRef.current, true);
  };
  const openNotification = async (notification) => {
    try {
      // Mark the notification as read only if it is unread.
      if (!notification.readAt) {
        await api.markNotificationRead(notification.id);
        const now = new Date().toISOString();
        setNotifications(current => current.map(item => item.id === notification.id ? { ...item, readAt: now, openedAt: now, clickedAt: now } : item));
      }
      if (!notification.onlineOrder?.id) return;
      const updatedOrder = await api.order(notification.onlineOrder.id);
      setNotificationsOpen(false);
      setSelectedOrder(updatedOrder);
      setTab('orders');
    } catch (error) {
      Alert.alert(
        'ChopASAP',
       error.message || 'Unable to open this notification. Please try again.'
      );
    }
  };

  useEffect(() => {
    if (customer?.id) loadNotifications(customer.id);
  }, [customer?.id]);

  useEffect(() => {
    if (notificationsOpen && customer?.id) loadNotifications(customer.id);
  }, [notificationsOpen, customer?.id]);

  useEffect(() => {
    if (tab === 'orders' && orderStatusFilter !== 'ALL' && ordersHasMore
      && !orders.some(order => (order.status || 'PENDING') === orderStatusFilter)) {
      loadMoreOrders();
    }
  }, [tab, orderStatusFilter, orders.length, ordersHasMore, loadMoreOrders]);


  const loadDriverRequests = async (code = driverCode) => {
    const normalized = String(code || '').trim();
    if (!normalized) return;
    const response = await api.driverRequests(normalized);
    setDriverAgent(response.agent || null);
    setDriverRequests(response.items || []);
  };

  const openDriverMode = async () => {
    setAppMode('driver');
    await AsyncStorage.setItem(appModeKey, 'driver');
    if (driverCode) {
      await loadDriverRequests(driverCode).catch((error) => Alert.alert('ChopASAP', error.message));
    }
  };

  const openCustomerMode = async () => {
    setAppMode('customer');
    await AsyncStorage.setItem(appModeKey, 'customer');
  };

  const submitDriverCode = async () => {
    setSaving(true);
    try {
      await AsyncStorage.setItem(driverCodeKey, driverCode.trim());
      await AsyncStorage.setItem(appModeKey, 'driver');
      await loadDriverRequests(driverCode);
    } catch (error) {
      Alert.alert('ChopASAP', error.message);
    } finally {
      setSaving(false);
    }
  };

  const updateDriverTracking = async () => {
    if (!selectedDriverOrder?.id) return;
    const { latitude, longitude, status } = driverTrackingUpdates;
    if (!latitude || !longitude) return Alert.alert('Tracking update', 'Please add both latitude and longitude.');
    try {
      const updated = await api.updateDriverLocation(driverCode, selectedDriverOrder.id, {
        driverLatitude: Number(latitude),
        driverLongitude: Number(longitude),
        status: status || selectedDriverOrder.status
      });
      setSelectedDriverOrder(updated);
      setDriverRequests((current) => current.map((order) => (order.id === updated.id ? updated : order)));
      setDriverDetailOpen(false);
      Alert.alert('ChopASAP', 'Driver location and status updated.');
    } catch (error) {
      Alert.alert('ChopASAP', error.message);
    }
  };

  const pickDriverPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 0.8 });
    if (result.canceled) return;
    const asset = result.assets[0];
    setDriverPhoto(asset.uri);
    await AsyncStorage.setItem(driverPhotoKey, JSON.stringify(asset.uri));
  };

  const acceptDelivery = async (orderId) => {
    setDriverSavingId(orderId);
    try {
      const updated = await api.acceptDelivery(driverCode, orderId);
      setDriverRequests((current) => current.map((order) => (order.id === updated.id ? updated : order)));
      Alert.alert('ChopASAP', 'Delivery accepted.');
    } catch (error) {
      Alert.alert('ChopASAP', error.message);
    } finally {
      setDriverSavingId('');
    }
  };

  const completeDelivery = async (orderId) => {
    setDriverSavingId(orderId);
    try {
      const updated = await api.completeDelivery(driverCode, orderId);
      setDriverRequests((current) => current.map((order) => (order.id === updated.id ? updated : order)));
      Alert.alert('ChopASAP', `Delivered. Commission earned: ${formatMoney(updated.driverCommission || Number(updated.deliveryFee || 0) * 0.5)}`);
    } catch (error) {
      Alert.alert('ChopASAP', error.message);
    } finally {
      setDriverSavingId('');
    }
  };

  const logoutDriver = async () => {
    await AsyncStorage.removeItem(driverCodeKey);
    await AsyncStorage.setItem(appModeKey, 'customer');
    setDriverCode('');
    setDriverAgent(null);
    setDriverRequests([]);
    setAppMode('customer');
  };

  const refreshApp = async () => {
    setRefreshing(true);
    try {
      if (appMode === 'driver') {
        await loadDriverRequests(driverCode);
        return;
      }
      const [menuData, settingsData, promotionData, marketingData, flashSaleData] = await Promise.all([
        api.menu(),
        api.settings().catch(() => settings),
        api.promotions().catch(() => ({ items: promotions })),
        api.marketing().catch(() => marketing),
        api.flashSale().catch(() => ({ item: flashSale }))
      ]);
      setItems(menuData.items || []);
      const nextSplashProducts = menuSplashProducts(menuData.items || []);
      if (nextSplashProducts.length) {
        setSplashProducts(nextSplashProducts);
        AsyncStorage.setItem(splashProductsKey, JSON.stringify(nextSplashProducts.slice(0, 24))).catch(() => {});
      }
      setMenuCategories(menuData.categories || []);
      setSettings(settingsData || {});
      setPromotions(promotionData.items || []);
      setMarketing(marketingData || { items: [], hero: null, floatingRewards: [], flashDeal: null });
      setFlashSale(flashSaleData.item || null);
      if (customer?.id) {
        const freshCustomer = await refreshCustomer(customer).catch(() => null);
        await loadOrders(freshCustomer?.id || customer.id);
      }
      if (activeOrders.length) {
        const refreshed = await Promise.all(activeOrders.map((order) => (order.id ? api.order(order.id).catch(() => order) : order)));
        setActiveOrders(refreshed);
      }
    } catch (error) {
      Alert.alert('ChopASAP', error.message);
    } finally {
      setRefreshing(false);
    }
  };

  const toggleFavorite = (id) => {
    setFavorites((current) => (current.includes(id) ? current.filter((itemId) => itemId !== id) : [...current, id]));
  };

  const shareMeal = async (item) => {
    await Share.share({
      title: item.name,
      message: `Order ${item.name} on ChopASAP: ${portalUrl}/share/meal/${encodeURIComponent(item.id)}`
    });
  };

  const shareReferral = async () => {
    if (!referralLink) return;
    await Share.share({ title: 'ChopASAP', message: referralLink });
  };

  const claimReward = async (reward) => {
    if (!customer?.id || !reward?.id) return;
    setRewardClaimingId(reward.id);
    try {
      const result = await api.claimReward(reward.id, { customerId: customer.id });
      if (result.customer) await saveCustomer(result.customer);
      setRewardClaim({ ...result, reward });
      rewardBurst.setValue(0);
      Animated.sequence([
        Animated.spring(rewardBurst, { toValue: 1, useNativeDriver: true, friction: 4, tension: 90 }),
        Animated.timing(rewardBurst, { toValue: 0, duration: 900, useNativeDriver: true })
      ]).start();
    } catch (error) {
      Alert.alert('ChopASAP', error.message);
    } finally {
      setRewardClaimingId('');
    }
  };

  const addToCart = (item, quantity = 1, variationName = '', note = '') => {
    if (item.isAvailable === false) return Alert.alert('Unavailable', 'This meal is not available right now.');
    const cartItemId = `${cartKeyFor(item.id, variationName)}:${note.trim()}`;
    const price = mealPrice(item, variationName);
    setCart((current) => {
      const existing = current.find((entry) => entry.cartItemId === cartItemId);
      if (existing) return current.map((entry) => (entry.cartItemId === cartItemId ? { ...entry, quantity: Math.min(99, entry.quantity + quantity) } : entry));
      return [...current, { cartItemId, menuItemId: item.id, name: item.name, imageUrl: item.imageUrl, quantity, variationName, price, note: note.trim() }];
    });
    setSelectedMeal(null);
  };

  const updateQty = (id, delta) => {
    setCart((current) => current.map((item) => (item.cartItemId === id ? { ...item, quantity: Math.min(99, Math.max(0, item.quantity + delta)) } : item)).filter((item) => item.quantity > 0));
  };

  const buildWhatsappMessage = (order, submittedCart, submittedCustomer) => [
    `New order ${order.orderNo}`,
    `Customer: ${submittedCustomer.customerName}`,
    `Phone: ${submittedCustomer.customerPhone}`,
    `Address: ${submittedCustomer.deliveryAddress}`,
    submittedCustomer.isGift ? `For: ${submittedCustomer.recipientName} (${submittedCustomer.recipientPhone})` : '',
    submittedCustomer.isGift && submittedCustomer.recipientAddress ? `Recipient address: ${submittedCustomer.recipientAddress}` : '',
    submittedCustomer.deliveryNote ? `Note: ${submittedCustomer.deliveryNote}` : '',
    '',
    'Items:',
    ...(order.items?.length ? order.items : submittedCart).map((item) => `- ${item.quantity} x ${orderItemName(item)}${item.variationName ? ` (${item.variationName})` : ''}: ${formatMoney(orderItemTotal(item))}`),
    '',
    `Delivery fee: ${formatMoney(deliveryFee)}`,
    `Total: ${formatMoney(order.total || total)}`
  ].filter(Boolean).join('\n');

  const reopenWhatsApp = async (order) => {
    const url = orderWhatsAppUrl(order, settings.supportPhone);
    if (!url) return Alert.alert('Order saved', 'WhatsApp is unavailable. You can view your order in Orders.');
    try { await Linking.openURL(url); } catch { Alert.alert('Order saved', 'WhatsApp could not open. Tap Continue to WhatsApp to try again.'); }
  };

  const submitOrder = async () => {
    if (orderSubmittingRef.current) return;
    if (settings.publicOrdering === false) return Alert.alert('ChopASAP', 'Online ordering is currently unavailable.');
    if (!isYaoundeLocation(customer?.region, customer?.city)) {
      return Alert.alert(
        'ChopASAP',
        customer?.city
          ? `Online ordering is not available in ${customer.city} yet. Orders from this location will not be processed.`
          : 'Add your region and city to your profile before ordering.'
      );
    }
    if (!cart.length) return Alert.alert('ChopASAP', t(language, 'emptyCart'));
    if (fulfillment === 'delivery' && !orderForm.deliveryAddress.trim()) return Alert.alert('ChopASAP', t(language, 'deliveryAddress'));
    if (orderForm.isGift && (!orderForm.recipientName.trim() || !orderForm.recipientPhone.trim())) return Alert.alert('ChopASAP', t(language, 'orderForLovedOne'));
    if (orderForm.isGift && fulfillment === 'delivery' && !orderForm.recipientAddress.trim()) return Alert.alert('ChopASAP', t(language, 'recipientAddress'));
    const customerName = customer?.name || orderForm.customerName;
    const customerPhone = customer?.phone || orderForm.customerPhone;
    if (!customerName?.trim()) return Alert.alert('ChopASAP', t(language, 'name'));
    if (!customerPhone?.trim()) return Alert.alert('ChopASAP', t(language, 'phone'));

    orderSubmittingRef.current = true;
    let savedOrder = null;
    setSaving(true);
    try {
      const availabilityLocation = await requestOrderLocation();
      const submittedCart = cart;
      const submittedCustomer = {
        customerName,
        customerPhone,
        customerEmail: customer?.email || orderForm.customerEmail || '',
        deliveryAddress: fulfillment === 'delivery' ? orderForm.deliveryAddress : 'Reserve onsite',
        deliveryNote: [orderForm.deliveryNote, ...cart.filter(item => item.note).map(item => `${item.name}: ${item.note}`)].filter(Boolean).join('\n'),
        isGift: orderForm.isGift,
        recipientName: orderForm.recipientName,
        recipientPhone: orderForm.recipientPhone,
        recipientAddress: orderForm.recipientAddress
      };
      const signature = JSON.stringify({ cart, submittedCustomer, fulfillment, pointsToRedeem: loyaltyPricing.pointsRedeemed, useMonthlyReward });
      if (!orderAttemptRef.current) { try { orderAttemptRef.current = JSON.parse(await AsyncStorage.getItem('chopasap_order_attempt')); } catch {} }
      if (orderAttemptRef.current?.signature !== signature) orderAttemptRef.current = { signature, requestId: newOrderRequestId() };
      await AsyncStorage.setItem('chopasap_order_attempt', JSON.stringify(orderAttemptRef.current)).catch(() => {});
      const order = await api.createOrder({
        requestId: orderAttemptRef.current.requestId,
        fulfillment: fulfillment === 'delivery' ? 'delivery' : 'onsite',
        ...availabilityLocation,
        ...submittedCustomer,
        customerId: customer?.id,
        deliveryFee,
        pointsToRedeem: loyaltyPricing.pointsRedeemed,
        useMonthlyReward,
        items: cart.map(({ menuItemId, quantity, variationName }) => ({ menuItemId, quantity, variationName }))
      });
      savedOrder = order;
      await AsyncStorage.removeItem('chopasap_order_attempt').catch(() => {});
      orderAttemptRef.current = null;
      setCart([]);
      setUsePoints(false);
      setUseMonthlyReward(false);
      setCheckoutOpen(false);
      setCheckoutSuccess(order);
      setActiveOrders((current) => [order, ...current.filter((entry) => entry.id !== order.id)].slice(0, 10));
      if (order.customer) {
        await saveCustomer(order.customer);
        await loadOrders(order.customer.id);
      } else if (customer?.id) {
        const freshCustomer = await refreshCustomer(customer).catch(() => null);
        await loadOrders(freshCustomer?.id || customer.id);
      }
      await reopenWhatsApp(order);
    } catch (error) {
      Alert.alert(savedOrder ? 'Order saved' : 'ChopASAP', savedOrder ? 'Your order is saved. Use Continue to WhatsApp to finalize arrangements.' : error.message);
    } finally {
      orderSubmittingRef.current = false;
      setSaving(false);
    }
  };

  const submitReservation = async () => {
    if (!reservationForm.customerName.trim() || !reservationForm.customerPhone.trim() || !reservationForm.reservationAt) {
      return Alert.alert('ChopASAP', 'Name, phone, and reserve time are required.');
    }
    setSaving(true);
    try {
      await api.createReservation({
        ...reservationForm,
        partySize: Number(reservationForm.partySize || 1)
      });
      setReservationOpen(false);
      setReservationForm(emptyReservationForm);
      Alert.alert('ChopASAP', 'Reservation request sent.');
    } catch (error) {
      Alert.alert('ChopASAP', error.message);
    } finally {
      setSaving(false);
    }
  };

  const pickPromotionImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 0.85 });
    if (result.canceled) return;
    setSaving(true);
    try {
      const uploaded = await uploadPromotionImage(result.assets[0]);
      setPromotionForm((current) => ({ ...current, imageUrl: uploaded.url }));
    } catch (error) {
      Alert.alert('ChopASAP', error.message);
    } finally {
      setSaving(false);
    }
  };

  const submitPromotion = async () => {
    const required = ['businessName', 'contactName', 'contactPhone', 'title', 'description'];
    if (required.some((key) => !promotionForm[key].trim())) {
      return Alert.alert('ChopASAP', 'Business, contact, title, and description are required.');
    }
    setSaving(true);
    try {
      await api.submitPromotionRequest(promotionForm);
      setPromotionOpen(false);
      setPromotionForm(emptyPromotionForm);
      Alert.alert('ChopASAP', 'Promotion request submitted.');
    } catch (error) {
      Alert.alert('ChopASAP', error.message);
    } finally {
      setSaving(false);
    }
  };

  const dismissFlashSale = async () => {
    if (flashSale?.id) await AsyncStorage.setItem(flashSaleDismissedKey, flashSale.id);
    setFlashSaleOpen(false);
  };

  const shareFlashSale = async () => {
    if (!flashSale) return;
    await Share.share({
      title: flashSale.title,
      message: `${flashSale.title}: use code ${flashSale.code} on ChopASAP.`
    });
    await dismissFlashSale();
  };

  const pickAvatar = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 0.8 });
    if (result.canceled || !customer?.id) return;
    setSaving(true);
    try {
      const uploaded = await uploadCustomerAvatar(result.assets[0]);
      const updated = await api.updateCustomer(customer.id, { profileImageUrl: uploaded.url });
      await saveCustomer(updated);
    } catch (error) {
      Alert.alert('ChopASAP', error.message);
    } finally {
      setSaving(false);
    }
  };

  const updateProfile = async () => {
    if (!customerForm.region || !customerForm.city) {
      return Alert.alert('ChopASAP', 'Select your region and city.');
    }
    setSaving(true);
    try {
      const updated = await api.updateCustomer(customer.id, customerForm);
      await saveCustomer(updated);
    } catch (error) {
      Alert.alert('ChopASAP', error.message);
    } finally {
      setSaving(false);
    }
  };

  const switchAccount = async () => {
    await AsyncStorage.removeItem(customerKey);
    await AsyncStorage.removeItem(activeOrdersKey);
    setCustomerToken(null);
    setCustomer(null);
    setOrders([]);
    setNotifications([]);
    setActiveOrders([]);
    ordersCursorRef.current = null;
    ordersHasMoreRef.current = false;
    notificationsCursorRef.current = null;
    notificationsHasMoreRef.current = false;
    setOrdersHasMore(false);
    setNotificationsHasMore(false);
    setCart([]);
    setProfileOpen(false);
    setCustomerForm({ name: '', phone: '', email: '', address: '', region: '', city: '', profileImageUrl: '', referralCode: '' });
  };

  if (loading) return customer ? <MealSkeleton /> : <AuthSplash />;

  if (appMode === 'driver') {
    return (
      <SafeAreaView style={styles.safe}>
        {!driverAgent ? (
          <DriverGate code={driverCode} setCode={setDriverCode} saving={saving} onSubmit={submitDriverCode} onCustomerMode={openCustomerMode} />
        ) : (
          <DriverDashboard
            agent={driverAgent}
            requests={driverRequests}
            code={driverCode}
            refreshing={refreshing}
            savingId={driverSavingId}
            driverPhoto={driverPhoto}
            selectedOrder={selectedDriverOrder}
            driverTab={driverTab}
            driverTrackingUpdates={driverTrackingUpdates}
            setDriverTab={setDriverTab}
            setSelectedOrder={setSelectedDriverOrder}
            setDriverDetailOpen={setDriverDetailOpen}
            setDriverTrackingUpdates={setDriverTrackingUpdates}
            onRefresh={refreshApp}
            onAccept={acceptDelivery}
            onDeliver={completeDelivery}
            onLogout={logoutDriver}
            onPickPhoto={pickDriverPhoto}
            onUpdateTracking={updateDriverTracking}
          />
        )}
      </SafeAreaView>
    );
  }

  return (
    <CartActionsContext.Provider value={addToCart}><SafeAreaView edges={['top']} style={[styles.safe, !customer && { backgroundColor: '#fff', paddingTop: 0 }]}>
      <SafeAreaView edges={['bottom']} style={[styles.appSafe, !customer && { backgroundColor: '#fff' }]}>
        <StatusBar style="dark" />
        <LanguagePrompt visible={languagePrompt} language={language} onChoose={chooseLanguage} />
        {!customer ? (
          <AuthScreens items={items} language={language} form={customerForm} setForm={setCustomerForm} saving={saving} onRegister={submitCustomerRegistration} onLogin={submitCustomerLogin} onDriverMode={openDriverMode} />
        ) : (
          <>
          <View style={styles.header}>
            <View style={styles.brandRow}>
              <Image
                source={require('./assets/brand-symbol.png')}
                style={styles.logo}
                resizeMode="contain"
              />
              <View>
                <Image
                  source={require('./assets/brand-name.png')}
                  style={styles.brandSymbol}
                  resizeMode="contain"
                />
                <Text style={styles.location} numberOfLines={1}>
                  {orderForm.deliveryAddress || customer.address || 'Choose delivery location'}
                </Text>
              </View>
            </View>
            <View style={styles.headerActions}>
              <Pressable accessibilityLabel="Notifications" style={styles.headerIconButton} onPress={() => setNotificationsOpen(true)}><Ionicons name="notifications-outline" size={21} color={tokens.colors.text} />{orders.flatMap(order => order.notifications || []).filter(notification => !notification.readAt).length > 0 && <Text style={styles.cartBadge}>{orders.flatMap(order => order.notifications || []).filter(notification => !notification.readAt).length}</Text>}</Pressable>
              <Pressable style={styles.headerIconButton} onPress={() => { setCheckoutStep('cart'); setCheckoutOpen(true); }}>
                <Ionicons name="bag-outline" size={21} color="#171B25" />
                {cart.length ? <Text style={styles.cartBadge}>{cart.reduce((sum, item) => sum + item.quantity, 0)}</Text> : null}
              </Pressable>
            </View>
          </View>

          <ScrollView
            style={styles.content}
            contentContainerStyle={{ paddingBottom: 100 }}
            stickyHeaderIndices={['home', 'meals', 'favorites'].includes(tab) ? [1] : []}
            keyboardShouldPersistTaps="handled"
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshApp} colors={[brandRed]} tintColor={brandRed} />}
            scrollEventThrottle={200}
            onScroll={({ nativeEvent }) => {
              const distanceFromBottom = nativeEvent.contentSize.height - nativeEvent.layoutMeasurement.height - nativeEvent.contentOffset.y;
              if (tab === 'home' && distanceFromBottom < 280) {
                setHomeCategoryLimit((current) => current + 2);
              } else if (tab === 'orders' && distanceFromBottom < 280) {
                loadMoreOrders();
              }
            }}
          >

          <View>
            {!isYaoundeLocation(customer.region, customer.city) ? (
              <View style={[styles.serviceAvailabilityBanner, styles.serviceUnavailable]}>
                <Text style={styles.serviceAvailabilityText}>
                  {customer.city
                    ? `Online ordering is not available in ${customer.city} yet. Orders from this location will not be processed.`
                    : 'Add your region and city in Account details to check whether online ordering is available.'}
                </Text>
              </View>
            ) : null}
            {tab === 'home' && <MealGreetingSlider />}
          </View>
          <View style={styles.stickySearch}>
          {['home', 'meals', 'favorites'].includes(tab) ? (
            <View style={styles.searchBox}>
              <TextInput style={styles.searchInput} placeholder="Search meals, drinks and more." placeholderTextColor="#9aa4ad" value={search} onChangeText={setSearch} />
              <Pressable accessibilityLabel="Filter meals" style={styles.quantityAction} onPress={toggleFilters}><Ionicons name="options-outline" size={21} color={brandRed} /></Pressable>
              {search ? <Pressable accessibilityLabel="Clear search" style={{ width: 44, height: 44, justifyContent: 'center', alignItems: 'center' }} onPress={() => setSearch('')}><Ionicons name="close" size={20} color={tokens.colors.muted} /></Pressable> : <Ionicons name="search" size={21} color={tokens.colors.muted} />}
            </View>
          ) : null}
          {hasAppliedFilters && ( <View style={styles.appliedFilterRow}>
              <Text style={styles.filterHint}> Filters applied </Text>
              <Pressable onPress={clearAllFilters}><Text style={styles.filterClearText}>Clear all</Text></Pressable>
            </View>
          )}

          </View>
          <View style={{ padding: 16 }}>
            {filtersOpen && ( <View style={styles.filterPanel}>
            {/* CATEGORY FILTER */}
            <View style={styles.filterSection}>
              <Text style={styles.filterSectionTitle}>Category</Text>
              <Text style={styles.filterHint}> Select one or more categories. </Text>

              <View style={styles.filterCategoryList}>
                {menuCategories.map(category => { const selected = draftCategories.includes(category.name);
                 return (
                    <Pressable key={category.id || category.name} style={[ styles.categoryChip,   selected && styles.categoryChipActive, ]} onPress={() => toggleDraftCategory(category.name)} accessibilityState={{ selected }} >
                      <Ionicons name={selected ? 'checkbox' : 'square-outline'} size={18} color={selected ? brandRed : tokens.colors.muted} />
                      <Text style={styles.cardCopy}>{category.name}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            {/* PRICE RANGE FILTER */}
            <View style={styles.filterSection}>
              <Text style={styles.filterSectionTitle}>Price range</Text>
              <Text style={styles.filterHint}> Enter the minimum and maximum price.</Text>
              <View style={styles.filterPriceRow}>
                <View style={styles.filterPriceField}>
                  <Text style={styles.filterHint}>Minimum price</Text>
                  <TextInput style={styles.filterPriceInput} value={draftMinPrice} onChangeText={setDraftMinPrice} placeholder={String(priceBounds.min)} keyboardType="numeric" placeholderTextColor="#9aa4ad" />
                </View>
                <View style={styles.filterPriceField}>
                  <Text style={styles.filterHint}>Maximum price</Text>
                  <TextInput style={styles.filterPriceInput} value={draftMaxPrice} onChangeText={setDraftMaxPrice} placeholder={String(priceBounds.max)} keyboardType="numeric" placeholderTextColor="#9aa4ad" />
                </View>
              </View>
            </View>
            {/* FILTER ACTIONS */}
            <View style={styles.filterActions}>
              <Pressable style={styles.filterClearButton} onPress={clearAllFilters} >
                <Text style={styles.filterClearText}>Clear all</Text>
              </Pressable>
              <Pressable style={styles.primaryButton} onPress={applyFilters}>
                <Text style={styles.primaryButtonText}>Apply filters</Text>
              </Pressable>
            </View>

            </View>
            )}

            {menuError ? <View style={styles.card}><Text style={styles.cardCopy}>{menuError}</Text><Pressable style={styles.secondaryButton} onPress={refreshApp}><Text style={styles.secondaryButtonText}>Retry</Text></Pressable></View> : null}
            {tab === 'home' ? (
              <HomeView
                items={filteredItems}
                popularItems={items}
                menuCategories={menuCategories}
                categoryLimit={homeCategoryLimit}
                favorites={favorites}
                promotions={promotions}
                marketing={marketing}
                flashSale={flashSale}
                language={language}
                onOpen={openMeal}
                onFavorite={toggleFavorite}
                onShare={shareMeal}
                onFlashSale={() => setFlashSaleOpen(true)}
                onCampaignAction={(action) => {
                  if (action === 'reward') {
                    setRewardOpen(true);
                    return;
                  }
                  if (action === 'flash') {
                    if (flashSale || marketing.flashDeal) setFlashSaleOpen(true);
                    else setTab('meals');
                    return;
                  }
                  setTab(action === 'support' ? 'support' : 'meals');
                }}
              />
            ) : null}
            {tab === 'home' && recentMealIds.length > 0 ? <View style={styles.section}><Text style={styles.sectionTitle}>Recently viewed</Text><View style={styles.mealGrid}>{recentMealIds.map(id => items.find(item => item.id === id)).filter(Boolean).slice(0, 4).map(item => <MealCard key={item.id} item={item} favorite={favorites.includes(item.id)} onOpen={openMeal} onFavorite={toggleFavorite} />)}</View></View> : null}
            {tab === 'meals' ? <MealsView title={t(language, 'meals')} items={filteredItems} favorites={favorites} onOpen={openMeal} onFavorite={toggleFavorite} onShare={shareMeal} language={language} /> : null}
            {tab === 'favorites' ? <MealsView title={t(language, 'favorites')} items={favoriteItems} favorites={favorites} onOpen={openMeal} onFavorite={toggleFavorite} onShare={shareMeal} language={language} /> : null}
            {tab === 'orders' ? <OrdersView orders={orders} activeOrders={activeOrders} language={language} statusFilter={orderStatusFilter} onFilter={setOrderStatusFilter} onOpen={setSelectedOrder} hasMore={ordersHasMore} loadingMore={loadingMoreOrders} /> : null}
            {tab === 'support' ? <SupportView settings={settings} language={language} onReserve={() => setReservationOpen(true)} onPromote={() => setPromotionOpen(true)} /> : null}
          </View>
          </ScrollView>

          {serviceToastVisible ? (
            <View pointerEvents="box-none" style={styles.serviceToastHost}>
              <View style={styles.serviceToast} accessibilityRole="alert">
                <Ionicons name="location-outline" size={20} color="#11633B" />
                <View style={styles.serviceToastCopy}>
                  <Text style={styles.serviceToastTitle}>Serving Yaoundé</Text>
                  <Text style={styles.serviceToastText}>We check your location once when you place an order.</Text>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel="Close location notice" onPress={dismissServiceToast} style={styles.serviceToastClose}>
                  <Ionicons name="close" size={19} color="#11633B" />
                </Pressable>
              </View>
            </View>
          ) : null}

          <BottomTabs tab={checkoutOpen ? 'cart' : profileOpen ? 'account' : tab} cartCount={cart.reduce((sum, item) => sum + item.quantity, 0)} setTab={(id) => { if (id === 'cart') { setCheckoutStep('cart'); setCheckoutOpen(true); } else if (id === 'account') setProfileOpen(true); else setTab(id); }} language={language} activeOrderCount={activeOrderCount} pulse={activeOrderPulse} />
          {marketing.floatingRewards?.length ? (
            <Pressable style={styles.rewardFab} onPress={() => setRewardOpen(true)}>
              <Ionicons name="gift-outline" size={24} color="#fff" />
            </Pressable>
          ) : null}
          <MealDetail item={selectedMeal} visible={Boolean(selectedMeal)} customer={customer} settings={settings} language={language} onClose={() => setSelectedMeal(null)} onAdd={addToCart} onShare={shareMeal} favorite={favorites.includes(selectedMeal?.id)} onFavorite={toggleFavorite} relatedItems={items.filter(item => item.id !== selectedMeal?.id && item.categoryId === selectedMeal?.categoryId).slice(0, 4)} onOpenRelated={openMeal} />
          <CheckoutModal
            visible={checkoutOpen}
            language={language}
            cart={cart}
            step={checkoutStep}
            setStep={setCheckoutStep}
            fulfillment={fulfillment}
            setFulfillment={setFulfillment}
            orderForm={orderForm}
            setOrderForm={setOrderForm}
            updateQty={updateQty}
            subtotal={subtotal}
            deliveryFee={deliveryFee}
            serviceFee={serviceFee}
            total={total}
            customer={customer}
            loyaltyPricing={loyaltyPricing}
            usePoints={usePoints}
            setUsePoints={setUsePoints}
            useMonthlyReward={useMonthlyReward}
            setUseMonthlyReward={setUseMonthlyReward}
            saving={saving}
            onClose={() => setCheckoutOpen(false)}
            onShop={() => {
              setCheckoutOpen(false);
              setTab('meals');
            }}
            onSubmit={submitOrder}
          />
          <ProfileModal
            visible={profileOpen}
            onClose={() => setProfileOpen(false)}
            customer={customer}
            customerForm={customerForm}
            setCustomerForm={setCustomerForm}
            language={language}
            chooseLanguage={chooseLanguage}
            profileTab={profileTab}
            setProfileTab={setProfileTab}
            rank={rank}
            orders={orders}
            referralLink={referralLink}
            saving={saving}
            onShareReferral={shareReferral}
            onPickAvatar={pickAvatar}
            onUpdateProfile={updateProfile}
            onOpenPrivacyPolicy={() => {
              setProfileOpen(false);
              setPrivacyPolicyOpen(true);
            }}
            onRequestAccountDeletion={() => {
              const supportPhone = cleanPhone(settings.supportPhone || '+237671286999');
              const message = encodeURIComponent(`I would like to request deletion of my ChopASAP account. Registered phone: ${customer.phone || 'please verify with me'}.`);
              Linking.openURL(`https://wa.me/${supportPhone}?text=${message}`).catch(error => {
                console.warn('Could not open WhatsApp for account deletion request', error);
                Alert.alert('ChopASAP', `Could not open WhatsApp. Please call ${settings.supportPhone || '+237 671 286 999'} to request account deletion.`);
              });
            }}
            onNavigate={(id) => { setProfileOpen(false); if (id === 'notifications') setNotificationsOpen(true); else setTab(id); }}
            onSwitchAccount={() => Alert.alert('Log out?', 'Your saved orders will remain on your account.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Log out', style: 'destructive', onPress: switchAccount }])}
          />
          <PrivacyPolicyModal visible={privacyPolicyOpen} onClose={() => setPrivacyPolicyOpen(false)} />
          <SuccessModal
            visible={Boolean(checkoutSuccess)}
            language={language}
            order={checkoutSuccess}
            onWhatsApp={() => reopenWhatsApp(checkoutSuccess)}
            onView={() => { setSelectedOrder(checkoutSuccess); setCheckoutSuccess(null); setTab('orders'); }}
            onClose={() => {
              setCheckoutSuccess(null);
              setCheckoutOpen(false);
              setTab('home');
            }}
          />

<Modal
  visible={notificationsOpen}
  animationType="slide"
  onRequestClose={() => setNotificationsOpen(false)}
>
  <SafeAreaView style={styles.detailScreen}>
    <View style={styles.checkoutHeader}>
      <Text style={styles.pageTitle}>Notifications</Text>

      <Pressable
        accessibilityLabel="Close notifications"
        onPress={() => setNotificationsOpen(false)}
      >
        <Ionicons name="close" size={26} />
      </Pressable>
    </View>

    <ScrollView
      contentContainerStyle={styles.checkoutBody}
      scrollEventThrottle={200}
      onScroll={({ nativeEvent }) => {
        const distanceFromBottom = nativeEvent.contentSize.height - nativeEvent.layoutMeasurement.height - nativeEvent.contentOffset.y;
        if (distanceFromBottom < 180) loadMoreNotifications();
      }}
    >
      {notifications.length > 0 ? (
        notifications.map((notification) => (
          <Pressable
            key={notification.id}
            onPress={() => openNotification(notification)}
            style={[
              styles.card,
              {
                borderRadius: 12,
                borderWidth: 1,
                borderColor: '#CECCCC',
                backgroundColor: '#FFFFFF'
              },
              !notification.readAt && {
                backgroundColor: '#FFF1F0',
                borderColor: '#F2B8B5'
              }
            ]}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  flex: 1,
                  gap: 8
                }}
              >
                {!notification.readAt && (
                  <View
                    style={{
                      width: 9,
                      height: 9,
                      borderRadius: 5,
                      backgroundColor: brandRed
                    }}
                  />
                )}

                <Text style={styles.cardTitle}>
                  {notification.title}
                </Text>
              </View>

              {!notification.readAt && (
                <Text style={{fontSize: 11, color: brandRed, fontWeight: '600'}}>NEW</Text>
               )}</View>
                      <Text style={styles.cardCopy}>
                        {notification.body}
                      </Text>          
                     <Text
                        style={{
                          fontSize: 12,
                         color: '#777',
                         marginTop: 8
                       }}
                     >
                       {notification.onlineOrder?.orderNo ? `Order ${notification.onlineOrder.orderNo}` : ''}
                     </Text>
                    </Pressable>
                  ))
                ) : (
                  <Text style={styles.emptyText}>
                   No notifications yet.
                  </Text>
                )}
                {loadingMoreNotifications ? <ActivityIndicator color={brandRed} /> : null}
                {!loadingMoreNotifications && notificationsHasMore ? (
                  <Pressable style={styles.secondaryButton} onPress={loadMoreNotifications}>
                    <Text style={styles.secondaryButtonText}>Load more notifications</Text>
                  </Pressable>
                ) : null}
              </ScrollView>
            </SafeAreaView>
          </Modal>
          <FlashSaleModal visible={flashSaleOpen} code={flashSale} onClose={dismissFlashSale} onShare={shareFlashSale} />
          <RewardModal
            visible={rewardOpen}
            rewards={marketing.floatingRewards || []}
            claim={rewardClaim}
            claimingId={rewardClaimingId}
            burst={rewardBurst}
            onClaim={claimReward}
            onClose={() => setRewardOpen(false)}
          />
          <OrderDetailModal visible={Boolean(selectedOrder)} order={selectedOrder} language={language} onWhatsApp={() => reopenWhatsApp(selectedOrder)} onReorder={() => { const available = (selectedOrder.items || []).map(row => ({ row, meal: items.find(item => item.id === row.menuItemId && item.isAvailable !== false) })).filter(entry => entry.meal); if (!available.length) return Alert.alert('Unavailable', 'These meals are no longer available.'); available.forEach(({ row, meal }) => addToCart(meal, Math.min(99, row.quantity), mealVariations(meal).some(v => v.name === row.variationName) ? row.variationName : '')); setSelectedOrder(null); setCheckoutStep('cart'); setCheckoutOpen(true); }} onClose={() => setSelectedOrder(null)} />
          <ReservationModal visible={reservationOpen} language={language} form={reservationForm} setForm={setReservationForm} saving={saving} onClose={() => setReservationOpen(false)} onSubmit={submitReservation} />
          <PromotionModal visible={promotionOpen} language={language} form={promotionForm} setForm={setPromotionForm} saving={saving} onPickImage={pickPromotionImage} onClose={() => setPromotionOpen(false)} onSubmit={submitPromotion} />
          </>
        )}
      </SafeAreaView>
    </SafeAreaView></CartActionsContext.Provider>
  );
}

function LegacyHomeView({ items, favorites, promotions, activeOrders, flashSale, language, onOpen, onFavorite, onShare, onReserve, onPromote, onFlashSale }) {
  const featuredPromotion = promotions[0];
  return (
    <View>
      {flashSale ? (
        <Pressable style={styles.flashBanner} onPress={onFlashSale}>
          <View style={styles.flashIcon}><Ionicons name="flash" size={22} color="#fff" /></View>
          <View style={styles.flashCopy}>
            <Text style={styles.flashTitle}>{flashSale.title}</Text>
            <Text style={styles.flashText}>Use code {flashSale.code} for {flashSale.discountPercent || 10}% off onsite.</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#171B25" />
        </Pressable>
      ) : null}

      <View style={styles.actionRow}>
        <Pressable style={styles.actionButton} onPress={onReserve}>
          <Ionicons name="calendar-outline" size={19} color={brandRed} />
          <Text style={styles.actionText}>Reserve</Text>
        </Pressable>
        <Pressable style={styles.actionButton} onPress={onPromote}>
          <Ionicons name="megaphone-outline" size={19} color={brandRed} />
          <Text style={styles.actionText}>Promote</Text>
        </Pressable>
      </View>

      <View style={styles.promoCard}>
        {featuredPromotion?.imageUrl ? <Image source={imageSource(featuredPromotion.imageUrl)} style={styles.promoImage} /> : <View style={styles.promoImageFallback}><Ionicons name="sparkles-outline" size={32} color={brandRed} /></View>}
        <View style={styles.promoBody}>
          <Text style={styles.promoEyebrow}>Featured promotion</Text>
          <Text style={styles.promoTitle}>{featuredPromotion?.title || 'Promote on ChopASAP'}</Text>
          <Text style={styles.cardCopy}>{featuredPromotion?.description || 'Put your business in front of customers ordering meals today.'}</Text>
          <Pressable style={styles.secondaryButton} onPress={featuredPromotion?.ctaUrl ? () => openExternalUrl(featuredPromotion.ctaUrl, onPromote) : onPromote}>
            <Text style={styles.secondaryButtonText}>{featuredPromotion?.ctaLabel || 'Request promotion'}</Text>
          </Pressable>
        </View>
      </View>

      {activeOrders.length ? (
        <View style={styles.activeOrdersBox}>
          <Text style={styles.sectionTitle}>Active orders</Text>
          {activeOrders.slice(0, 3).map((order) => (
            <View key={order.id || order.orderNo} style={styles.activeOrderRow}>
              <View>
                <Text style={styles.orderNo}>{order.orderNo}</Text>
                <Text style={styles.orderMeta}>{formatMoney(order.total)} · {(order.status || 'PENDING').replaceAll('_', ' ')}</Text>
              </View>
              <Ionicons name="time-outline" size={20} color={brandRed} />
            </View>
          ))}
        </View>
      ) : null}

      <MealsView title={t(language, 'todaysMenu')} items={items} favorites={favorites} onOpen={onOpen} onFavorite={onFavorite} onShare={onShare} language={language} />
    </View>
  );
}

function LegacyMealsView({ title, items, favorites, onOpen, onFavorite, onShare, language }) {
  return (
    <View>
      <Text style={styles.pageTitle}>{title}</Text>
      <View style={styles.mealGrid}>
        {items.length ? items.map((item) => (
          <MealCard key={item.id} item={item} favorite={favorites.includes(item.id)} onOpen={onOpen} onFavorite={onFavorite} onShare={onShare} />
        )) : <Text style={styles.emptyText}>{t(language, 'noMeals')}</Text>}
      </View>
    </View>
  );
}

function LegacyOrdersView({ orders, activeOrders, language }) {
  const mergedOrders = [
    ...activeOrders,
    ...orders.filter((order) => !activeOrders.some((active) => active.id === order.id))
  ];
  return (
    <View>
      <Text style={styles.pageTitle}>{t(language, 'orders')}</Text>
      {mergedOrders.length ? mergedOrders.map((order) => (
        <View key={order.id || order.orderNo} style={styles.orderCard}>
          <Text style={styles.orderNo}>{order.orderNo}</Text>
          <Text style={styles.orderMeta}>{(order.items || []).length} items · {formatMoney(order.total)}</Text>
          <Text style={styles.status}>{(order.status || 'PENDING').replaceAll('_', ' ')}</Text>
          {order.isGift ? <Text style={styles.orderMeta}>For {order.recipientName}</Text> : null}
          <Text style={styles.orderMeta}>{order.deliveryAddress}</Text>
        </View>
      )) : <Text style={styles.emptyText}>No orders yet.</Text>}
    </View>
  );
}

function HomeView({ items, popularItems, menuCategories, favorites, promotions, marketing, flashSale, language, onOpen, onFavorite, onShare, onFlashSale, onCampaignAction }) {
 const visibleItems = items;
  const campaigns = [...(marketing?.banners || []), ...(marketing?.hero ? [marketing.hero] : []), ...(marketing?.items || []).filter(item => customerFacingMarketingTypes.includes(item.type))].filter((item,index,all) => item?.id && all.findIndex(other => other.id === item.id) === index);
  const slides = [...campaigns, ...promotions];
  return <View>
    {slides.length > 0 && <PromotionCarousel slides={slides} onAction={onCampaignAction} />}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRail}>
      {['all', ...groupMealsByCategory(popularItems || items).map(category => category.name)].map(name => ( <View key={name} style={styles.categoryChip}>{categoryIconSources[
        name === 'all' ? 'All Meals' : name
        ] ? (
          <Image
            source={categoryIconSources[
              name === 'all' ? 'All Meals' : name
            ]}
            style={styles.categoryIcon}
            resizeMode="contain"
          />
        ) : (
          <Ionicons
            name="restaurant-outline"
            size={18}
            color={tokens.colors.muted}
          />
        )}<Text style={styles.cardCopy}> {name === 'all' ? 'All Meals' : name}</Text></View>
      ))}
    </ScrollView> 
    {flashSale && <Pressable style={styles.flashBanner} onPress={onFlashSale}><Ionicons name="pricetag-outline" size={22} color={brandRed} /><View style={{ flex: 1 }}><Text style={styles.cardTitle}>{flashSale.title}</Text><Text style={styles.cardCopy}>{flashSale.description || 'View this onsite offer'}</Text></View></Pressable>}
    <View style={styles.sectionHeaderRow}><Text style={styles.pageTitle}>Today's menu</Text><Text style={styles.cardCopy}>{visibleItems.length} meals</Text></View>
    <View>{groupMealsByCategory(visibleItems).map((category, index) => <HomeCategorySection key={category.name} index={index} category={category} favorites={favorites} onOpen={onOpen} onFavorite={onFavorite} onShare={onShare} />)}</View>
    {!visibleItems.length && <Text style={styles.emptyText}>No meals match your search. Try another category or clear your search.</Text>}
    <PopularMealSections items={popularItems || items} onOpen={onOpen} />
  </View>;
}

function PopularMealSections({ items, onOpen }) {
  const { width: screenWidth } = useWindowDimensions();
  const { mostOrdered, mostViewed } = mealPopularitySections(items);
  const sections = [
    { title: 'Most ordered meals', field: 'orderCount', icon: 'cart-outline', label: 'orders', items: mostOrdered },
    { title: 'Most viewed meals', field: 'viewCount', icon: 'eye-outline', label: 'views', items: mostViewed }
  ];
  return sections.filter(section => section.items.length).map(section => {
    const total = section.items.reduce((sum, item) => {
      const value = Number(item[section.field]);
      return sum + (Number.isFinite(value) && value > 0 ? value : 0);
    }, 0);
    return (
      <View key={section.field} style={[styles.popularSection, { width: screenWidth, marginLeft: -16 }]}>
        <View style={styles.popularHeader}>
          <View style={styles.popularHeading}>
            <View style={styles.popularIcon}><Ionicons name={section.icon} size={19} color={tokens.colors.primaryDark} /></View>
            <View style={styles.popularHeadingCopy}>
              <Text style={styles.popularTitle}>{section.title}</Text>
              <Text style={styles.popularCaption}>{displayedPopularityCount(total)} {section.label} across these meals</Text>
            </View>
          </View>
          <Text style={styles.popularTotal}>TOP {section.items.length}</Text>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.popularRail}
          decelerationRate="fast"
          snapToInterval={202}
          snapToAlignment="start"
        >
          {section.items.map(item => (
            <Pressable key={item.id} android_ripple={{ color: '#e8dff0' }} style={({ pressed }) => [styles.popularMealCard, pressed && styles.popularMealCardPressed]} onPress={() => onOpen(item)}>
              <View>
                <Image source={imageSource(item.imageUrl, fallbackImage)} style={styles.popularMealImage} />
                <View style={styles.popularBadges}>
                  <View style={styles.popularBadge}><Ionicons name="cart-outline" size={12} color={tokens.colors.primaryDark} /><Text style={styles.popularBadgeText}>{displayedPopularityCount(item.orderCount)}</Text></View>
                  <View style={styles.popularBadge}><Ionicons name="eye-outline" size={12} color={tokens.colors.primaryDark} /><Text style={styles.popularBadgeText}>{displayedPopularityCount(item.viewCount)}</Text></View>
                </View>
                <View style={styles.popularMealCategory}><Text style={styles.popularMealCategoryText}>{item.category?.name || 'ChopASAP favorite'}</Text></View>
              </View>
              <View style={styles.popularMealBody}>
                <View style={styles.popularMealCopy}>
                  <Text style={styles.popularMealName} numberOfLines={2}>{item.name}</Text>
                  <Text style={styles.popularMealSubtitle}>Freshly made</Text>
                </View>
                <Text style={styles.popularMealPrice}>{fcfa(item.price)}</Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    );
  });
}

function PromotionCarousel({ slides, onAction }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(width - 32, 430);
  const activeSlide = slides[activeIndex] || slides[0];
  useEffect(() => {
    if (activeIndex < slides.length) return;
    setActiveIndex(0);
  }, [activeIndex, slides.length]);

  return (
    <View style={styles.promotionHeroBlock}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.promotionHeroRail}
        onMomentumScrollEnd={({ nativeEvent }) => {
          const width = nativeEvent.layoutMeasurement.width || 1;
          setActiveIndex(Math.round(nativeEvent.contentOffset.x / width));
        }}
      >
        {slides.map((slide) => (
          <Pressable key={slide.id || slide.title} style={[styles.promotionHeroCard, { width: cardWidth }]} onPress={() => onAction?.(campaignActionFor(slide), slide)}>
            <View style={styles.promotionHeroText}>
              <Text style={styles.promoEyebrow}>{slide.label || 'Featured'}</Text>
              <Text style={styles.promotionHeroTitle}>{slide.title}</Text>
              {slide.description ? <Text style={styles.promotionHeroCopy}>{slide.description}</Text> : null}
              <View style={styles.promotionHeroCta}>
                <Text style={styles.promotionHeroCtaText}>{slide.ctaLabel || 'View offer'}</Text>
                <Ionicons name="chevron-forward" size={15} color="#fff" />
              </View>
            </View>
            <View style={styles.promotionHeroMedia}>
              {slide.imageUrl ? <Image source={imageSource(slide.imageUrl)} style={styles.promotionHeroImage} resizeMode="cover" /> : <Ionicons name="bag-handle-outline" size={30} color={brandRed} />}
            </View>
          </Pressable>
        ))}
      </ScrollView>
      <View style={styles.promotionHeroDots}>
        {slides.map((slide, index) => (
          <View key={`${slide.id || slide.title}-dot`} style={[styles.promotionHeroDot, index === activeIndex && styles.promotionHeroDotActive]} />
        ))}
      </View>
      {activeSlide?.title ? <Text style={styles.promotionHeroStatus} numberOfLines={1}>{activeIndex + 1}/{slides.length} active offer{slides.length === 1 ? '' : 's'}</Text> : null}
    </View>
  );
}

function CategoryTile({ label, variant, active, onPress, featured = false, badge = '' }) {
  return (
    <Pressable style={[featured ? styles.categoryTileLarge : styles.categoryTileSmall, active && styles.categoryTileActive]} onPress={onPress}>
      {badge ? <Text style={styles.categoryBadge}>{badge}</Text> : null}
      <CategorySvg variant={variant} large={featured} />
      <Text style={[styles.categoryTileText, active && styles.categoryTileTextActive]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

function CategorySvg({ variant, large }) {
  const size = large ? 62 : 46;
  if (variant === 'basket') {
    return (
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Rect x="14" y="25" width="38" height="25" rx="4" fill="#ef4d23" />
        <Path d="M18 25l8-10M46 25l-8-10" stroke="#7a2b16" strokeWidth="4" strokeLinecap="round" />
        <Rect x="20" y="18" width="11" height="22" rx="2" fill="#fff4d7" />
        <Rect x="33" y="13" width="10" height="25" rx="2" fill="#dbeafe" />
        <Path d="M15 31h37M18 39h32" stroke="#9c2f16" strokeWidth="3" />
      </Svg>
    );
  }
  if (variant === 'drinks' || variant === 'bottles') {
    return (
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Rect x="29" y="12" width="9" height="39" rx="4" fill="#8b3a17" />
        <Rect x="30" y="8" width="7" height="8" rx="2" fill="#d7a15a" />
        <Rect x="22" y="31" width="10" height="21" rx="4" fill="#f2a23a" />
        <Rect x="40" y="24" width="8" height="28" rx="4" fill="#2f5f9f" />
        <Circle cx="18" cy="45" r="8" fill="#6ee7f9" />
        <Circle cx="18" cy="45" r="5" fill="#ff8a3d" />
      </Svg>
    );
  }
  if (variant === 'icecream') {
    return (
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Path d="M31 12c12 10 8 23-4 27 2-9-9-11 4-27z" fill="#ff7b54" />
        <Path d="M33 16c7 9 2 17-8 20 3-7-2-10 8-20z" fill="#ffd0b8" />
        <Ellipse cx="28" cy="42" rx="15" ry="8" fill="#9dd8ff" />
        <Path d="M18 42c5 10 17 11 27 0" fill="#4766d8" opacity="0.7" />
        <Circle cx="48" cy="47" r="5" fill="#E51924" />
        <Path d="M50 42c2-5 5-7 8-8" stroke="#4c7a38" strokeWidth="2" />
      </Svg>
    );
  }
  if (variant === 'more') {
    return (
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Circle cx="22" cy="32" r="4" fill="#E51924" />
        <Circle cx="32" cy="32" r="4" fill="#111827" />
        <Circle cx="42" cy="32" r="4" fill="#111827" />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Ellipse cx="32" cy="38" rx="22" ry="13" fill="#b91c1c" />
      <Ellipse cx="32" cy="35" rx="18" ry="10" fill="#fff4d7" />
      <Circle cx="24" cy="34" r="5" fill="#34d399" />
      <Circle cx="33" cy="36" r="5" fill="#f97316" />
      <Circle cx="42" cy="33" r="5" fill="#ef4444" />
      <Path d="M17 35c9 9 21 10 31 0" stroke="#7f1d1d" strokeWidth="3" fill="none" />
    </Svg>
  );
}

function MealsView({ title, items, favorites, onOpen, onFavorite, onShare, language }) {
  const categories = groupMealsByCategory(items);
  return (
    <View>
      <Text style={styles.pageTitle}>{title}</Text>
      {items.length ? categories.map((category) => (
        <CategoryMealSection key={category.name} category={category} favorites={favorites} onOpen={onOpen} onFavorite={onFavorite} onShare={onShare} />
      )) : <Text style={styles.emptyText}>{t(language, 'noMeals')}</Text>}
    </View>
  );
}

function HomeCategorySection({ category, index, favorites, onOpen, onFavorite, onShare }) {
  const { width } = useWindowDimensions();
  const horizontal = index % 2 === 0;
  const cards = homeCategoryPresentation(category.items).map(({ item, badge, highlighted }) => <MealCard key={item.id} item={item} badge={badge} highlighted={highlighted} feed cardStyle={horizontal ? { width: Math.min(width * (highlighted ? 0.50 : 0.46), highlighted ? 224 : 208) } : { width: width < 350 ? '100%' : '48%' }} favorite={favorites.includes(item.id)} onOpen={onOpen} onFavorite={onFavorite} onShare={onShare} />);
  return <View style={styles.categorySection}>
    <View style={styles.sectionHeaderRow}><Text style={styles.categoryTitle}>{category.name}</Text><Text style={styles.sectionCount}>{category.items.length} meals</Text></View>
    {horizontal && category.items.length > 1 ? <Text style={styles.mealMeta}>Swipe to explore</Text> : null}
    {horizontal ? <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 10, paddingVertical: 8, alignItems: 'stretch' }} decelerationRate="fast">{cards}</ScrollView> : <View style={styles.mealGrid}>{cards}</View>}
  </View>;
}

function CategoryMealSection({ category, favorites, onOpen, onFavorite, onShare }) {
  return (
    <View style={styles.categorySection}>
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.categoryTitle}>{category.name}</Text>
        <Text style={styles.sectionCount}>{category.items.length}</Text>
      </View>
      <View style={styles.mealGrid}>
        {category.items.map((item) => (
          <MealCard key={item.id} item={item} favorite={favorites.includes(item.id)} onOpen={onOpen} onFavorite={onFavorite} onShare={onShare} />
        ))}
      </View>
    </View>
  );
}

function FeaturedMealCard({ item, favorite, onOpen, onFavorite, onShare }) {
  return (
    <Pressable style={styles.featuredMealCard} onPress={() => onOpen(item)}>
      <Image source={imageSource(item.imageUrl, fallbackImage)} style={styles.featuredMealImage} />
      <Pressable style={styles.shareButton} onPress={() => onShare(item)}>
        <Ionicons name="share-social-outline" size={18} color="#171B25" />
      </Pressable>
      <Pressable style={styles.favoriteButton} onPress={() => onFavorite(item.id)}>
        <Ionicons name={favorite ? 'heart' : 'heart-outline'} size={18} color={favorite ? brandRed : '#666'} />
      </Pressable>
      <View style={styles.featuredMealBody}>
        <Text style={styles.mealName} numberOfLines={2}>{item.name}</Text>
        <Text style={styles.mealMeta}>{item.category?.name || 'Kitchen'}</Text>
        <Text style={styles.mealPrice}>{formatMoney(item.price)}</Text>
      </View>
    </Pressable>
  );
}

function OrdersView({ orders, activeOrders, language, statusFilter, onFilter, onOpen, hasMore, loadingMore }) {
  const mergedOrders = [
    ...activeOrders,
    ...orders.filter((order) => !activeOrders.some((active) => active.id === order.id))
  ];
  const statusOptions = ['ALL', ...Array.from(new Set(mergedOrders.map((order) => order.status || 'PENDING')))];
  const visibleOrders = statusFilter === 'ALL' ? mergedOrders : mergedOrders.filter((order) => (order.status || 'PENDING') === statusFilter);
  return (
    <View>
      <Text style={styles.pageTitle}>{t(language, 'orders')}</Text>
      {mergedOrders.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRail}>
          {statusOptions.map((status) => (
            <Pressable key={status} style={[styles.filterChip, statusFilter === status && styles.filterChipActive]} onPress={() => onFilter(status)}>
              <Text style={[styles.filterChipText, statusFilter === status && styles.filterChipTextActive]}>{status === 'ALL' ? t(language, 'all') : status.replaceAll('_', ' ')}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {visibleOrders.length ? visibleOrders.map((order) => (
        <Pressable key={order.id || order.orderNo} style={styles.orderCard} onPress={() => onOpen(order)}>
          <View style={styles.orderCardTop}>
            <Text style={styles.orderNo}>{order.orderNo}</Text>
            <Ionicons name="chevron-forward" size={20} color="#07142a" />
          </View>
          <Text style={styles.orderMeta}>{(order.items || []).length} items - {formatMoney(order.total)}</Text>
          <Text style={styles.status}>{(order.status || 'PENDING').replaceAll('_', ' ')}</Text>
          {order.isGift ? <Text style={styles.orderMeta}>For {order.recipientName}</Text> : null}
          <Text style={styles.orderMeta}>{order.deliveryAddress}</Text>
        </Pressable>
      )) : <Text style={styles.emptyText}>{mergedOrders.length ? t(language, 'noOrdersForStatus') : t(language, 'noOrdersYet')}</Text>}
      {loadingMore ? <ActivityIndicator color={brandRed} style={{ marginVertical: 16 }} /> : hasMore ? <Text style={styles.emptyText}>Scroll to load more orders</Text> : null}
    </View>
  );
}

function OrderReviewItem({ item, order, language }) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const menuItemId = item.menuItemId || item.menuItem?.id;

  const submitReview = async () => {
    if (!menuItemId) return Alert.alert('ChopASAP', 'This meal cannot be reviewed from this order.');
    setSaving(true);
    try {
      await api.createMealReview(menuItemId, {
        customerName: order.customerName || 'Customer',
        customerPhone: order.customerPhone || '',
        rating,
        comment
      });
      setSubmitted(true);
      setComment('');
      Alert.alert('ChopASAP', 'Thanks for your review.');
    } catch (error) {
      Alert.alert('ChopASAP', error.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.orderReviewBox}>
      <Text style={styles.cardTitle}>{t(language, 'rateThisMeal')}</Text>
      <View style={styles.ratingRow}>
        {[1, 2, 3, 4, 5].map((value) => (
          <Pressable key={value} onPress={() => setRating(value)} disabled={submitted}>
            <Ionicons name={value <= rating ? 'star' : 'star-outline'} size={23} color="#f5a400" />
          </Pressable>
        ))}
      </View>
      <TextInput
        style={styles.reviewInput}
        value={comment}
        onChangeText={setComment}
        editable={!submitted}
        placeholder={submitted ? t(language, 'reviewed') : t(language, 'reviewPlaceholder')}
        placeholderTextColor="#9aa4ad"
        multiline
      />
      <Pressable style={[styles.secondaryButton, (saving || submitted) && styles.disabled]} onPress={submitReview} disabled={saving || submitted}>
        <Text style={styles.secondaryButtonText}>{submitted ? t(language, 'reviewed') : saving ? t(language, 'submitting') : t(language, 'submitReview')}</Text>
      </Pressable>
    </View>
  );
}

function OrderTrackingCard({ order }) {
  const events = order.trackingEvents || [];
  const currentStatus = order.status || 'PENDING';
  const currentIndex = Math.max(0, deliveryMilestones.indexOf(currentStatus));
  const progress = currentStatus === 'CANCELLED' ? 0 : Math.min(100, ((currentIndex + 1) / deliveryMilestones.length) * 100);
  const mapUrl = trackingMapUrl(order);
  return (
    <View style={styles.trackingCard}>
      <View style={styles.trackingHeader}>
        <View>
          <Text style={styles.trackingEyebrow}>Order progress</Text>
          <Text style={styles.trackingTitle}>{deliveryStatusLabels[currentStatus] || currentStatus.replaceAll('_', ' ')}</Text>
        </View>
        <View style={styles.etaPill}>
          <Ionicons name="time-outline" size={15} color={brandRed} />
          <Text style={styles.etaText}>{order.etaMinutes ? `${order.etaMinutes} min` : 'Time not confirmed'}</Text>
        </View>
      </View>

      {mapUrl ? (
        <Image source={imageSource(mapUrl)} style={styles.mapPreview} />
      ) : (
        <View style={[styles.mapPreview, { justifyContent: 'center', padding: 20 }]}><Text style={styles.cardCopy}>Live location is not available for this order. Status updates appear below.</Text></View>
      )}

      <View style={styles.trackingStats}>
        <Text style={styles.trackingStat}>{order.distanceKm ? `${Number(order.distanceKm).toFixed(1)} km left` : 'Distance updating'}</Text>
        <Text style={styles.trackingStat}>{order.driverSpeedKph ? `${Number(order.driverSpeedKph).toFixed(0)} km/h` : 'Speed updating'}</Text>
        <Text style={styles.trackingStat}>{order.trackingUpdatedAt ? new Date(order.trackingUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Waiting for driver'}</Text>
      </View>

      <View style={styles.driverBox}>
        {order.driverPhotoUrl ? <Image source={imageSource(order.driverPhotoUrl)} style={styles.driverPhoto} /> : <View style={styles.driverPhotoFallback}><Ionicons name="person" size={18} color="#171B25" /></View>}
        <View style={styles.driverInfo}>
          <Text style={styles.driverName}>{order.driverName || 'Driver not assigned yet'}</Text>
          <Text style={styles.driverMeta}>{order.vehicleInfo || 'Vehicle details will appear here'}</Text>
        </View>
        <Ionicons name="call-outline" size={20} color={brandRed} />
      </View>

      <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${progress}%` }]} /></View>
      <View style={styles.timelineList}>
        {(events.length ? events : [{ status: currentStatus, title: deliveryStatusLabels[currentStatus], createdAt: order.createdAt }]).map((event, index) => (
          <View key={event.id || `${event.status}-${index}`} style={styles.timelineRow}>
            <View style={styles.timelineDot} />
            <View style={styles.timelineCopy}>
              <Text style={styles.timelineTitle}>{event.title || deliveryStatusLabels[event.status] || event.status?.replaceAll('_', ' ')}</Text>
              <Text style={styles.timelineTime}>{event.createdAt ? new Date(event.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Now'}</Text>
              {event.message ? <Text style={styles.timelineMessage}>{event.message}</Text> : null}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function OrderDetailModal({ visible, order, language, onClose, onWhatsApp, onReorder }) {
  if (!order) return null;
  const items = order.items || [];
  const deliveryFeeValue = Number(order.deliveryFee || 0);
  const serviceFeeValue = Number(order.serviceFee || order.tax || 0);
  const subtotalValue = items.reduce((sum, item) => sum + orderItemTotal(item), 0);
  const totalValue = Number(order.total || subtotalValue + deliveryFeeValue + serviceFeeValue);
  return (
    <Modal visible={visible} animationType="slide">
      <SafeAreaView style={styles.detailScreen}>
        <View style={styles.checkoutHeader}>
          <Pressable onPress={onClose}><Ionicons name="chevron-back" size={26} color="#111" /></Pressable>
          <Text style={styles.checkoutTitle}>{t(language, 'orderDetails')}</Text>
          <View style={styles.headerSpacer} />
        </View>
        <ScrollView contentContainerStyle={styles.checkoutBody}>
          <View style={styles.orderDetailSummary}>
            <Text style={styles.orderDetailNo}>{order.orderNo || 'Order'}</Text>
            <Text style={styles.status}>{(order.status || 'PENDING').replaceAll('_', ' ')}</Text>
            <Text style={styles.orderMeta}>{order.customerName || 'Customer'}</Text>
            <Text style={styles.orderMeta}>{order.customerPhone}</Text>
            <Text style={styles.orderMeta}>{order.deliveryAddress || 'Not provided'}</Text>
          </View>
          <Pressable style={styles.secondaryButton} onPress={onWhatsApp}><Ionicons name="logo-whatsapp" size={20} color={brandRed} /><Text style={styles.secondaryButtonText}>Contact ChopASAP</Text></Pressable><Pressable style={styles.secondaryButton} onPress={onReorder}><Text style={styles.secondaryButtonText}>Reorder available meals</Text></Pressable>
          <OrderTrackingCard order={order} />
          <View style={styles.checkoutList}>
            {items.length ? items.map((item, index) => (
              <View key={item.id || `${item.menuItemId || item.name}-${index}`} style={styles.orderDetailItemBlock}>
                <View style={styles.orderDetailItem}>
                  <Image source={imageSource(item.menuItem?.imageUrl || item.imageUrl, fallbackImage)} style={styles.orderDetailImage} />
                  <View style={styles.checkoutItemInfo}>
                    <Text style={styles.checkoutItemName}>{orderItemName(item)}</Text>
                    {item.variationName ? <Text style={styles.checkoutItemVariation}>{item.variationName}</Text> : null}
                    <Text style={styles.checkoutItemMeta}>{item.quantity || 1} item</Text>
                  </View>
                  <Text style={styles.priceValue}>{formatMoney(orderItemTotal(item))}</Text>
                </View>
                <OrderReviewItem item={item} order={order} language={language} />
              </View>
            )) : <Text style={styles.emptyText}>{t(language, 'noOrderItems')}</Text>}
          </View>
          {order.isGift ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{t(language, 'giftRecipient')}</Text>
              <Text style={styles.cardCopy}>{order.recipientName} - {order.recipientPhone}</Text>
              {order.recipientAddress ? <Text style={styles.cardCopy}>{order.recipientAddress}</Text> : null}
            </View>
          ) : null}
          {order.deliveryNote ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{t(language, 'restaurantNote')}</Text>
              <Text style={styles.cardCopy}>{order.deliveryNote}</Text>
            </View>
          ) : null}
          <PriceRows language={language} subtotal={subtotalValue} deliveryFee={deliveryFeeValue} serviceFee={serviceFeeValue} total={totalValue} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function SupportView({ settings, language, onReserve, onPromote }) {
  const supportUrl = `https://wa.me/${cleanPhone(settings.supportPhone)}?text=${encodeURIComponent('Hello ChopASAP, I need support with my order.')}`;
  const restaurantLocation = settings.restaurantLocation || defaultRestaurantLocation;
  return (
    <View>
      <Text style={styles.pageTitle}>{t(language, 'support')}</Text>
      <View style={styles.supportCard}>
        <Ionicons name="logo-whatsapp" size={34} color="#0b8f4f" />
        <Text style={styles.supportTitle}>{t(language, 'whatsappSupport')}</Text>
        <Text style={styles.supportText}>{settings.supportPhone || 'Support number not set'}</Text>
        <Pressable style={styles.primaryButton} onPress={() => Linking.openURL(supportUrl)}>
          <Text style={styles.primaryButtonText}>{t(language, 'support')}</Text>
        </Pressable>
      </View>
      <Pressable
        style={[styles.supportCard, styles.restaurantProfileCard]}
        accessibilityRole="button"
        onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(restaurantLocation)}`).catch(() => Alert.alert('ChopASAP', 'Could not open the restaurant location.'))}
      >
        <Image source={logo} style={styles.restaurantLogo} />
        <Text style={styles.supportTitle}>{settings.restaurantName || 'ChopASAP'}</Text>
        <Text style={styles.supportText}>{restaurantLocation}</Text>
        <Text style={styles.cardCopy}>Currently processing customer orders in Yaoundé only.</Text>
        <Text style={styles.linkText}>View restaurant location</Text>
      </Pressable>
      <View style={styles.actionRow}>
        <Pressable style={styles.actionButton} onPress={onReserve}>
          <Ionicons name="calendar-outline" size={19} color={brandRed} />
          <Text style={styles.actionText}>{t(language, 'reserveMeal')}</Text>
        </Pressable>
        <Pressable style={styles.actionButton} onPress={onPromote}>
          <Ionicons name="megaphone-outline" size={19} color={brandRed} />
          <Text style={styles.actionText}>{t(language, 'promote')}</Text>
        </Pressable>
      </View>
      {supportFaqs.map((faq) => (
        <View key={faq.question} style={styles.faqCard}>
          <Text style={styles.cardTitle}>{faq.question}</Text>
          <Text style={styles.cardCopy}>{faq.answer}</Text>
        </View>
      ))}
    </View>
  );
}

function ProfileView({ customer, customerForm, setCustomerForm, language, chooseLanguage, profileTab, setProfileTab, rank, orders, referralLink, saving, onShareReferral, onPickAvatar, onUpdateProfile, onSwitchAccount, onOpenPrivacyPolicy, onRequestAccountDeletion, onNavigate }) {
  return (
    <View>
      <View style={styles.profileHeader}>
        <Pressable onPress={onPickAvatar}>
          {customer.profileImageUrl ? <Image source={imageSource(customer.profileImageUrl)} style={styles.avatar} /> : <View style={styles.avatarFallback}><Ionicons name="person" size={34} color="#fff" /></View>}
          <View style={styles.avatarEditBadge}>
            <Ionicons name="camera" size={14} color="#fff" />
          </View>
        </Pressable>
        <View style={styles.profileNameBox}>
          <Text style={styles.profileName}>{customer.name}</Text>
          <Text style={styles.profilePhone}>{customer.phone}</Text>
          <Pressable style={styles.avatarUploadButton} onPress={onPickAvatar} disabled={saving}>
            <Text style={styles.avatarUploadText}>{saving ? t(language, 'uploading') : 'Upload profile image'}</Text>
          </Pressable>
        </View>
      </View>
      <View style={styles.statsRow}>
        <StatPill icon="receipt-outline" label={t(language, 'totalOrders')} value={orders.length || customer.orderCount || 0} />
        <StatPill icon="trophy-outline" label={t(language, 'points')} value={customer.points || 0} />
        <StatPill icon="gift-outline" label={t(language, 'referrals')} value={customer.referralCount || 0} />
      </View>
      <View style={styles.rankCard}>
        <Text style={styles.rankLabel}>{rank.title}</Text>
        <Text style={styles.rankCopy}>{rank.next}</Text>
      </View>
      <LoyaltyCard customer={customer} collapsible />
      <View style={styles.accountLinks}>{[['favorites','heart-outline','Favourites'],['support','headset-outline','Contact support'],['orders','receipt-outline','Order history'],['notifications','notifications-outline','Notifications']].map(([id,icon,label]) => <Pressable key={id} style={styles.accountLink} onPress={() => onNavigate(id)}><Ionicons name={icon} size={20} color={brandRed} /><Text style={styles.cardTitle}>{label}</Text><Ionicons name="chevron-forward" size={18} color={tokens.colors.muted} /></Pressable>)}</View>
      <Pressable style={styles.accountLink} onPress={onOpenPrivacyPolicy}>
        <Ionicons name="shield-checkmark-outline" size={20} color={brandRed} />
        <Text style={styles.cardTitle}>Privacy Policy</Text>
        <Ionicons name="chevron-forward" size={18} color={tokens.colors.muted} />
      </Pressable>
      <View style={styles.segment}>
        <Pressable style={[styles.segmentButton, profileTab === 'referral' && styles.segmentActive]} onPress={() => setProfileTab('referral')}>
          <Text style={[styles.segmentText, profileTab === 'referral' && styles.segmentTextActive]}>{t(language, 'shareReferral')}</Text>
        </Pressable>
        <Pressable style={[styles.segmentButton, profileTab === 'details' && styles.segmentActive]} onPress={() => setProfileTab('details')}>
          <Text style={[styles.segmentText, profileTab === 'details' && styles.segmentTextActive]}>{t(language, 'accountDetails')}</Text>
        </Pressable>
      </View>
      {profileTab === 'referral' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t(language, 'shareReferral')}</Text>
          <Text style={styles.cardCopy}>{t(language, 'referralHelp')}</Text>
          <Text style={styles.linkText} numberOfLines={1}>{referralLink}</Text>
          <Pressable style={styles.primaryButton} onPress={onShareReferral}>
            <Ionicons name="share-social-outline" size={18} color="#fff" />
            <Text style={styles.primaryButtonText}>{t(language, 'share')}</Text>
          </Pressable>
          <View style={styles.languageSwitch}>
            <Text style={styles.fieldLabel}>{t(language, 'language')}</Text>
            <View style={styles.languageButtons}>
              <Pressable style={[styles.smallLang, language === 'en' && styles.smallLangActive]} onPress={() => chooseLanguage('en')}><Text style={language === 'en' ? styles.smallLangTextActive : styles.smallLangText}>English</Text></Pressable>
              <Pressable style={[styles.smallLang, language === 'fr' && styles.smallLangActive]} onPress={() => chooseLanguage('fr')}><Text style={language === 'fr' ? styles.smallLangTextActive : styles.smallLangText}>Français</Text></Pressable>
            </View>
          </View>
        </View>
      ) : (
        <View style={styles.card}>
          <Field label={t(language, 'name')} value={customerForm.name} onChangeText={(name) => setCustomerForm({ ...customerForm, name })} />
          <Field label={t(language, 'phone')} value={customerForm.phone} onChangeText={(phone) => setCustomerForm({ ...customerForm, phone })} keyboardType="phone-pad" />
          <Field label={t(language, 'addressOptional')} value={customerForm.address || ''} onChangeText={(address) => setCustomerForm({ ...customerForm, address })} />
          <CameroonLocationPicker
            region={customerForm.region}
            city={customerForm.city}
            onChange={(location) => setCustomerForm({ ...customerForm, ...location })}
            disabled={saving}
          />
          <Pressable style={[styles.primaryButton, saving && styles.disabled]} onPress={onUpdateProfile} disabled={saving}>
            <Text style={styles.primaryButtonText}>{t(language, 'saveProfile')}</Text>
          </Pressable>
          <Pressable style={styles.switchAccountButton} onPress={onSwitchAccount}>
            <Ionicons name="swap-horizontal-outline" size={18} color={brandRed} />
            <Text style={styles.switchAccountText}>{t(language, 'switchAccount')}</Text>
          </Pressable>
        </View>
      )}
      <Pressable style={styles.accountLink} onPress={onRequestAccountDeletion}>
        <Ionicons name="trash-outline" size={20} color={brandRed} />
        <Text style={styles.cardTitle}>Request account deletion</Text>
        <Ionicons name="chevron-forward" size={18} color={tokens.colors.muted} />
      </Pressable>
    </View>
  );
}

function ProfileModal({ visible, onClose, ...profileProps }) {
  return (
    <Modal visible={visible} animationType="slide">
      <SafeAreaView style={styles.detailScreen}>
        <View style={styles.checkoutHeader}>
          <Text style={styles.pageTitle}>{t(profileProps.language, 'profile')}</Text>
          <Pressable onPress={onClose}><Ionicons name="close" size={26} color="#111" /></Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.checkoutBody}>
          <ProfileView {...profileProps} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function PrivacyPolicyModal({ visible, onClose }) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.detailScreen}>
        <View style={styles.checkoutHeader}>
          <Text style={styles.pageTitle}>Privacy Policy</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close privacy policy" onPress={onClose}>
            <Ionicons name="close" size={26} color="#111" />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.checkoutBody}>
          <Text style={styles.cardCopy}>Last updated: {privacyPolicy.updated}</Text>
          <Text style={styles.cardCopy}>{privacyPolicy.introduction}</Text>
          {privacyPolicy.sections.map(section => (
            <View key={section.title} style={styles.card}>
              <Text style={styles.cardTitle}>{section.title}</Text>
              <Text style={styles.cardCopy}>{section.body}</Text>
            </View>
          ))}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function CheckoutItem({ item, updateQty }) {
  const remove = () => Alert.alert('Remove meal?', item.name, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => updateQty(item.cartItemId, -999) }]);
  return <View style={styles.cartItemNew}>
    <View style={{ flexDirection: 'row', gap: 12 }}><Image source={imageSource(item.imageUrl, fallbackImage)} style={{ width: 72, height: 72, borderRadius: 12 }} /><View style={{ flex: 1 }}><Text style={styles.cardTitle}>{item.name}</Text>{item.variationName ? <Text style={styles.cardCopy}>{item.variationName}</Text> : null}{item.note ? <Text style={styles.cardCopy}>Instructions: {item.note}</Text> : null}<Text style={styles.cardCopy}>{fcfa(item.price)} each</Text><Text style={styles.mealPrice}>{fcfa(item.price * item.quantity)}</Text></View></View>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Pressable accessibilityLabel="Remove meal" style={styles.quantityAction} onPress={remove}><Ionicons name="trash-outline" size={20} color={brandRed} /></Pressable><View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Pressable accessibilityLabel="Decrease quantity" style={styles.quantityAction} onPress={() => item.quantity === 1 ? remove() : updateQty(item.cartItemId, -1)}><Ionicons name="remove" size={20} /></Pressable><Text>{item.quantity}</Text><Pressable accessibilityLabel="Increase quantity" style={styles.quantityAction} disabled={item.quantity >= 99} onPress={() => updateQty(item.cartItemId, 1)}><Ionicons name="add" size={20} /></Pressable></View></View>
  </View>;
}

function PriceRows({ language, subtotal, deliveryFee, serviceFee, total, pricing = {} }) {
  return (
    <View style={styles.priceRows}>
      <View style={styles.priceRow}><Text style={styles.priceLabel}>{t(language, 'subtotal')}</Text><Text style={styles.priceValue}>{formatMoney(subtotal)}</Text></View>
      <View style={styles.priceRow}><Text style={styles.priceLabel}>{t(language, 'promotion')}</Text><Text style={styles.discountValue}>-{formatMoney(0)}</Text></View>
      <View style={styles.priceRow}><Text style={styles.priceLabel}>{t(language, 'deliveryFee')}</Text><Text style={styles.priceValue}>{formatMoney(deliveryFee)}</Text></View>
      {Number(pricing.mealDiscount) > 0 ? <View style={styles.priceRow}><Text style={styles.discountValue}>Monthly meal reward</Text><Text style={styles.discountValue}>−{formatMoney(pricing.mealDiscount)}</Text></View> : null}
      {Number(pricing.deliveryDiscount) > 0 ? <View style={styles.priceRow}><Text style={styles.discountValue}>Free delivery reward</Text><Text style={styles.discountValue}>−{formatMoney(pricing.deliveryDiscount)}</Text></View> : null}
      {Number(pricing.pointsRedeemed) > 0 ? <View style={styles.priceRow}><Text style={styles.discountValue}>Points redeemed</Text><Text style={styles.discountValue}>−{formatMoney(pricing.pointsRedeemed)}</Text></View> : null}
      <View style={styles.priceRow}><Text style={styles.priceLabel}>{t(language, 'taxesFees')}</Text><Text style={styles.priceValue}>{formatMoney(serviceFee)}</Text></View>
      <View style={styles.priceRow}><Text style={styles.priceTotalLabel}>{t(language, 'total')}</Text><Text style={styles.priceTotal}>{formatMoney(total)}</Text></View>
    </View>
  );
}

function CheckoutModal({ visible, language, cart, step, setStep, fulfillment, setFulfillment, orderForm, setOrderForm, updateQty, subtotal, deliveryFee, serviceFee, total, customer, loyaltyPricing, usePoints, setUsePoints, useMonthlyReward, setUseMonthlyReward, saving, onClose, onShop, onSubmit }) {
  return (
    <Modal visible={visible} animationType="slide">
      <SafeAreaView style={styles.detailScreen}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.checkoutHeader}>
          <Pressable onPress={step === 'details' ? () => setStep('cart') : onClose}><Ionicons name={step === 'details' ? 'chevron-back' : 'close'} size={26} color="#111" /></Pressable>
          <Text style={styles.checkoutTitle}>{t(language, 'checkout')}</Text>
          <View style={styles.headerSpacer} />
        </View>
        {step === 'cart' ? (
          cart.length ? (
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.checkoutBodyFlush}>
              <View style={styles.checkoutList}>
                {cart.map((item) => <CheckoutItem key={item.cartItemId} item={item} address={orderForm.deliveryAddress} updateQty={updateQty} />)}
              </View>
              <View style={styles.cartTotals}>
                <View style={styles.priceRow}><Text style={styles.priceTotalLabel}>{t(language, 'itemsTotal')}</Text><Text style={styles.priceValue}>{formatMoney(subtotal)}</Text></View>
                <View style={styles.priceRow}><Text style={styles.priceTotalLabel}>{t(language, 'delivery')}</Text><Text style={styles.priceValue}>{formatMoney(deliveryFee)}</Text></View>
                <View style={styles.cartGrandTotal}><Text style={styles.priceTotalLabel}>{t(language, 'total')}</Text><Text style={styles.priceTotal}>{formatMoney(total)}</Text></View>
              </View>
              <View style={styles.checkoutCtaBox}>
                <Pressable style={styles.checkoutButton} onPress={() => setStep('details')}>
                  <Text style={styles.primaryButtonText}>{t(language, 'proceedCheckout')}</Text>
                </Pressable>
              </View>
            </ScrollView>
          ) : (
            <View style={styles.emptyCartScreen}>
              <Ionicons name="bag-outline" size={82} color={brandRed} />
              <Text style={styles.emptyCartTitle}>{t(language, 'emptyBasketTitle')}</Text>
              <Text style={styles.emptyCartCopy}>{t(language, 'emptyBasketCopy')}</Text>
              <Pressable style={styles.checkoutButton} onPress={onShop}>
                <Text style={styles.primaryButtonText}>{t(language, 'startShopping')}</Text>
              </Pressable>
            </View>
          )
        ) : (
          <ScrollView contentContainerStyle={styles.checkoutBodyFlush}>
            <View style={styles.segmentPill}>
              {['delivery', 'reserve'].map((item) => (
                <Pressable key={item} style={[styles.segmentPillButton, fulfillment === item && styles.segmentPillActive]} onPress={() => setFulfillment(item)}>
                  <Text style={styles.segmentPillText}>{t(language, item)}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.detailRows}>
              <FieldRow icon="location" label={fulfillment === 'delivery' ? 'Delivery address' : 'Reserve onsite'} hint={fulfillment === 'delivery' ? 'Tell us where to deliver your order.' : 'No delivery details are needed for reserve orders.'}>
                {fulfillment === 'delivery' ? (
                  <TextInput style={styles.rowInput} placeholder="Example: Bonanjo, street, landmark" placeholderTextColor="#9aa4ad" value={orderForm.deliveryAddress} onChangeText={(deliveryAddress) => setOrderForm({ ...orderForm, deliveryAddress })} />
                ) : (
                  <Text style={styles.rowStatic}>{t(language, 'pickupOnsite')}</Text>
                )}
              </FieldRow>
              {fulfillment === 'delivery' ? (
                <>
                  <FieldRow icon="person" label="Your name" hint="The restaurant will use this name for your order.">
                    <TextInput style={styles.rowInput} placeholder="Example: Amina N." placeholderTextColor="#9aa4ad" value={orderForm.customerName} onChangeText={(customerName) => setOrderForm({ ...orderForm, customerName })} />
                  </FieldRow>
                  <FieldRow icon="call" label="Phone number" hint="We need this to confirm your order if necessary.">
                    <TextInput style={styles.rowInput} placeholder="Example: 671286999" placeholderTextColor="#9aa4ad" value={orderForm.customerPhone} onChangeText={(customerPhone) => setOrderForm({ ...orderForm, customerPhone })} keyboardType="phone-pad" />
                  </FieldRow>
                </>
              ) : null}
            </View>
            <View style={styles.giftPanel}>
              <View style={styles.giftText}>
                <Text style={styles.cardTitle}>{t(language, 'orderForSomeoneElse')}</Text>
                <Text style={styles.cardCopy}>{t(language, 'orderGiftHelp')}</Text>
              </View>
              <Switch value={orderForm.isGift} onValueChange={(isGift) => setOrderForm({ ...orderForm, isGift })} trackColor={{ true: '#ffd8dc' }} thumbColor={orderForm.isGift ? brandRed : '#f4f4f5'} />
            </View>
            {orderForm.isGift ? (
              <View style={styles.giftFields}>
                <Field label="Loved one's name" value={orderForm.recipientName} onChangeText={(recipientName) => setOrderForm({ ...orderForm, recipientName })} />
                <Field label="Loved one's phone" value={orderForm.recipientPhone} onChangeText={(recipientPhone) => setOrderForm({ ...orderForm, recipientPhone })} keyboardType="phone-pad" />
                {fulfillment === 'delivery' ? <Field label="Loved one's delivery address" value={orderForm.recipientAddress} onChangeText={(recipientAddress) => setOrderForm({ ...orderForm, recipientAddress })} /> : null}
              </View>
            ) : null}
            <View style={styles.deliveryTimeRow}>
              <Text style={styles.priceTotalLabel}>{fulfillment === 'delivery' ? 'Delivery time' : 'Reserve time'}</Text>
              <Text style={styles.priceValue}>Restaurant confirmation</Text>
            </View>
            <View style={styles.noteBox}>
              <Text style={styles.noteLabel}>{t(language, 'restaurantMessage')}</Text>
              <TextInput style={styles.noteInput} placeholder="Example: less pepper, call before delivery, no onions" placeholderTextColor="#9aa4ad" value={orderForm.deliveryNote} onChangeText={(deliveryNote) => setOrderForm({ ...orderForm, deliveryNote })} multiline />
            </View>
            <View style={styles.checkoutSectionHeader}>
              <Text style={styles.priceTotalLabel}>{t(language, 'yourItems')}</Text>
              <Pressable onPress={onShop}><Text style={styles.seeMenu}>{t(language, 'seeMenu')}</Text></Pressable>
            </View>
            <View style={styles.checkoutList}>
              {cart.map((item) => <CheckoutItem key={item.cartItemId} item={item} address={orderForm.deliveryAddress} updateQty={updateQty} />)}
            </View>
            <Pressable style={styles.addMoreButton} onPress={onShop}>
              <Ionicons name="add" size={16} color="#07142a" />
              <Text style={styles.addMoreText}>{t(language, 'addMoreItems')}</Text>
            </Pressable>
            {customer ? <View style={{ paddingHorizontal: 16 }}><LoyaltyCard customer={customer} usePoints={usePoints} setUsePoints={setUsePoints} useMonthlyReward={useMonthlyReward} setUseMonthlyReward={setUseMonthlyReward} pricing={loyaltyPricing} disabled={saving} /></View> : null}
            <PriceRows language={language} subtotal={subtotal} deliveryFee={deliveryFee} serviceFee={serviceFee} total={total} pricing={loyaltyPricing} />
            <View style={styles.checkoutCtaBox}>{/*<Text style={styles.cardCopy}>Your order is saved first. WhatsApp opens a prepared message for you to send and finalize arrangements.</Text> */}
              <Text style={[styles.cardCopy, { marginBottom: 12 }]}>We check your location once to confirm Yaoundé service availability. The service-area check coordinates are not saved.</Text>
              <Pressable style={[styles.checkoutButton, (saving || !cart.length) && styles.disabled]} onPress={onSubmit} disabled={saving || !cart.length || (fulfillment === 'delivery' && !orderForm.deliveryAddress.trim())}>
                <Text style={styles.primaryButtonText}>{saving ? 'Saving your order' : 'Place Order'}</Text>
              </Pressable>
            </View>
          </ScrollView>
        )}
      </KeyboardAvoidingView></SafeAreaView>
    </Modal>
  );
}

function FieldRow({ icon, label, hint, children }) {
  return (
    <View style={styles.fieldRow}>
      <Ionicons name={icon} size={25} color="#07142a" />
      <View style={styles.fieldRowBody}>
        <Text style={styles.fieldLabel}>{label}</Text>
        {children}
        <Text style={styles.fieldHint}>{hint}</Text>
      </View>
    </View>
  );
}

function SuccessModal({ visible, order, language, onClose, onWhatsApp, onView }) {
  return <Modal visible={visible} animationType="slide"><SafeAreaView style={styles.successScreen}><ScrollView contentContainerStyle={styles.successCard}>
    <Ionicons name="checkmark-circle-outline" size={56} color={tokens.colors.success} />
    <Text style={styles.successTitle}>Order received</Text><Text style={styles.cardTitle}>{order?.orderNo}</Text>
    <Text style={styles.cardCopy}>{orderStatusLabels[order?.status] || order?.status}</Text>
    <Text style={styles.cardCopy}>Your order is saved. Send the prepared WhatsApp message to finalize arrangements.</Text>
    {order?.items?.map(item => <Text key={item.id} style={styles.cardCopy}>{item.quantity} ? {item.menuItem?.name} ? {fcfa(item.total)}</Text>)}
    <Text style={styles.priceTotal}>{fcfa(order?.total)}</Text>
    <Pressable style={styles.primaryButton} onPress={onWhatsApp}><Text style={styles.primaryButtonText}>Continue to WhatsApp</Text></Pressable>
    <Pressable style={styles.secondaryButton} onPress={onView}><Text style={styles.secondaryButtonText}>View order</Text></Pressable>
    <Pressable style={styles.secondaryButton} onPress={onClose}><Text style={styles.secondaryButtonText}>Continue shopping</Text></Pressable>
  </ScrollView></SafeAreaView></Modal>;
}

function FlashSaleModal({ visible, code, onClose, onShare }) {
  if (!code) return null;
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={styles.flashModal}>
          <View style={styles.flashIcon}><Ionicons name="flash" size={28} color="#fff" /></View>
          <Text style={styles.modalTitle}>{code.title}</Text>
          <Text style={styles.cardCopy}>{code.description || `Show this code for ${code.discountPercent || 10}% off onsite.`}</Text>
          <Text style={styles.codeBox}>{code.code}</Text>
          <Pressable style={styles.primaryButton} onPress={onShare}>
            <Ionicons name="share-social-outline" size={18} color="#fff" />
            <Text style={styles.primaryButtonText}>Share code</Text>
          </Pressable>
          <Pressable style={styles.linkButton} onPress={onClose}>
            <Text style={styles.linkButtonText}>Close</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function RewardModal({ visible, rewards, claim, claimingId, burst, onClaim, onClose }) {
  const streak = Number(claim?.streakCount || 0);
  const streakProgress = `${Math.min(100, (streak / 7) * 100)}%`;
  const burstScale = burst.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.18] });
  const burstOpacity = burst.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] });
  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.rewardOverlay}>
        <View style={styles.rewardSheet}>
          <View style={styles.checkoutHeader}>
            <Text style={styles.pageTitle}>Rewards</Text>
            <Pressable onPress={onClose}><Ionicons name="close" size={26} color="#111" /></Pressable>
          </View>
          <View style={styles.streakPanel}>
            <View>
              <Text style={styles.streakLabel}>Daily streak</Text>
              <Text style={styles.streakValue}>{streak || 0} day{streak === 1 ? '' : 's'}</Text>
            </View>
            <View style={styles.streakTrack}>
              <View style={[styles.streakFill, { width: streakProgress }]} />
            </View>
            <Text style={styles.streakHint}>{streak >= 7 ? 'Weekly streak completed' : `${Math.max(0, 7 - streak)} days to a full week`}</Text>
            <Animated.View style={[styles.rewardBurst, { opacity: burstOpacity, transform: [{ scale: burstScale }] }]}>
              <Ionicons name="sparkles" size={20} color="#fff" />
              <Text style={styles.rewardBurstText}>+{claim?.pointsEarned || 0}</Text>
            </Animated.View>
          </View>
          <ScrollView contentContainerStyle={styles.checkoutBody}>
            {rewards.length ? rewards.map((reward) => (
              <View key={reward.id} style={styles.rewardCard}>
                <View style={styles.rewardCardHeader}>
                  <View style={styles.rewardIcon}>
                    <Ionicons name={reward.type === 'DAILY_STREAK' ? 'flame-outline' : 'gift-outline'} size={20} color={brandRed} />
                  </View>
                  <View style={styles.rewardCardCopy}>
                    <Text style={styles.cardTitle}>{reward.title}</Text>
                    {reward.description ? <Text style={styles.cardCopy}>{reward.description}</Text> : null}
                  </View>
                </View>
                <Pressable style={[styles.claimButton, claimingId === reward.id && styles.disabled]} disabled={claimingId === reward.id} onPress={() => onClaim(reward)}>
                  <Ionicons name="sparkles-outline" size={17} color="#fff" />
                  <Text style={styles.claimButtonText}>{claimingId === reward.id ? 'Claiming...' : reward.ctaLabel || 'Claim reward'}</Text>
                </Pressable>
                {claim?.reward?.id === reward.id ? (
                  <Text style={styles.claimResult}>{claim.alreadyClaimed ? 'Already claimed today. Keep your streak tomorrow.' : `Reward claimed. ${claim.pointsEarned} points added.`}</Text>
                ) : null}
              </View>
            )) : <Text style={styles.emptyText}>No rewards are active right now.</Text>}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function ReservationModal({ visible, language, form, setForm, saving, onClose, onSubmit }) {
  return (
    <Modal visible={visible} animationType="slide">
      <SafeAreaView style={styles.detailScreen}>
        <View style={styles.checkoutHeader}>
          <Text style={styles.pageTitle}>{t(language, 'reserveMeal')}</Text>
          <Pressable onPress={onClose}><Ionicons name="close" size={26} color="#111" /></Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.checkoutBody}>
          <Field label="Your name" value={form.customerName} onChangeText={(customerName) => setForm({ ...form, customerName })} />
          <Field label="Phone number" value={form.customerPhone} onChangeText={(customerPhone) => setForm({ ...form, customerPhone })} keyboardType="phone-pad" />
          <Field label="Email optional" value={form.customerEmail} onChangeText={(customerEmail) => setForm({ ...form, customerEmail })} keyboardType="email-address" />
          <Field label="Party size" value={String(form.partySize)} onChangeText={(partySize) => setForm({ ...form, partySize })} keyboardType="number-pad" />
          <Field label="Reserve time" value={form.reservationAt} onChangeText={(reservationAt) => setForm({ ...form, reservationAt })} placeholder="2026-08-01T18:30:00" />
          <Field label="Meal preference optional" value={form.mealPreference} onChangeText={(mealPreference) => setForm({ ...form, mealPreference })} />
          <Field label="Reservation note optional" value={form.note} onChangeText={(note) => setForm({ ...form, note })} multiline />
          <Pressable style={[styles.primaryButton, saving && styles.disabled]} onPress={onSubmit} disabled={saving}>
            <Text style={styles.primaryButtonText}>{saving ? 'Submitting...' : 'Request reservation'}</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function PromotionModal({ visible, language, form, setForm, saving, onPickImage, onClose, onSubmit }) {
  return (
    <Modal visible={visible} animationType="slide">
      <SafeAreaView style={styles.detailScreen}>
        <View style={styles.checkoutHeader}>
          <Text style={styles.pageTitle}>{t(language, 'promoteOnChopasap')}</Text>
          <Pressable onPress={onClose}><Ionicons name="close" size={26} color="#111" /></Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.checkoutBody}>
          <Field label="Business name" value={form.businessName} onChangeText={(businessName) => setForm({ ...form, businessName })} />
          <Field label="Contact name" value={form.contactName} onChangeText={(contactName) => setForm({ ...form, contactName })} />
          <Field label="Phone number" value={form.contactPhone} onChangeText={(contactPhone) => setForm({ ...form, contactPhone })} keyboardType="phone-pad" />
          <Field label="Email optional" value={form.contactEmail} onChangeText={(contactEmail) => setForm({ ...form, contactEmail })} keyboardType="email-address" />
          <Field label="Promotion title" value={form.title} onChangeText={(title) => setForm({ ...form, title })} />
          <Field label="Description" value={form.description} onChangeText={(description) => setForm({ ...form, description })} multiline />
          <View style={styles.uploadCard}>
            {form.imageUrl ? <Image source={imageSource(form.imageUrl)} style={styles.uploadPreview} /> : <Ionicons name="image-outline" size={28} color={brandRed} />}
            <Pressable style={styles.secondaryButton} onPress={onPickImage}>
              <Text style={styles.secondaryButtonText}>{form.imageUrl ? 'Change image' : 'Upload image'}</Text>
            </Pressable>
          </View>
          <Field label="Website or social link optional" value={form.ctaUrl} onChangeText={(ctaUrl) => setForm({ ...form, ctaUrl })} />
          <Pressable style={[styles.primaryButton, saving && styles.disabled]} onPress={onSubmit} disabled={saving}>
            <Text style={styles.primaryButtonText}>{saving ? 'Submitting...' : 'Submit request'}</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function BottomTabs({ tab, setTab, language, activeOrderCount = 0, cartCount = 0, pulse }) {
  const tabs = [
    ['home', 'home-outline', t(language, 'home')],
    ['cart', 'bag-outline', 'Cart'],
    ['subscription', subscriptionIcon, 'Subscription'],
    ['orders', 'receipt-outline', t(language, 'orders')],
    ['account', 'person-outline', 'Account']
  ];
  return (
    <View style={styles.bottomTabs}>
      {tabs.map(([id, icon, label]) => (
        <Pressable key={id} style={styles.tabButton} onPress={() => setTab(id)}>
          <View>
            {id === 'subscription' ? (
              <Image
                source={icon}
                style={[styles.subscriptionTabIcon, { opacity: tab === id ? 1 : 0.55 }]}
                resizeMode="contain"
              />
            ) : (
              <Ionicons name={icon} size={21} color={tab === id ? brandRed : '#42495a'} />
            )}
            {(id === 'orders' && activeOrderCount) || (id === 'cart' && cartCount) ? (
              <Animated.View style={[styles.activeOrderTabBadge, { opacity: pulse || 1 }]}>
                <Text style={styles.activeOrderTabText}>{id === 'cart' ? cartCount : activeOrderCount}</Text>
              </Animated.View>
            ) : null}
          </View>
          <Text style={[styles.tabText, tab === id && styles.tabTextActive]} numberOfLines={1}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  cartItemNew: { padding: 16, gap: 12, borderBottomWidth: 1, borderBottomColor: tokens.colors.border, backgroundColor: '#fff' },
  quantityAction: { width: 44, height: 44, borderRadius: 12, backgroundColor: tokens.colors.background, alignItems: 'center', justifyContent: 'center' },
  welcome: { paddingHorizontal: 16, paddingBottom: 16, gap: 10 },
  greetingTitle: { fontSize: 26, fontWeight: '600', color: '#171B25', textAlign: 'center' },
  greetingDots: { flexDirection: 'row', justifyContent: 'center', gap: 5 },
  greetingDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#D5D9DF' },
  greetingDotActive: { width: 16, backgroundColor: brandRed },
  stickySearch: { backgroundColor: '#F8F9FB', paddingVertical: 8 },
  categoryRail: { gap: 8, paddingVertical: 16 },
  categoryChip: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: tokens.colors.border, backgroundColor: '#fff' },
  categoryChipActive: { borderColor: tokens.colors.primary, backgroundColor: '#fff5f5' },
  accountLinks: { gap: 12, marginBottom: 16 },
  accountLink: { flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 56, padding: 16, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: tokens.colors.border },
  relatedMealRail: {
    gap: 10,
    paddingVertical: 10,
    paddingRight: 16,
  },
  relatedMealCard: {
  width: 128,
  padding: 0,
  borderRadius: 12,
  backgroundColor: '#fff',
  borderWidth: 1,
  borderColor: '#D1D5DB',
  overflow: 'hidden',
  },
  relatedMealImage: {
  width: '100%',
  height: 88,
  },
  relatedMealName: {
  fontSize: 12,
  lineHeight: 17,
  minHeight: 34,
  fontWeight: '600',
  color: tokens.colors.text,
  marginHorizontal: 8,
  marginTop: 8,
  marginBottom: 4,
  },
  relatedMealPrice: {
  fontSize: 12,
  fontWeight: '700',
  color: brandRed,
  marginHorizontal: 8,
  marginBottom: 10,
  },
  relatedMealStatus: { fontSize: 11, color: '#737373', marginHorizontal: 8, marginBottom: 8 },
  popularSection: { width: '100%', alignSelf: 'stretch', marginTop: 18, marginBottom: 6, padding: 14, borderRadius: 0, backgroundColor: 'rgba(243,236,249,0.82)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.9)' },
  popularHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 8 },
  popularHeading: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  popularIcon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.72)', borderWidth: 1, borderColor: 'rgba(89,52,117,0.12)' },
  popularHeadingCopy: { flex: 1 },
  popularTitle: { color: tokens.colors.primaryDark, fontSize: 16, fontWeight: '700' },
  popularCaption: { marginTop: 2, color: 'rgba(45,0,80,0.65)', fontSize: 10, fontWeight: '600' },
  popularTotal: { color: tokens.colors.primaryDark, fontSize: 9, fontWeight: '700', letterSpacing: 0.6, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.72)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.9)', overflow: 'hidden' },
  popularRail: { gap: 12, paddingVertical: 8, paddingRight: 16 },
  popularMealCard: { width: 190, padding: 0, borderRadius: 16, backgroundColor: '#fff', borderWidth: 1, borderColor: '#eee6f4', marginBottom: 4, overflow: 'hidden' },
  popularMealCardPressed: { opacity: 0.94, transform: [{ scale: 0.985 }] },
  popularMealImage: { width: '100%', height: 124, backgroundColor: '#eee6f4' },
  popularBadges: { position: 'absolute', top: 8, left: 8, right: 8, flexDirection: 'row', justifyContent: 'space-between', gap: 5 },
  popularBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 5, backgroundColor: 'rgba(255,255,255,0.96)' },
  popularBadgeText: { color: tokens.colors.primaryDark, fontSize: 10, fontWeight: '700' },
  popularMealCategory: { position: 'absolute', bottom: 8, left: 8, maxWidth: '80%', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, backgroundColor: 'rgba(45,0,80,0.88)' },
  popularMealCategoryText: { color: '#fff', fontSize: 9, fontWeight: '700' },
  popularMealBody: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 68, paddingHorizontal: 10, paddingVertical: 9, backgroundColor: '#fff' },
  popularMealCopy: { flex: 1 },
  popularMealName: { color: tokens.colors.primaryDark, fontSize: 12, fontWeight: '700' },
  popularMealSubtitle: { marginTop: 3, color: '#8a7b95', fontSize: 9, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.4 },
  popularMealPrice: { color: tokens.colors.primaryDark, fontSize: 10, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 7, borderRadius: 10, backgroundColor: '#f4eef9', overflow: 'hidden' },
  safe: { flex: 1, backgroundColor: '#F8F9FB', paddingTop: 0 },
  appSafe: { flex: 1, backgroundColor: '#F8F9FB' },
  loader: { flex: 1, backgroundColor: '#fff8ef' },
  splashShell: { flex: 1, justifyContent: 'space-between', paddingHorizontal: 22, paddingTop: 54, paddingBottom: 34, backgroundColor: '#fff8ef' },
  splashTop: { alignItems: 'center' },
  splashLogoWrap: { width: 106, height: 106, alignItems: 'center', justifyContent: 'center' },
  splashLogoGlow: { position: 'absolute', width: 122, height: 122, borderRadius: 61, backgroundColor: '#ffd071', opacity: 0.28 },
  splashLogo: { width: 84, height: 84, borderRadius: 24, shadowColor: brandRed, shadowOpacity: 0.18, shadowRadius: 20 },
  splashBrand: { marginTop: 12, color: brandRed, fontSize: 24, fontWeight: '600', letterSpacing: 0 },
  splashTagline: { marginTop: 4, color: '#171B25', fontSize: 13, fontWeight: '600' },
  splashFoodStage: { height: 238, justifyContent: 'center' },
  splashFoodCard: { position: 'absolute', borderRadius: 24, backgroundColor: '#fff', padding: 8, shadowColor: '#4b2d12', shadowOpacity: 0.13, shadowRadius: 18, elevation: 6 },
  splashFoodCardLeft: { left: 0, top: 58, width: 116, transform: [{ rotate: '-5deg' }] },
  splashFoodCardMain: { alignSelf: 'center', top: 18, width: 152, zIndex: 2 },
  splashFoodCardRight: { right: 0, top: 82, width: 116, transform: [{ rotate: '5deg' }] },
  splashFoodImage: { width: '100%', height: 92, borderRadius: 18, backgroundColor: '#fff1ca' },
  splashFoodLabel: { marginTop: 7, minHeight: 30, color: '#171B25', fontSize: 10, lineHeight: 14, fontWeight: '600', textAlign: 'center' },
  splashSteamOne: { position: 'absolute', top: 8, left: '43%', width: 10, height: 42, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.72)', transform: [{ rotate: '-14deg' }] },
  splashSteamTwo: { position: 'absolute', top: 18, left: '52%', width: 8, height: 34, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.6)', transform: [{ rotate: '12deg' }] },
  splashRouteBox: { borderRadius: 24, backgroundColor: tokens.colors.primaryDark, padding: 16, gap: 12 },
  splashRouteRail: { height: 42, justifyContent: 'center' },
  splashRouteFill: { height: 5, borderRadius: 5, backgroundColor: '#2fbf71' },
  splashScooter: { position: 'absolute', left: 8, width: 38, height: 38, borderRadius: 19, backgroundColor: brandRed, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#fff' },
  splashRouteMeta: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  splashRoutePill: { minHeight: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 6 },
  splashRouteText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  splashMessageBox: { alignItems: 'center', gap: 8 },
  splashMessage: { color: '#171B25', fontSize: 21, lineHeight: 27, fontWeight: '600', textAlign: 'center' },
  splashLoadingText: { color: '#667085', fontSize: 12, fontWeight: '600', textAlign: 'center' },
  splashProgressTrack: { marginTop: 8, width: '76%', height: 7, borderRadius: 7, backgroundColor: '#ffe2b4', overflow: 'hidden' },
  splashProgressFill: { height: '100%', borderRadius: 7, backgroundColor: brandRed },
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(21,25,35,0.65)', padding: 18 },
  languageCard: { width: '100%', maxWidth: 380, borderRadius: 26, backgroundColor: '#fff', padding: 22, alignItems: 'center' },
  languageIcon: { width: 58, height: 58, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff1ca' },
  modalTitle: { marginTop: 14, fontSize: 24, fontWeight: '600', color: '#171B25', textAlign: 'center' },
  mutedCenter: { marginTop: 8, color: '#667085', textAlign: 'center', fontWeight: '700' },
  languageOption: { width: '100%', height: 50, borderRadius: 18, borderWidth: 1, borderColor: '#E5E7EB', alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  languageOptionActive: { backgroundColor: brandRed, borderColor: brandRed },
  languageOptionText: { fontWeight: '600', color: '#171B25' },
  languageOptionTextActive: { color: '#fff' },
  gate: { flex: 1, padding: 0, backgroundColor: '#eef7f9' },
  gateScroll: { flexGrow: 1 },
  gateCard: { overflow: 'hidden', width: '100%', minHeight: '100%', flex: 1, backgroundColor: '#fff', shadowColor: '#171a1f', shadowOpacity: 0.08, shadowRadius: 28, shadowOffset: { width: 0, height: 18 }, elevation: 12 },
  gateHeader: { alignItems: 'flex-start', backgroundColor: '#fff', padding: 24 },
  gateBadgeText: { fontSize: 12, fontWeight: '600', color: brandRed, letterSpacing: 0.6, textTransform: 'uppercase' },
  gateTitle: { marginTop: 18, color: '#171B25', fontSize: 28, fontWeight: '600', lineHeight: 36 },
  gateCopy: { marginTop: 10, color: '#5f6770', fontSize: 15, lineHeight: 22, fontWeight: '700' },
  gateArtwork: { width: '100%', alignItems: 'center', paddingVertical: 14 },
  stepBar: { width: '100%', flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginTop: 22 },
  stepSegment: { flex: 1, height: 4, borderRadius: 999, backgroundColor: '#f0f4f7' },
  stepSegmentActive: { backgroundColor: brandRed },
  stepRow: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 16 },
  stepLabel: { color: '#171B25', fontSize: 18, fontWeight: '600' },
  stepHighlight: { color: '#5f6770', fontSize: 14, fontWeight: '700' },
  stepIndicatorRow: { flexDirection: 'row', gap: 10, marginTop: 24 },
  stepDot: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#f3f6f8', alignItems: 'center', justifyContent: 'center' },
  stepDotActive: { backgroundColor: brandRed },
  stepDotText: { color: '#5f6770', fontWeight: '600' },
  stepDotTextActive: { color: '#fff' },
  stepTitle: { marginTop: 20, color: '#171B25', fontSize: 26, fontWeight: '600', lineHeight: 34 },
  stepSubtitle: { marginTop: 10, color: '#5f6770', fontSize: 15, lineHeight: 22, fontWeight: '600' },
  stepCard: { padding: 24, gap: 18, backgroundColor: '#fdfdfd' },
  optionalText: { color: '#5f6770', fontSize: 13, lineHeight: 20, marginTop: 0, marginBottom: 10, fontWeight: '700' },
  formBody: { flex: 1, justifyContent: 'space-between', padding: 24, gap: 16 },
  specialInstructionsField: { marginTop: 18, },
  specialInstructionsInput: {  marginTop: 8,  minHeight: 90, borderWidth: 1,  borderColor: '#E5E7EB', borderRadius: 12,  backgroundColor: '#fff',  padding: 12, fontSize: 14, color: '#171B25' , textAlignVertical: 'top',},
  field: { borderWidth: 1, borderColor: '#e4e7eb', backgroundColor: '#f8fbfc', borderRadius: 18, padding: 16 },
  fieldLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  fieldIcon: { marginTop: 2 },
  fieldLabel: { fontSize: 12, color: '#5f6770', fontWeight: '600', letterSpacing: 0.5 },
  input: { fontSize: 17, color: '#171B25', fontWeight: '600', minHeight: 26 },
  primaryButton: { minHeight: 56, borderRadius: 20, backgroundColor: brandRed, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 20, shadowColor: brandRed, shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '600', letterSpacing: 0.4 },
  softButton: { marginTop: 10, minHeight: 52, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f5f8fb' },
  softButtonText: { color: '#2b3b4c', fontWeight: '600', fontSize: 15 },
  skipButton: { marginTop: 10, minHeight: 52, borderRadius: 20, borderWidth: 1, borderColor: '#d1d9e0', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  skipButtonText: { color: '#5f6770', fontWeight: '600', fontSize: 15 },
  referralBadge: { backgroundColor: '#fff4d7', color: '#8b5f00', padding: 12, borderRadius: 16, textAlign: 'center', fontWeight: '600' },
  primaryButton: { minHeight: 56, borderRadius: 20, backgroundColor: brandRed, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 20, shadowColor: brandRed, shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '600', letterSpacing: 0.4 },
  softButton: { marginTop: 10, minHeight: 52, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f5f8fb' },
  softButtonText: { color: '#2b3b4c', fontWeight: '600', fontSize: 15 },
  driverModeButton: { minHeight: 44, borderRadius: 14, borderWidth: 1, borderColor: '#ffd5d7', backgroundColor: '#fff8f8', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  driverModeText: { color: brandRed, fontWeight: '600' },
  driverGateHeader: { alignItems: 'center', backgroundColor: brandRed, padding: 24 },
  driverHeader: { padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  driverHeaderTitle: { color: '#171B25', fontWeight: '600', fontSize: 20, marginTop: 2 },
  driverHeaderMeta: { color: '#717680', fontWeight: '600', marginTop: 2 },
  driverStatsRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  driverStatCard: { flex: 1, borderRadius: 18, backgroundColor: '#fff', padding: 14, borderWidth: 1, borderColor: '#edf0f2' },
  driverStatValue: { color: '#171B25', fontSize: 20, fontWeight: '600' },
  driverStatLabel: { marginTop: 4, color: '#717680', fontSize: 12, fontWeight: '600', textTransform: 'uppercase' },
  driverOrderCard: { backgroundColor: '#fff', borderRadius: 20, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#edf0f2', gap: 10 },
  driverCommission: { color: brandRed, fontWeight: '600' },
  driverItemsBox: { gap: 8, borderRadius: 16, backgroundColor: '#F8F9FB', padding: 10 },
  driverItemRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  driverItemImage: { width: 34, height: 34, borderRadius: 10 },
  driverItemName: { flex: 1, color: '#171B25', fontSize: 12, fontWeight: '600' },
  driverActionRow: { gap: 8 },
  driverHint: { color: '#717680', fontSize: 12, fontWeight: '600' },
  driverProfileRow: { flexDirection: 'row', gap: 16, alignItems: 'center', flex: 1 },
  driverAvatarCard: { width: 96, minHeight: 96, borderRadius: 24, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', padding: 10, shadowColor: '#1b2431', shadowOpacity: 0.05, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 4 },
  driverAvatar: { width: 72, height: 72, borderRadius: 18, backgroundColor: '#f1f5f8' },
  uploadPhotoButton: { marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: '#fde2e4', backgroundColor: '#fff8f8' },
  uploadPhotoText: { color: brandRed, fontWeight: '600', fontSize: 12 },
  driverHeaderDetails: { flex: 1, justifyContent: 'center' },
  driverBadge: { marginTop: 8, color: '#171B25', fontWeight: '600', fontSize: 13 },
  driverBadgeMeta: { marginTop: 2, color: '#717680', fontSize: 12, fontWeight: '700' },
  driverProfileHeader: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: 14, borderBottomWidth: 1, borderColor: '#edf0f2' },
  driverProfileAvatarWrapper: { width: 88, height: 88, borderRadius: 26, backgroundColor: '#F8F9FB', alignItems: 'center', justifyContent: 'center' },
  driverAvatarLarge: { width: 76, height: 76, borderRadius: 22, backgroundColor: '#eef3f4' },
  driverProfileHeaderText: { flex: 1 },
  driverProfileTitle: { fontSize: 20, fontWeight: '600', color: '#171B25' },
  driverProfileSubtitle: { marginTop: 4, color: '#717680', fontWeight: '700' },
  driverProfileStatsRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  driverProfileStatCard: { flex: 1, borderRadius: 18, backgroundColor: '#F8F9FB', padding: 14, alignItems: 'center' },
  driverProfileStatValue: { color: '#171B25', fontSize: 16, fontWeight: '600' },
  driverProfileStatLabel: { marginTop: 6, color: '#717680', fontSize: 11, fontWeight: '600', textTransform: 'uppercase' },
  driverProfileDetailsRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  driverProfileDetailItem: { flex: 1, borderRadius: 18, backgroundColor: '#fff', borderWidth: 1, borderColor: '#edf0f2', padding: 14 },
  driverBottomNav: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#e6eaee', paddingVertical: 10, paddingBottom: Platform.OS === 'ios' ? 28 : 10, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: -3 }, elevation: 12 },
  driverBottomNavButton: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },
  driverBottomNavButtonActive: { backgroundColor: '#fff4f5' },
  driverBottomNavText: { marginTop: 2, fontSize: 11, color: '#5f6770', fontWeight: '600' },
  driverBottomNavTextActive: { color: brandRed },
  driverHomeGrid: { flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 14 },
  driverMetricCard: { flex: 1, borderRadius: 18, backgroundColor: '#fff', borderWidth: 1, borderColor: '#edf0f2', padding: 16 },
  driverMetricValue: { color: '#171B25', fontSize: 24, fontWeight: '600' },
  driverMetricLabel: { marginTop: 8, color: '#717680', fontSize: 12, fontWeight: '600', textTransform: 'uppercase' },
  walletCard: { borderRadius: 20, backgroundColor: '#fff', borderWidth: 1, borderColor: '#edf0f2', padding: 18, marginBottom: 12 },
  walletLabel: { color: '#717680', fontWeight: '600', fontSize: 12, textTransform: 'uppercase' },
  walletBalance: { marginTop: 8, color: '#171B25', fontSize: 28, fontWeight: '600' },
  walletText: { marginTop: 8, color: '#717680', fontSize: 13, lineHeight: 18, fontWeight: '700' },
  driverProfileCard: { borderRadius: 20, backgroundColor: '#fff', borderWidth: 1, borderColor: '#edf0f2', padding: 18, gap: 10 },
  driverProfileLabel: { color: '#717680', fontWeight: '600', fontSize: 12, textTransform: 'uppercase' },
  driverProfileValue: { color: '#171B25', fontWeight: '600', fontSize: 15 },
  driverMoreItems: { color: '#717680', fontSize: 12, fontWeight: '600', marginTop: 6 },
  orderDetailModal: { width: '100%', maxWidth: 520, backgroundColor: '#fff', borderRadius: 28, padding: 18, maxHeight: '90%' },
  modalHeader: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mapPreview: { width: '100%', height: 160, borderRadius: 18, marginTop: 8, backgroundColor: '#f0f4f7' },
  detailAddButton: { flex: 1 },
  disabled: { opacity: 0.55 },
  header: { padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  brandSymbol: { width: 88, height: 40, resizeMode: 'contain', marginBottom:0, },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  logo: { width: 42, height: 42, borderRadius: 12 },
  categoryIcon: { width: 25, height: 25,},
  brand: { color: brandRed, fontWeight: '600', fontSize: 18 },
  location: { color: '#171B25', fontWeight: '600', maxWidth: 170, marginTop:0, },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerIconButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  profileButton: { width: 42, height: 42, borderRadius: 21, overflow: 'hidden', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  profileButtonImage: { width: '100%', height: '100%' },
  cartButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  cartBadge: { position: 'absolute', top: -4, right: -2, backgroundColor: brandRed, color: '#fff', borderRadius: 9, overflow: 'hidden', minWidth: 18, textAlign: 'center', fontSize: 12, fontWeight: '600' },
  filterPanel: {
  marginHorizontal: 16,
  marginTop: 10,
  marginBottom: 8,
  padding: 16,
  backgroundColor: '#fff',
  borderWidth: 1,
  borderColor: '#E5E7EB',
  borderRadius: 12,
  gap: 20,
},

filterSection: {
  gap: 8,
},

filterSectionTitle: {
  fontSize: 15,
  fontWeight: '600',
  color: '#171B25',
},

filterHint: {
  fontSize: 12,
  color: tokens.colors.muted,
},

filterCategoryList: {
  flexDirection: 'row',
  flexWrap: 'wrap',
  gap: 8,
},

filterPriceRow: {
  flexDirection: 'row',
  gap: 12,
},

filterPriceField: {
  flex: 1,
  gap: 6,
},

filterPriceInput: {
  height: 44,
  borderWidth: 1,
  borderColor: '#E5E7EB',
  borderRadius: 10,
  paddingHorizontal: 12,
  color: '#171B25',
  backgroundColor: '#fff',
},

filterActions: {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
},

filterClearButton: {
  paddingVertical: 12,
  paddingHorizontal: 8,
},

filterClearText: {
  color: brandRed,
  fontSize: 14,
  fontWeight: '600',
},

appliedFilterRow: {
  marginHorizontal: 16,
  marginTop: 8,
  marginBottom: 4,
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
},
  searchBox: { marginHorizontal: 16, height: 48, borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, backgroundColor: '#fff', paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center' },
  searchInput: { flex: 1, fontWeight: '600', color: '#171B25' },
  content: { flex: 1 },
  contentBody: { padding: 16, paddingBottom: 100 },
  pageTitle: { fontSize: 24, fontWeight: '600', color: '#171B25', marginBottom: 14 },
  promotionHeroBlock: { marginBottom: 8 },
  promotionHeroRail: { gap: 8 },
  promotionHeroCard: { minHeight: 160, borderRadius: 14, backgroundColor: '#fff4d7', borderWidth: 1, borderColor: '#E5E7EB', overflow: 'hidden', flexDirection: 'row' },
  promotionHeroText: { flex: 1, paddingVertical: 8, paddingLeft: 10, paddingRight: 8, justifyContent: 'center' },
  promotionHeroTitle: { color: '#171B25', fontSize: 20, lineHeight: 28, fontWeight: '600' },
  promotionHeroCopy: { marginTop: 8, color: '#717680', fontSize: 14, lineHeight: 21, fontWeight: '700' },
  promotionHeroCta: { marginTop: 6, alignSelf: 'flex-start', height: 24, borderRadius: 12, backgroundColor: tokens.colors.primaryDark, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', gap: 3 },
  promotionHeroCtaText: { color: '#fff', fontSize: 11, fontWeight: '600' },
  promotionHeroMedia: { width: 100, backgroundColor: '#ffe6a3', alignItems: 'center', justifyContent: 'center' },
  promotionHeroImage: { width: '100%', height: '100%' },
  promotionHeroDots: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  promotionHeroDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#d8dee2' },
  promotionHeroDotActive: { width: 16, backgroundColor: brandRed },
  promotionHeroStatus: { position: 'absolute', right: 2, bottom: -1, color: brandRed, fontSize: 8, fontWeight: '600', textTransform: 'uppercase' },
  categoryQuickAccess: { marginBottom: 10, gap: 6 },
  categoryGridTop: { flexDirection: 'row', gap: 8 },
  categoryGridBottom: { flexDirection: 'row', gap: 7 },
  categoryTileLarge: { flex: 1, height: 76, borderRadius: 10, backgroundColor: '#eef3f4', padding: 8, justifyContent: 'space-between', overflow: 'visible' },
  categoryTileSmall: { flex: 1, minWidth: 0, height: 58, borderRadius: 8, backgroundColor: '#eef3f4', paddingVertical: 5, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'space-between', overflow: 'visible' },
  categoryTileActive: { borderWidth: 2, borderColor: '#2fbf71', backgroundColor: '#f2fbf5' },
  categoryTileText: { alignSelf: 'flex-start', color: '#333b45', fontSize: 12, fontWeight: '600' },
  categoryTileTextActive: { color: '#0f7f45', fontWeight: '600' },
  categoryBadge: { position: 'absolute', top: -12, alignSelf: 'center', zIndex: 2, borderRadius: 12, backgroundColor: '#23b35d', color: '#fff', paddingHorizontal: 10, paddingVertical: 3, fontSize: 12, fontWeight: '600', overflow: 'hidden' },
  sectionBlock: { marginTop: 6, marginBottom: 16 },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sectionCount: { color: '#717680', fontSize: 12, fontWeight: '600', textTransform: 'uppercase' },
  featuredMealRail: { gap: 8, paddingRight: 10 },
  featuredMealCard: { width: 118, borderRadius: 14, backgroundColor: '#fff', overflow: 'hidden', borderWidth: 1, borderColor: '#E5E7EB' },
  featuredMealImage: { width: '100%', height: 84 },
  featuredMealBody: { padding: 8, gap: 3 },
  categorySection: { marginTop: 18 },
  categoryTitle: { color: '#171B25', fontSize: 19, fontWeight: '600' },
  feedBadge: { alignSelf: 'flex-start', backgroundColor: '#fff0db', color: '#804000', borderRadius: 8, padding: 4, fontSize: 10, fontWeight: '700', marginBottom: 6 },
  feedOrder: { backgroundColor: brandRed, borderRadius: 10, padding: 8, minHeight: 44, marginTop: 8, alignItems: 'center', justifyContent: 'center' },
  feedOrderText: { color: '#fff', fontWeight: '700' },
  mealGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  mealCard: { width: '48%', borderRadius: 16, backgroundColor: '#fff', overflow: 'hidden', borderWidth: 1, borderColor: '#E5E7EB' },
  mealImage: { width: '100%', aspectRatio: 4 / 3 },
  shareButton: { position: 'absolute', top: 8, left: 8, width: 44, height: 44, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  favoriteButton: { position: 'absolute', top: 8, right: 8, width: 34, height: 34, borderRadius: 17, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  mealBody: { padding: 12 },
  mealName: { minHeight: 44, fontSize: 15, lineHeight: 22, color: '#171B25', fontWeight: '600' },
  mealMeta: { marginTop: 4, color: '#737373', fontSize: 12, fontWeight: '600' },
  mealFooter: { marginTop: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mealPrice: { color: brandRed, fontWeight: '600' },
  addCircle: { width: 34, height: 34, borderRadius: 17, backgroundColor: brandRed, alignItems: 'center', justifyContent: 'center' },
  emptyText: { width: '100%', textAlign: 'center', color: '#737373', fontWeight: '600', padding: 28 },
  loadingMoreBox: { paddingVertical: 18, alignItems: 'center', gap: 8 },
  loadingMoreText: { color: '#717680', fontSize: 12, fontWeight: '600' },
  detailScreen: { flex: 1, backgroundColor: '#fff' },
  detailContent: { paddingBottom: 120 },
  detailImage: { width: '100%', height: 300 },
  detailIcon: { position: 'absolute', top: 18, right: 18, width: 42, height: 42, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  detailShare: { left: 18, right: 'auto' },
  detailFavorite: { left: 70, right: 'auto' },
  detailBody: { padding: 22 },
  detailTitle: { fontSize: 24, fontWeight: '600', color: '#171B25' },
  detailPrice: { marginTop: 8, fontSize: 18, color: brandRed, fontWeight: '600' },
  detailCopy: { marginTop: 14, color: '#717680', lineHeight: 22, fontWeight: '600' },
  restaurantInfoCard: { marginTop: 14, borderRadius: 18, borderWidth: 1, borderColor: '#edf0f2', backgroundColor: '#fff', padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  serviceAvailabilityBanner: { marginHorizontal: 16, marginTop: 12, marginBottom: 8, borderRadius: 14, borderWidth: 1, padding: 12 },
  serviceUnavailable: { backgroundColor: '#fff7e6', borderColor: '#f1dda5' },
  serviceAvailabilityText: { color: '#51420d', fontSize: 12, fontWeight: '700', lineHeight: 18 },
  serviceToastHost: { position: 'absolute', top: 10, left: 12, right: 12, zIndex: 1000, elevation: 1000 },
  serviceToast: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, borderWidth: 1, borderColor: '#b7e5c7', backgroundColor: '#eaf8f0', paddingLeft: 14, paddingRight: 8, paddingVertical: 10, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 8 },
  serviceToastCopy: { flex: 1, gap: 2 },
  serviceToastTitle: { color: '#11633B', fontSize: 14, fontWeight: '800' },
  serviceToastText: { color: '#285941', fontSize: 12, lineHeight: 17, fontWeight: '600' },
  serviceToastClose: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  restaurantProfileCard: { marginTop: 18 },
  restaurantLogo: { width: 44, height: 44, borderRadius: 22 },
  restaurantInfoText: { flex: 1 },
  restaurantName: { color: '#171B25', fontWeight: '600' },
  restaurantMeta: { marginTop: 2, color: '#717680', fontSize: 12, fontWeight: '700' },
  openBadge: { borderRadius: 14, backgroundColor: '#e7f8ef', paddingHorizontal: 10, paddingVertical: 6 },
  openBadgeText: { color: '#0b8f4f', fontSize: 12, fontWeight: '600' },
  section: { marginTop: 22 },
  sectionTitle: { fontWeight: '600', marginBottom: 10, color: '#171B25' },
  optionHelp: { marginTop: -4, marginBottom: 10, color: '#717680', fontSize: 13, fontWeight: '700' },
  variationCard: { marginTop: 8, borderRadius: 16, borderWidth: 1, borderColor: '#E5E7EB', backgroundColor: '#fff', padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  variationCardActive: { borderColor: brandRed, backgroundColor: '#fff4d7' },
  variationTextBox: { flex: 1 },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  optionText: { fontWeight: '700', color: '#717680' },
  detailFooter: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#edf0f2', flexDirection: 'row', gap: 8 },
  qtyControl: { width: 26, height: 32, alignItems: 'center', justifyContent: 'center'},
  qtyText: { minWidth: 18, textAlign: 'center', fontWeight: '600', color: '#171B25'},
  qtyBox: { width: 76, height: 46, borderWidth: 1, borderColor: brandRed, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 6 },
  qtyText: { fontWeight: '600', color: '#171B25' },
  orderCard: { backgroundColor: '#fff', borderRadius: 18, padding: 16, marginBottom: 12 },
  orderCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  orderNo: { fontWeight: '600', color: '#171B25' },
  orderMeta: { marginTop: 5, color: '#737373', fontWeight: '700' },
  seeReviewsButton: {  minHeight: 44,  borderWidth: 1,  borderColor: '#E5E7EB',  borderRadius: 12,  paddingHorizontal: 14,  flexDirection: 'row',  alignItems: 'center',  justifyContent: 'space-between',},
  seeReviewsButtonText: {  color: brandRed,  fontWeight: '600',  fontSize: 14,},
  status: { marginTop: 8, color: '#0b8f4f', fontWeight: '600' },
  supportCard: { backgroundColor: '#fff', borderRadius: 24, padding: 22, alignItems: 'center', gap: 10 },
  supportTitle: { fontSize: 18, fontWeight: '600', color: '#171B25' },
  supportText: { color: '#737373', fontWeight: '600' },
  profileHeader: { backgroundColor: tokens.colors.primaryDark, borderRadius: 24, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 76, height: 76, borderRadius: 22 },
  avatarFallback: { width: 76, height: 76, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  avatarEditBadge: { position: 'absolute', right: -5, bottom: -5, width: 28, height: 28, borderRadius: 14, backgroundColor: brandRed, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#171B25' },
  avatarUploadButton: { alignSelf: 'flex-start', marginTop: 8, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)', paddingHorizontal: 10, paddingVertical: 7 },
  avatarUploadText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  profileNameBox: { flex: 1,},
  profileName: { color: '#fff', fontWeight: '600', fontSize: 22 },
  profilePhone: { color: 'rgba(255,255,255,0.7)', fontWeight: '600', marginTop: 4 },
  statsRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  statPill: { flex: 1, alignItems: 'center', backgroundColor: '#fff', borderRadius: 18, padding: 12 },
  statValue: { marginTop: 5, fontSize: 22, fontWeight: '600', color: '#171B25' },
  statLabel: { fontSize: 12, color: '#737373', fontWeight: '600', textTransform: 'uppercase' },
  rankCard: { marginTop: 12, backgroundColor: tokens.colors.primaryDark, borderRadius: 18, padding: 14 , marginBottom:12},
  rankLabel: { color: '#fff', fontWeight: '600' },
  rankCopy: { color: 'rgba(255,255,255,0.68)', marginTop: 4, fontWeight: '700' },
  segment: { flexDirection: 'row', backgroundColor: '#edf0f2', borderRadius: 18, padding: 4, marginTop: 14, gap: 4 },
  segmentButton: { flex: 1, minHeight: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  segmentActive: { backgroundColor: '#fff' },
  segmentText: { color: '#737373', fontWeight: '600', textAlign: 'center' },
  segmentTextActive: { color: brandRed },
  card: { backgroundColor: '#fff', borderRadius: 22, padding: 16, marginTop: 12, gap: 12 },
  cardTitle: { fontWeight: '600', color: '#171B25' },
  cardCopy: { fontSize: 14, lineHeight: 21, color: '#737373', fontWeight: '700', lineHeight: 20 },
  linkText: { backgroundColor: '#F8F9FB', borderRadius: 14, padding: 12, color: '#171B25', fontWeight: '600' },
  languageSwitch: { borderTopWidth: 1, borderTopColor: '#edf0f2', paddingTop: 12 },
  languageButtons: { flexDirection: 'row', gap: 8, marginTop: 8 },
  smallLang: { flex: 1, height: 40, borderRadius: 12, backgroundColor: '#F8F9FB', alignItems: 'center', justifyContent: 'center' },
  smallLangActive: { backgroundColor: brandRed },
  smallLangText: { color: '#737373', fontWeight: '600' },
  smallLangTextActive: { color: '#fff', fontWeight: '600' },
  checkoutHeader: { minHeight: 92, paddingHorizontal: 18, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#F8F9FB' },
  checkoutTitle: { flex: 1, textAlign: 'center', fontSize: 20, color: '#07142a', fontWeight: '500' },
  headerSpacer: { width: 26 },
  checkoutBody: { padding: 16, paddingBottom: 34, gap: 12 },
  checkoutBodyFlush: { paddingBottom: 34 },
  checkoutList: { backgroundColor: '#fff' },
  checkoutItem: { minHeight: 102, borderBottomWidth: 1, borderBottomColor: '#E5E7EB', backgroundColor: '#fff', paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  checkoutItemImage: { width: 74, height: 74, borderRadius: 37 },
  checkoutItemInfo: { flex: 1, paddingRight: 28 },
  checkoutItemName: { color: '#111827', fontSize: 15, fontWeight: '600' },
  checkoutItemVariation: { marginTop: 2, color: brandRed, fontSize: 12, fontWeight: '600' },
  checkoutItemMeta: { marginTop: 3, color: '#717680', fontSize: 13, fontWeight: '600' },
  checkoutRemove: { position: 'absolute', right: 14, top: 12 },
  checkoutQty: { position: 'absolute', right: 12, bottom: 8, width: 84, height: 28, borderRadius: 6, borderWidth: 1, borderColor: '#818892', backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  cartTotals: { marginTop: 20, borderTopWidth: 1, borderTopColor: '#E5E7EB', paddingHorizontal: 24, paddingTop: 14, gap: 14 },
  cartGrandTotal: { marginTop: 22, borderTopWidth: 1, borderTopColor: '#E5E7EB', paddingTop: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  checkoutCtaBox: { paddingHorizontal: 24, paddingTop: 36, paddingBottom: 10 },
  checkoutButton: { minHeight: 48, borderRadius: 6, backgroundColor: brandRed, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  emptyCartScreen: { flex: 1, minHeight: 620, alignItems: 'center', justifyContent: 'center', padding: 28, backgroundColor: '#F8F9FB' },
  emptyCartTitle: { marginTop: 18, color: '#07142a', fontSize: 20, fontWeight: '500', textAlign: 'center' },
  emptyCartCopy: { marginTop: 12, color: '#717680', fontSize: 16, lineHeight: 24, textAlign: 'center' },
  segmentPill: { marginHorizontal: 20, height: 52, borderRadius: 26, backgroundColor: '#e9e9e9', padding: 4, flexDirection: 'row', gap: 4 },
  segmentPillButton: { flex: 1, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  segmentPillActive: { backgroundColor: '#fff' },
  segmentPillText: { color: '#000', fontSize: 14, fontWeight: '600', textTransform: 'capitalize' },
  detailRows: { marginTop: 16, backgroundColor: '#fff' },
  fieldRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingHorizontal: 22, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: '#edf0f2', backgroundColor: '#fff' },
  fieldRowBody: { flex: 1 },
  rowInput: { minHeight: 28, color: '#07142a', fontSize: 16, fontWeight: '600' },
  rowStatic: { minHeight: 28, color: '#07142a', fontSize: 16, fontWeight: '600' },
  fieldHint: { marginTop: 4, color: '#717680', fontSize: 13, lineHeight: 18, fontWeight: '600' },
  giftPanel: { marginTop: 16, padding: 18, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  giftText: { flex: 1 },
  giftFields: { padding: 16, gap: 12, backgroundColor: '#fff' },
  deliveryTimeRow: { paddingHorizontal: 16, paddingVertical: 16, flexDirection: 'row', justifyContent: 'space-between' },
  noteBox: { paddingHorizontal: 22, paddingVertical: 12 },
  noteLabel: { color: '#07142a', fontSize: 16, lineHeight: 22 },
  noteInput: { marginTop: 8, minHeight: 112, borderWidth: 1, borderColor: '#aeb6bd', borderRadius: 6, paddingHorizontal: 12, paddingVertical: 8, textAlignVertical: 'top', color: '#07142a', fontSize: 14 },
  checkoutSectionHeader: { paddingHorizontal: 16, paddingVertical: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  seeMenu: { color: '#00a35b', fontSize: 14, fontWeight: '700' },
  addMoreButton: { alignSelf: 'flex-start', margin: 16, height: 38, borderRadius: 19, backgroundColor: '#e9e9e9', paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  addMoreText: { color: '#07142a', fontSize: 14, fontWeight: '600' },
  priceRows: { paddingHorizontal: 24, gap: 13 },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  priceLabel: { color: '#717680', fontSize: 16 },
  priceValue: { color: '#07142a', fontSize: 16, fontWeight: '600' },
  discountValue: { color: '#00a35b', fontSize: 16, fontWeight: '600' },
  priceTotalLabel: { color: '#07142a', fontSize: 16, fontWeight: '500' },
  priceTotal: { color: '#07142a', fontSize: 16, fontWeight: '700' },
  giftRow: { backgroundColor: '#fff', borderRadius: 18, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cartRow: { backgroundColor: '#fff', borderRadius: 18, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  cartImage: { width: 56, height: 56, borderRadius: 14 },
  cartInfo: { flex: 1 },
  cartName: { fontWeight: '600', color: '#171B25' },
  totalBox: { backgroundColor: tokens.colors.primaryDark, borderRadius: 18, padding: 16, gap: 8 },
  totalLine: { color: 'rgba(255,255,255,0.72)', fontWeight: '700' },
  totalValue: { color: '#fff', fontWeight: '600', fontSize: 18 },
  flashBanner: { marginBottom: 12, borderRadius: 20, backgroundColor: '#fff4d7', borderWidth: 1, borderColor: '#ffd08a', padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  flashIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: brandRed, alignItems: 'center', justifyContent: 'center' },
  flashCopy: { flex: 1 },
  flashTitle: { color: '#171B25', fontWeight: '600' },
  flashText: { marginTop: 3, color: '#717680', fontWeight: '700', lineHeight: 18 },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 12, marginBottom: 12 },
  actionButton: { flex: 1, minHeight: 48, borderRadius: 16, backgroundColor: '#fff', borderWidth: 1, borderColor: '#ffd5d7', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 10 },
  actionText: { color: '#171B25', fontWeight: '600' },
  promoCard: { backgroundColor: '#fff', borderRadius: 22, overflow: 'hidden', marginBottom: 14, borderWidth: 1, borderColor: '#edf0f2' },
  promoImage: { width: '100%', height: 132 },
  promoImageFallback: { height: 116, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff1ca' },
  promoBody: { padding: 16, gap: 8 },
  promoEyebrow: { color: brandRed, textTransform: 'uppercase', fontSize: 12, fontWeight: '600' },
  promoTitle: { color: '#171B25', fontSize: 18, fontWeight: '600' },
  promotionStrip: { marginTop: 22, marginBottom: 6 },
  marketingHeroRail: { gap: 12, paddingRight: 12, paddingVertical: 4 },
  marketingHero: { width: 286, marginTop: 14, borderRadius: 20, backgroundColor: '#fff4d7', overflow: 'hidden', borderWidth: 1, borderColor: '#ffd08a' },
  marketingHeroImage: { width: '100%', height: 112 },
  marketingHeroCopy: { padding: 14, gap: 4 },
  promotionRail: { gap: 12, paddingRight: 10 },
  promotionTile: { width: 230, borderRadius: 18, backgroundColor: '#fff', borderWidth: 1, borderColor: '#edf0f2', overflow: 'hidden', paddingBottom: 12 },
  promotionTileImage: { width: '100%', height: 106 },
  promotionTileFallback: { height: 106, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff1ca' },
  orderDetailSummary: { backgroundColor: tokens.colors.primaryDark, borderRadius: 22, padding: 18, gap: 6 },
  orderDetailNo: { color: '#fff', fontSize: 22, fontWeight: '600' },
  trackingCard: { borderRadius: 22, backgroundColor: '#fff', padding: 14, gap: 12, borderWidth: 1, borderColor: '#e2edf0' },
  trackingHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  trackingEyebrow: { color: brandRed, fontSize: 11, fontWeight: '600', textTransform: 'uppercase' },
  trackingTitle: { color: '#171B25', fontSize: 18, fontWeight: '600', marginTop: 2 },
  etaPill: { height: 30, borderRadius: 15, backgroundColor: '#fff4f4', paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 5 },
  etaText: { color: brandRed, fontSize: 12, fontWeight: '600' },
  mapPreview: { height: 150, borderRadius: 18, backgroundColor: '#F8F9FB', overflow: 'hidden', justifyContent: 'center' },
  routeLine: { position: 'absolute', left: 44, right: 44, height: 4, borderRadius: 4, backgroundColor: '#2fbf71', transform: [{ rotate: '-14deg' }] },
  mapMarker: { position: 'absolute', width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#fff' },
  restaurantMarker: { left: 22, top: 82, backgroundColor: tokens.colors.primaryDark },
  driverMarker: { left: '48%', top: 58, backgroundColor: brandRed },
  customerMarker: { right: 24, top: 42, backgroundColor: '#2fbf71' },
  trackingStats: { flexDirection: 'row', gap: 8 },
  trackingStat: { flex: 1, borderRadius: 12, backgroundColor: '#F8F9FB', padding: 8, color: '#42495a', fontSize: 11, fontWeight: '600', textAlign: 'center' },
  driverBox: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, backgroundColor: '#fff8e8', padding: 10 },
  driverPhoto: { width: 38, height: 38, borderRadius: 19 },
  driverPhotoFallback: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  driverInfo: { flex: 1 },
  driverName: { color: '#171B25', fontSize: 13, fontWeight: '600' },
  driverMeta: { color: '#717680', fontSize: 11, fontWeight: '600', marginTop: 2 },
  progressTrack: { height: 8, borderRadius: 8, backgroundColor: '#edf0f2', overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 8, backgroundColor: brandRed },
  timelineList: { gap: 10 },
  timelineRow: { flexDirection: 'row', gap: 10 },
  timelineDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: brandRed, marginTop: 4 },
  timelineCopy: { flex: 1 },
  timelineTitle: { color: '#171B25', fontSize: 12, fontWeight: '600' },
  timelineTime: { color: '#717680', fontSize: 11, fontWeight: '600', marginTop: 1 },
  timelineMessage: { color: '#42495a', fontSize: 11, fontWeight: '700', marginTop: 2 },
  orderDetailItem: { minHeight: 76, backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 12, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  orderDetailImage: { width: 52, height: 52, borderRadius: 14, backgroundColor: '#fff' },
  secondaryButton: { minHeight: 42, borderRadius: 14, backgroundColor: '#fff1ca', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  secondaryButtonText: { color: brandRed, fontWeight: '600' },
  activeOrdersBox: { backgroundColor: '#fff', borderRadius: 20, padding: 14, marginBottom: 14, gap: 10 },
  activeOrderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: '#edf0f2', paddingTop: 10 },
  faqCard: { backgroundColor: '#fff', borderRadius: 18, padding: 16, marginTop: 12, gap: 6 },
  successScreen: { flex: 1, backgroundColor: '#F8F9FB', justifyContent: 'center', padding: 18 },
  successCard: { backgroundColor: '#fff', borderRadius: 24, padding: 24, alignItems: 'center', gap: 16 },
  successIcon: { width: 96, height: 96, borderRadius: 48, backgroundColor: '#33c85a', alignItems: 'center', justifyContent: 'center' },
  successTitle: { color: '#33c85a', fontSize: 20, fontWeight: '600' },
  ratingRow: { flexDirection: 'row', gap: 8 },
  ratingButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#fff1ca', alignItems: 'center', justifyContent: 'center' },
  reviewSection: { marginTop: 24, gap: 10 },
  reviewScore: { color: brandRed, fontSize: 13, fontWeight: '600' },
  reviewCard: { borderRadius: 16, backgroundColor: '#F8F9FB', borderWidth: 1, borderColor: '#edf0f2', padding: 12, gap: 6 },
  reviewStars: { color: '#f5a400', fontSize: 12, fontWeight: '600' },
  reviewForm: { marginTop: 6, borderRadius: 18, borderWidth: 1, borderColor: '#ffd5d7', backgroundColor: '#fff', padding: 14, gap: 10 },
  reviewInput: { minHeight: 76, borderRadius: 14, borderWidth: 1, borderColor: '#E5E7EB', backgroundColor: '#F8F9FB', padding: 12, color: '#171B25', textAlignVertical: 'top', fontWeight: '700' },
  orderReviewBox: { marginTop: 10, borderRadius: 16, borderWidth: 1, borderColor: '#ffd5d7', backgroundColor: '#fff', padding: 12, gap: 10 },
  orderDetailItemBlock: { borderRadius: 18, backgroundColor: '#fff4d7', padding: 12, gap: 8 },
  filterRail: { gap: 8, paddingBottom: 12 },
  filterChip: { borderRadius: 999, borderWidth: 1, borderColor: '#E5E7EB', backgroundColor: '#fff', paddingHorizontal: 14, paddingVertical: 8 },
  filterChipActive: { borderColor: brandRed, backgroundColor: '#fff4f4' },
  filterChipText: { color: '#717680', fontSize: 12, fontWeight: '600' },
  filterChipTextActive: { color: brandRed },
  switchAccountButton: { marginTop: 12, minHeight: 46, borderRadius: 16, borderWidth: 1, borderColor: '#ffd5d7', backgroundColor: '#fff8f8', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  switchAccountText: { color: brandRed, fontSize: 12, fontWeight: '600' },
  flashModal: { width: '100%', maxWidth: 380, borderRadius: 26, backgroundColor: '#fff', padding: 22, alignItems: 'center', gap: 12 },
  codeBox: { width: '100%', borderRadius: 18, backgroundColor: tokens.colors.primaryDark, color: '#fff', textAlign: 'center', padding: 16, fontSize: 24, fontWeight: '600', letterSpacing: 1 },
  linkButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  linkButtonText: { color: '#717680', fontWeight: '600' },
  uploadCard: { backgroundColor: '#fff', borderRadius: 18, padding: 14, alignItems: 'center', justifyContent: 'center', gap: 12, borderWidth: 1, borderColor: '#E5E7EB' },
  uploadPreview: { width: '100%', height: 150, borderRadius: 14 },
  bottomTabs: { position: 'absolute', left: 0, right: 0, bottom: 0, minHeight: 74, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#dde7ea', flexDirection: 'row', paddingHorizontal: 4, paddingBottom: 4 },
  tabButton: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  tabText: { fontSize: 12, color: '#42495a', fontWeight: '600' },
  tabTextActive: { color: brandRed },
  subscriptionTabIcon: { width: 21, height: 21 },
  activeOrderTabBadge: { position: 'absolute', top: -8, right: -10, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: brandRed, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' },
  activeOrderTabText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  rewardFab: { position: 'absolute', right: 18, bottom: 92, width: 56, height: 56, borderRadius: 28, backgroundColor: brandRed, alignItems: 'center', justifyContent: 'center', shadowColor: brandRed, shadowOpacity: 0.28, shadowRadius: 18, elevation: 8 },
  rewardOverlay: { flex: 1, backgroundColor: 'rgba(21,25,35,0.45)', justifyContent: 'flex-end' },
  rewardSheet: { maxHeight: '78%', borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: '#fff', overflow: 'hidden' },
  streakPanel: { marginHorizontal: 16, marginBottom: 4, borderRadius: 18, backgroundColor: tokens.colors.primaryDark, padding: 14, overflow: 'hidden' },
  streakLabel: { color: 'rgba(255,255,255,0.62)', fontSize: 12, fontWeight: '600', textTransform: 'uppercase' },
  streakValue: { marginTop: 2, color: '#fff', fontSize: 24, fontWeight: '600' },
  streakTrack: { marginTop: 12, height: 9, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.16)', overflow: 'hidden' },
  streakFill: { height: '100%', borderRadius: 8, backgroundColor: '#2fbf71' },
  streakHint: { marginTop: 7, color: 'rgba(255,255,255,0.72)', fontSize: 12, fontWeight: '600' },
  rewardBurst: { position: 'absolute', right: 14, top: 16, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 16, backgroundColor: brandRed, paddingHorizontal: 10, paddingVertical: 6 },
  rewardBurstText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  rewardCard: { borderRadius: 18, backgroundColor: '#fff8e8', padding: 14, gap: 12, marginBottom: 12, borderWidth: 1, borderColor: '#ffd08a' },
  rewardCardHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  rewardIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  rewardCardCopy: { flex: 1 },
  claimButton: { height: 42, borderRadius: 16, backgroundColor: brandRed, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  claimButtonText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  claimResult: { color: '#16894d', fontSize: 12, fontWeight: '600' }
});
