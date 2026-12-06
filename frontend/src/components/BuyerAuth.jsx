import { isCameroonPhone, normalizeCameroonPhone, PHONE_MESSAGE } from '../../../shared/phone.js';
import { cameroonLocations, cameroonRegions } from '../../../shared/cameroonLocations.js';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, LogIn, Search, UserPlus } from 'lucide-react';
import './BuyerAuth.css';
import tokens from '../../../shared/designTokens.json';
import AuthMealBackdrop from './AuthMealBackdrop.jsx';
import GuestMeals from './GuestMeals.jsx';
import MealGreetingSlider from './MealGreetingSlider.jsx';
import terms from '../../../shared/customerTerms.json';

const authTheme = { '--auth-brand': tokens.colors.primary, '--auth-purple': tokens.colors.primaryDark };

export function BuyerSplash() {
  const [branded, setBranded] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setBranded(true), 450); return () => clearTimeout(timer); }, []);
  return <main className="buyer-splash" style={authTheme} role="status" aria-label="Loading ChopASAP">
    <div className="buyer-splash-art"><img src="/chopasap-logo.png" className="brand" alt="Chop ASAP" /></div>
    {branded && <div className="buyer-credit"><span>BY</span><strong>CRESTLANCING</strong></div>}
  </main>;
}

