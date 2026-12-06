import { isCameroonPhone, PHONE_MESSAGE } from '../../../shared/phone.js';
import { cameroonLocations, cameroonRegions } from '../../../shared/cameroonLocations.js';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, Mail, MailOpen, Phone } from 'lucide-react';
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

export default function BuyerAuth({ form, saving, onChange, onSubmit, items = [] }) {
  const [screen, setScreen] = useState('welcome');
  const [query, setQuery] = useState('');
  const [termsReturn, setTermsReturn] = useState('welcome');
  const openTerms = () => { setTermsReturn(screen); setScreen('terms'); };
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); window.scrollTo(0, 0); }, [screen]);
  const valid = form.name.trim().length >= 2 && isCameroonPhone(form.phone) && Boolean(form.region && form.city) && (screen !== 'email' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((form.email || '').trim()));
  const field = (key, label, type = 'text', required = true, autoComplete) => <label className="buyer-field">{label}<input name={key} type={type} {...(key === 'phone' ? { pattern: '6[0-9]{8}', maxLength: 9, inputMode: 'numeric', title: PHONE_MESSAGE, placeholder: '671286999' } : {})} value={form[key] || ''} onChange={event => onChange(current => ({ ...current, [key]: event.target.value }))} required={required} autoComplete={autoComplete} minLength={key === 'name' ? 2 : undefined} disabled={saving} /></label>;
  return <main className="buyer-auth" style={authTheme}><div className="buyer-auth-panel">
    {screen === 'welcome' ? <>
      <AuthMealBackdrop items={items} />
      <div className="buyer-welcome-body">
        <h1 ref={heading} tabIndex={-1}>Sign up or log in<br />No password required</h1>
        <div className="buyer-actions">
          <button className="buyer-button primary" onClick={() => setScreen('email')}><Mail size={19} />Continue with email</button>
          <button className="buyer-button" onClick={() => setScreen('phone')}><Phone size={19} />Continue with number</button>
          <button className="buyer-button" disabled aria-describedby="google-unavailable"><MailOpen size={19} />Continue with Google</button>
        </div>
        <p id="google-unavailable" className="buyer-unavailable">Google sign-in coming soon</p>
        <button className="buyer-text-button" onClick={() => setScreen('nearby')}>Search Nearby</button>
        <p className="buyer-terms">By using ChopASAP, you agree to our <button onClick={openTerms}>terms and conditions</button>.</p>
      </div>
    </> : <div className="buyer-details">
      <button className="buyer-back" aria-label="Go back" disabled={saving} onClick={() => setScreen(screen === 'terms' ? termsReturn : 'welcome')}><ChevronLeft /></button>
      {['email', 'phone'].includes(screen) ? <AuthMealBackdrop items={items} compact /> : screen === 'nearby' ? <MealGreetingSlider /> : <img className="buyer-form-brand" src="/chopasap-logo.png" alt="Chop ASAP" />}
      <h1 ref={heading} tabIndex={-1}>{screen === 'nearby' ? 'Search Nearby' : screen === 'terms' ? 'Terms and conditions' : 'Sign up or log in'}</h1>
      {screen === 'nearby' ? <GuestMeals items={items} query={query} onQuery={setQuery} onLogin={() => setScreen('phone')} /> : screen === 'terms' ? <article className="buyer-terms-content">
        <p>Last updated: {terms.updated}</p><p>{terms.introduction}</p>
        {terms.sections.map(section => <section key={section.title}><h2>{section.title}</h2><p>{section.body}</p></section>)}
      </article> : <form onSubmit={event => { if (!valid || saving) { event.preventDefault(); return; } onSubmit(event); }}>
        <p>No password required. Enter your details to continue.</p>
        <p className="buyer-terms">By continuing, you agree to our <button type="button" onClick={openTerms}>terms and conditions</button>.</p>
        {screen === 'email' && field('email', 'Email', 'email', true, 'email')}
        {field('name', 'Name', 'text', true, 'name')}
        {field('phone', 'Phone number (+237)', 'tel', true, 'tel')}<p>{PHONE_MESSAGE}</p>
        {screen === 'email' && <p>Your phone number identifies your account and helps with delivery.</p>}
        {field('address', 'Address (optional)', 'text', false, 'street-address')}
        <label className="buyer-field">Region<select value={form.region || ''} onChange={event => onChange(current => ({ ...current, region: event.target.value, city: '' }))} required disabled={saving}>
          <option value="">Select your region</option>
          {cameroonRegions.map(region => <option key={region} value={region}>{region}</option>)}
        </select></label>
        <label className="buyer-field">City<select value={form.city || ''} onChange={event => onChange(current => ({ ...current, city: event.target.value }))} required disabled={saving || !form.region}>
          <option value="">Select your city</option>
          {(cameroonLocations[form.region] || []).map(city => <option key={city} value={city}>{city}</option>)}
        </select></label>
        <p>ChopASAP currently processes orders in Yaoundé only. Orders from other cities are not processed yet.</p>
        {form.referralCode && <p className="buyer-referral">Referral bonus active</p>}
        <button className="buyer-button primary" disabled={!valid || saving} type="submit">{saving ? 'Connecting…' : 'Continue'}</button>
      </form>}
    </div>}
  </div></main>;
}
