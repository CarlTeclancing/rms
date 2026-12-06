import { Text, TextInput } from './Typography';
import { useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';

import tokens from '../../shared/designTokens.json';
import AuthMealBackdrop from './AuthMealBackdrop';
import GuestMeals from './GuestMeals';
import terms from '../../shared/customerTerms.json';
import privacy from '../../shared/customerPrivacy.json';
import { cameroonLocations, cameroonRegions } from '../../shared/cameroonLocations';
import { isCameroonPhone, normalizeCameroonPhone, PHONE_MESSAGE } from '../../shared/phone';

const brandColor = tokens.colors.primary;

export function CameroonLocationPicker({ region, city, onChange, disabled = false }) {
  const [open, setOpen] = useState('');
  const options = open === 'region' ? cameroonRegions : cameroonLocations[region] || [];
  return <View style={s.locationPicker}>
    {['region', 'city'].map((key) => (
      <View key={key} style={s.field}>
        <Text style={s.label}>{key === 'region' ? 'Region' : 'City'}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Select ${key}`}
          style={s.locationSelect}
          disabled={disabled || (key === 'city' && !region)}
          onPress={() => setOpen(current => current === key ? '' : key)}
        >
          <Text style={s.locationSelectText}>{(key === 'region' ? region : city) || `Select your ${key}`}</Text>
          <Ionicons name="chevron-down" size={18} color={brandColor} />
        </Pressable>
        {open === key ? <ScrollView style={s.locationOptions} nestedScrollEnabled keyboardShouldPersistTaps="handled">
          {options.map((option) => (
            <Pressable
              key={option}
              style={s.locationOption}
              onPress={() => {
                onChange(key === 'region' ? { region: option, city: '' } : { region, city: option });
                setOpen('');
              }}
            >
              <Text style={s.locationOptionText}>{option}</Text>
            </Pressable>
          ))}
        </ScrollView> : null}
      </View>
    ))}
  </View>;
}

export function AuthSplash() {
  const [branded, setBranded] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setBranded(true), 450); return () => clearTimeout(timer); }, []);
  return <SafeAreaView style={s.splash}>
    <StatusBar style="dark" />
    <View style={s.splashArt}><Image source={require('../assets/chopasap-logo.png')} style={s.brand} resizeMode="contain" /></View>
    {branded && <View style={s.credit}><Text style={s.by}>BY</Text><Text style={s.creator}>CRESTLANCING</Text></View>}
  </SafeAreaView>;
}

export default function AuthScreens({ form, setForm, saving, onRegister, onLogin, onDriverMode, items = [] }) {
  const [screen, setScreen] = useState('welcome');
  const [registrationStep, setRegistrationStep] = useState(1);
  const [query, setQuery] = useState('');
  const [legalReturn, setLegalReturn] = useState('welcome');
  const [activeMealIndex, setActiveMealIndex] = useState(0);

  const carouselMeals = items.filter(item => item.imageUrl);
  useEffect(() => {
    if (carouselMeals.length < 2) return;
    const timer = setInterval(() => {
      setActiveMealIndex(current => (current + 1) % carouselMeals.length);
    }, 3000);
    return () => clearInterval(timer);
  }, [carouselMeals.length]);
  const activeMeal = carouselMeals[activeMealIndex % (carouselMeals.length || 1)];
  const mealCarousel = (
    <View style={s.carousel}>
      {activeMeal ? (
        <Image
          key={activeMeal.id}
          source={{ uri: activeMeal.imageUrl }}
          style={s.carouselImage}
          resizeMode="cover"
        />
      ) : (
        <Image
          source={require('../assets/chopasap-logo.png')}
          style={s.carouselImage}
          resizeMode="contain"
        />
      )}
      <View style={s.carouselOverlay} />
    </View>
  );
  const scrollRef = useRef(null);
  const scrollToTop = () => requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: 0, animated: false }));
  useEffect(() => { scrollToTop(); }, [screen, registrationStep]);
  const openLegal = legalScreen => { setLegalReturn(screen); setScreen(legalScreen); };
  const legalDocument = screen === 'terms' ? terms : privacy;
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((form.email || '').trim());
  const validLogin = form.name.trim().length >= 2 && Boolean(normalizeCameroonPhone(form.phone));
  const validBasics = form.name.trim().length >= 2 && emailValid && isCameroonPhone(form.phone);
  const validLocation = Boolean(form.region && form.city);
  const back = () => {
    if (['terms', 'privacy'].includes(screen)) return setScreen(legalReturn);
    if (screen === 'register' && registrationStep === 2) return setRegistrationStep(1);
    setScreen('welcome');
  };
  const field = (key, label, keyboardType = 'default', required = true, allowInternationalPhone = false) => <View style={s.field} key={key}>
    <Text style={s.label}>{label}</Text>
    <TextInput accessibilityLabel={label} style={s.input} value={form[key] || ''} onChangeText={value => setForm(current => ({ ...current, [key]: value }))} keyboardType={keyboardType} autoCapitalize={key === 'email' ? 'none' : 'words'} autoCorrect={key !== 'email'} maxLength={key === 'phone' ? (allowInternationalPhone ? 16 : 9) : undefined} placeholder={key === 'phone' ? (allowInternationalPhone ? '+237 671 286 999' : '671286999') : undefined} editable={!saving} />
    {key === 'phone' ? <Text style={s.fieldHint}>{PHONE_MESSAGE}</Text> : null}
  </View>;
  const button = (label, icon, action, primary = false, disabled = false) => <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={action} style={({ pressed }) => [s.button, primary && s.primary, pressed && { opacity: 0.75 }]}>
    <Ionicons name={icon} size={19} color={primary ? '#fff' : brandColor} style={s.buttonIcon} /><Text style={[s.buttonText, primary && { color: '#fff' }]}>{label}</Text>
  </Pressable>;
  return <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView ref={scrollRef} contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      {screen === 'welcome' ? <>
        <AuthMealBackdrop items={items} />
        <View style={s.body}>
          <Text style={s.title}>Welcome to ChopASAP</Text>
          <Text style={s.welcomeCopy}>Create an account to order, or log in to continue where you left off.</Text>
          <View style={s.actions}>
            {button('Create an account', 'person-add-outline', () => { setRegistrationStep(1); setScreen('register'); }, true)}
            {button('Log in', 'log-in-outline', () => setScreen('login'))}
          </View>
          <Pressable accessibilityRole="button" onPress={() => setScreen('nearby')} style={s.nearby}><Text style={s.link}>Search Nearby</Text></Pressable>
          <Text style={s.terms}>By using ChopASAP, you agree to our <Text accessibilityRole="link" style={s.termsLink} onPress={() => openLegal('terms')}>terms and conditions</Text>. Read our <Text accessibilityRole="link" style={s.termsLink} onPress={() => openLegal('privacy')}>privacy policy</Text>.</Text>
        </View>
      </> : <View style={s.form}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" disabled={saving} onPress={back} style={s.back}><Ionicons name="chevron-back" size={24} color={brandColor} /></Pressable>
{['register', 'login'].includes(screen) ? (
  mealCarousel
) : (
  <Image
    source={require('../assets/chopasap-logo.png')}
    style={s.formBrand}
    resizeMode="contain"
  />
)}        
      <Text style={s.formTitle}>{screen === 'nearby' ? 'Search Nearby' : screen === 'terms' ? 'Terms and conditions' : screen === 'privacy' ? 'Privacy policy' : screen === 'register' ? 'Create your account' : 'Log in'}</Text>
        {screen === 'nearby' ? <GuestMeals items={items} query={query} onQuery={setQuery} onLogin={() => setScreen('login')} onNavigate={scrollToTop} /> : ['terms', 'privacy'].includes(screen) ? <View style={{ gap: 20 }}>
          <Text style={s.copy}>Last updated: {legalDocument.updated}</Text><Text style={s.copy}>{legalDocument.introduction}</Text>
          {legalDocument.sections.map(section => <View key={section.title} style={{ gap: 8 }}><Text accessibilityRole="header" style={s.termsHeading}>{section.title}</Text><Text style={s.copy}>{section.body}</Text></View>)}
        </View> : screen === 'register' ? <>
          <View style={s.stepper}>
            <View style={s.stepperLabels}><Text style={[s.stepperLabel, registrationStep === 1 && s.stepperActive, registrationStep === 2 && s.stepperComplete]}>1. Basic information</Text><Text style={[s.stepperLabel, registrationStep === 2 && s.stepperActive]}>2. Location</Text></View>
            <View style={s.stepperTrack}><View style={[s.stepperProgress, { width: registrationStep === 1 ? '50%' : '100%' }]} /></View>
          </View>
          <Text style={s.copy}>{registrationStep === 1 ? 'Start with your contact details.' : 'Tell us where you are so we can check service availability.'}</Text>
          <Text style={s.terms}>By continuing, you agree to our <Text accessibilityRole="link" style={s.termsLink} onPress={() => openLegal('terms')}>terms and conditions</Text> and acknowledge our <Text accessibilityRole="link" style={s.termsLink} onPress={() => openLegal('privacy')}>privacy policy</Text>.</Text>
          {registrationStep === 1 ? <>
            {field('name', 'Full name')}
            {field('email', 'Email address', 'email-address')}
            <Text style={s.copy}>We’ll use this for important order updates.</Text>
            {field('phone', 'Phone number', 'phone-pad')}
            {button('Next: location', 'arrow-forward', () => { if (validBasics) setRegistrationStep(2); }, true, !validBasics || saving)}
          </> : <>
            <CameroonLocationPicker region={form.region} city={form.city} onChange={(location) => setForm(current => ({ ...current, ...location }))} disabled={saving} />
            {field('address', 'Street address (optional)', 'default', false)}
            <Text style={s.copy}>ChopASAP currently processes orders in Yaoundé only. Orders from other cities are not processed yet.</Text>
            {form.referralCode ? <Text style={s.copy}>Referral bonus active</Text> : null}
            {button(saving ? 'Creating account…' : 'Create account', 'checkmark', onRegister, true, !validLocation || saving)}
          </>}
          <Text style={s.switchText}>Already have an account? <Text accessibilityRole="link" style={s.switchLink} onPress={() => setScreen('login')}>Log in</Text></Text>
        </> : <>
          <Text style={s.copy}>Use the name and phone number on your account. No password required.</Text>
          {field('name', 'Full name')}
          {field('phone', 'Phone number', 'phone-pad', true, true)}
          {button(saving ? 'Logging in…' : 'Log in', 'log-in-outline', onLogin, true, !validLogin || saving)}
          <Text style={s.switchText}>New to ChopASAP? <Text accessibilityRole="link" style={s.switchLink} onPress={() => { setRegistrationStep(1); setScreen('register'); }}>Create an account</Text></Text>
        </>}
        {!['terms', 'privacy', 'nearby'].includes(screen) ? <Pressable accessibilityRole="button" onPress={onDriverMode} disabled={saving} style={s.nearby}><Text style={s.link}>Driver mode</Text></Pressable> : null}
      </View>}
    </ScrollView>
  </KeyboardAvoidingView>;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fff' }, scroll: { flexGrow: 1, width: '100%', maxWidth: 500, alignSelf: 'center', paddingBottom: 16 },
  hero: { width: 150, height: 150, alignSelf: 'center', marginTop: 32, marginBottom: 8 },
  body: { paddingHorizontal: 24 }, title: { color: '#050505', fontSize: 22, lineHeight: 32, fontWeight: '600', textAlign: 'center', marginTop: 16 }, welcomeCopy: { color: '#666', fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 8 },
  actions: { gap: 17, marginTop: 26 }, button: { minHeight: 45, borderRadius: 12, borderWidth: 1, borderColor: brandColor, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 42, paddingVertical: 12 }, primary: { backgroundColor: brandColor, minHeight: 48 },
  buttonIcon: { position: 'absolute', left: 15 }, buttonText: { color: brandColor, fontSize: 14, textAlign: 'center' }, unavailable: { fontSize: 11, color: '#777', textAlign: 'center', marginTop: 6 },
  nearby: { minHeight: 44, alignItems: 'center', justifyContent: 'center' }, link: { color: '#333', fontSize: 14, textDecorationLine: 'underline' },
  termsHeading: { fontSize: 17, fontWeight: '600', color: '#171B25' },
  carousel: {
  width: '100%',
  height: 200,
  borderRadius: 16,
  overflow: 'hidden',
  backgroundColor: '#F2F2F2',
  },
carouselImage: {
  width: '100%',
  height: '100%',
  opacity: 0.85,
},
carouselOverlay: {
  ...StyleSheet.absoluteFillObject,
  backgroundColor: 'rgba(0, 0, 0, 0.08)',
},
  terms: { fontSize: 12, lineHeight: 18, color: '#333', textAlign: 'center' }, termsLink: { color: tokens.colors.primaryDark, textDecorationLine: 'underline' },
  stepper: { gap: 9 }, stepperLabels: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 }, stepperLabel: { color: '#8a8a8a', fontSize: 12 }, stepperActive: { color: brandColor, fontWeight: '700' }, stepperComplete: { color: '#318365', fontWeight: '600' }, stepperTrack: { height: 5, borderRadius: 999, overflow: 'hidden', backgroundColor: '#ececec' }, stepperProgress: { height: '100%', borderRadius: 999, backgroundColor: brandColor },
  switchText: { color: '#555', textAlign: 'center', fontSize: 13 }, switchLink: { color: brandColor, fontWeight: '600', textDecorationLine: 'underline' },
  form: { padding: 24, gap: 16 }, back: { width: 44, height: 44, justifyContent: 'center' }, formBrand: { width: 130, height: 130, alignSelf: 'center' }, formTitle: { fontSize: 26, fontWeight: '600', textAlign: 'center', color: '#111' },
  copy: { fontSize: 14, lineHeight: 21, color: '#666' }, field: { gap: 8 }, label: { fontSize: 14, color: '#222', fontWeight: '500' }, input: { minHeight: 50, borderWidth: 1, borderColor: '#ddd', borderRadius: 12, paddingHorizontal: 14, color: '#111', fontSize: 16, backgroundColor: '#fff' }, fieldHint: { fontSize: 11, lineHeight: 16, color: '#777' }, meal: { gap: 8, paddingVertical: 16, borderBottomWidth: 1, borderColor: '#eee' },
  locationPicker: { gap: 14 }, locationSelect: { minHeight: 50, borderWidth: 1, borderColor: '#ddd', borderRadius: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fff' }, locationSelectText: { color: '#111', fontSize: 16 }, locationOptions: { maxHeight: 190, borderWidth: 1, borderColor: '#eee', borderRadius: 12, backgroundColor: '#fff' }, locationOption: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' }, locationOptionText: { color: '#171B25', fontSize: 14 },
  splash: { flex: 1, backgroundColor: '#fff' }, splashArt: { position: 'absolute', top: '24%', alignSelf: 'center', width: 185, height: 218, justifyContent: 'flex-end', alignItems: 'center' }, brand: { width: 185, height: 185 }, cart: { width: 150, height: 101, marginBottom: 32 }, credit: { position: 'absolute', bottom: '9%', alignSelf: 'center', alignItems: 'center', gap: 8 }, by: { fontSize: 10, color: '#111' }, creator: { color: '#0878ff', fontSize: 20, fontWeight: '800' }
});