export default function BuyerAuth({ form, saving, onChange, onRegister, onLogin, items = [] }) {
  const [screen, setScreen] = useState('welcome');
  const [registrationStep, setRegistrationStep] = useState(1);
  const [query, setQuery] = useState('');
  const [termsReturn, setTermsReturn] = useState('welcome');
  const openTerms = () => { setTermsReturn(screen); setScreen('terms'); };
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); window.scrollTo(0, 0); }, [screen, registrationStep]);
  const validLogin = form.name.trim().length >= 2 && Boolean(normalizeCameroonPhone(form.phone));
  const validBasics = form.name.trim().length >= 2
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((form.email || '').trim())
    && isCameroonPhone(form.phone);
  const validLocation = Boolean(form.region && form.city);
  const field = (key, label, type = 'text', required = true, autoComplete, allowInternationalPhone = false) => <label className="buyer-field">{label}<input name={key} type={type} {...(key === 'phone' ? { ...(allowInternationalPhone ? { maxLength: 16, placeholder: '+237 671 286 999' } : { pattern: '6[0-9]{8}', maxLength: 9, placeholder: '671286999' }), inputMode: 'tel', title: PHONE_MESSAGE } : {})} value={form[key] || ''} onChange={event => onChange(current => ({ ...current, [key]: event.target.value }))} required={required} autoComplete={autoComplete} minLength={key === 'name' ? 2 : undefined} disabled={saving} /></label>;
  const back = () => {
    if (screen === 'terms') return setScreen(termsReturn);
    if (screen === 'register' && registrationStep === 2) return setRegistrationStep(1);
    setScreen('welcome');
  };
  const submit = event => {
    event.preventDefault();
    if (saving) return;
    if (screen === 'register' && registrationStep === 1) {
      if (validBasics) setRegistrationStep(2);
      return;
    }
    if (screen === 'register') {
      if (validLocation) onRegister(event);
      return;
    }
    if (validLogin) onLogin(event);
  };
  return <main className="buyer-auth" style={authTheme}><div className="buyer-auth-panel">
    {screen === 'welcome' ? <>
      <AuthMealBackdrop items={items} />
      <div className="buyer-welcome-body">
        <h1 ref={heading} tabIndex={-1}>Welcome to ChopASAP</h1>
        <p className="buyer-auth-intro">Create an account to order, or log in to continue where you left off.</p>
        <div className="buyer-actions">
          <button className="buyer-button primary" onClick={() => { setRegistrationStep(1); setScreen('register'); }}><UserPlus size={19} />Create an account</button>
          <button className="buyer-button" onClick={() => setScreen('login')}><LogIn size={19} />Log in</button>
        </div>
        <button className="buyer-text-button" onClick={() => setScreen('nearby')}><Search size={16} /> Search Nearby</button>
        <p className="buyer-terms">By using ChopASAP, you agree to our <button onClick={openTerms}>terms and conditions</button>.</p>
      </div>
    </> : <div className="buyer-details">
      <button className="buyer-back" aria-label="Go back" disabled={saving} onClick={back}><ChevronLeft /></button>
      {['register', 'login'].includes(screen) ? <AuthMealBackdrop items={items} compact /> : screen === 'nearby' ? <MealGreetingSlider /> : <img className="buyer-form-brand" src="/chopasap-logo.png" alt="Chop ASAP" />}
      <h1 ref={heading} tabIndex={-1}>{screen === 'nearby' ? 'Search Nearby' : screen === 'terms' ? 'Terms and conditions' : screen === 'register' ? 'Create your account' : 'Log in'}</h1>
      {screen === 'nearby' ? <GuestMeals items={items} query={query} onQuery={setQuery} onLogin={() => setScreen('login')} /> : screen === 'terms' ? <article className="buyer-terms-content">
        <p>Last updated: {terms.updated}</p><p>{terms.introduction}</p>
        {terms.sections.map(section => <section key={section.title}><h2>{section.title}</h2><p>{section.body}</p></section>)}
      </article> : <form onSubmit={submit}>
        {screen === 'register' ? <>
          <div className="buyer-stepper" role="progressbar" aria-label="Account registration" aria-valuemin={1} aria-valuemax={2} aria-valuenow={registrationStep}>
            <div className="buyer-stepper-labels"><span className={registrationStep === 1 ? 'active' : 'complete'}>1. Basic information</span><span className={registrationStep === 2 ? 'active' : ''}>2. Location</span></div>
            <div className="buyer-stepper-track"><span style={{ width: registrationStep === 1 ? '50%' : '100%' }} /></div>
          </div>
          <p>{registrationStep === 1 ? 'Start with your contact details.' : 'Tell us where you are so we can check service availability.'}</p>
          <p className="buyer-terms">By continuing, you agree to our <button type="button" onClick={openTerms}>terms and conditions</button>.</p>
          {registrationStep === 1 ? <>
            {field('name', 'Full name', 'text', true, 'name')}
            {field('email', 'Email address', 'email', true, 'email')}
            <p>We’ll use this for important order updates.</p>
            {field('phone', 'Phone number', 'tel', true, 'tel')}
            <p>{PHONE_MESSAGE}</p>
            <button className="buyer-button primary" disabled={!validBasics || saving} type="submit">Next: location <span aria-hidden="true">→</span></button>
          </> : <>
            <label className="buyer-field">Region<select value={form.region || ''} onChange={event => onChange(current => ({ ...current, region: event.target.value, city: '' }))} required disabled={saving}>
              <option value="">Select your region</option>
              {cameroonRegions.map(region => <option key={region} value={region}>{region}</option>)}
            </select></label>
            <label className="buyer-field">City<select value={form.city || ''} onChange={event => onChange(current => ({ ...current, city: event.target.value }))} required disabled={saving || !form.region}>
              <option value="">Select your city</option>
              {(cameroonLocations[form.region] || []).map(city => <option key={city} value={city}>{city}</option>)}
            </select></label>
            {field('address', 'Street address (optional)', 'text', false, 'street-address')}
            <p>ChopASAP currently processes orders in Yaoundé only. Orders from other cities are not processed yet.</p>
            {form.referralCode && <p className="buyer-referral">Referral bonus active</p>}
            <button className="buyer-button primary" disabled={!validLocation || saving} type="submit">{saving ? 'Creating account…' : 'Create account'}</button>
          </>}
          <p className="buyer-auth-switch">Already have an account? <button type="button" onClick={() => setScreen('login')}>Log in</button></p>
        </> : <>
          <p>Use the name and phone number on your account. No password required.</p>
          {field('name', 'Full name', 'text', true, 'name')}
          {field('phone', 'Phone number', 'tel', true, 'tel', true)}
          <p>{PHONE_MESSAGE}</p>
          <button className="buyer-button primary" disabled={!validLogin || saving} type="submit">{saving ? 'Logging in…' : 'Log in'}</button>
          <p className="buyer-auth-switch">New to ChopASAP? <button type="button" onClick={() => { setRegistrationStep(1); setScreen('register'); }}>Create an account</button></p>
        </>}
      </form>}
    </div>}
  </div></main>;
}
