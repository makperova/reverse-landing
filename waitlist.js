const updateContactUrl = 'https://app.loops.so/api/v1/contacts/update';
const waitlistId = 'cmy1u8y5ucrp50kvcelpkhwpa';
// Update this version together with the waitlist checkbox text in public/index.html.
const consentVersion = '2026-12-28-read-only-beta-en';
const formSources = new Map([
  ['v4-hero', 'hero'],
  ['v4-closing', 'closing'],
]);
const attributionFields = {
  utm_source: 'utmSource',
  utm_medium: 'utmMedium',
  utm_campaign: 'utmCampaign',
};

function waitlistContact(body) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'invalid_email' };
  if (body.consent !== true) return { error: 'consent_required' };
  const form = formSources.get(body.source);
  if (!form) return { error: 'invalid_source' };

  const source = process.env.VERCEL_ENV === 'preview' ? 'landing:crypto-safe-preview@revrs.ai' : 'landing:main@revrs.ai';
  const contact = {
    email,
    source,
    userGroup: 'reverse-waitlist',
    mailingLists: { [waitlistId]: true },
    landingVersion: 'main',
    landingForm: form,
    waitlistConsent: true,
    waitlistConsentAt: new Date().toISOString(),
    waitlistConsentVersion: consentVersion,
  };
  for (const [parameter, property] of Object.entries(attributionFields)) {
    const value = body.utm?.[parameter];
    if (typeof value === 'string' && value.trim()) contact[property] = value.trim().slice(0, 150);
  }
  return { contact };
}

async function saveWaitlistContact(contact, apiKey) {
  let response;
  try {
    response = await fetch(updateContactUrl, {
      method: 'PUT',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      // Omitting `subscribed` preserves the contact's existing suppression status.
      body: JSON.stringify(contact),
    });
  } catch {
    throw new Error('request failed');
  }
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const result = await response.json().catch(() => null);
  if (result?.success !== true) throw new Error('contact was not accepted');
}

module.exports = { waitlistContact, saveWaitlistContact };
