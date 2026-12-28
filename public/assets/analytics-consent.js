(() => {
  const consent = window.CookieConsent;
  if (!consent) return;

  const pixelId = '2358199994938969';
  const consentStorage = 'reverse_read_only_consent_state';
  const trustedUtm = new Set([
    'meta', 'facebook', 'instagram', 'google', 'yandex', 'vk', 'telegram',
    'email', 'paid', 'cpc', 'social', 'organic', 'qa',
  ]);
  const analyticsUtmKeys = ['utm_source', 'utm_medium', 'utm_campaign'];
  let analyticsEnabled = false;
  let marketingEnabled = false;
  let pageViewCaptured = false;

  // The SDK can add URLs and campaign parameters outside our explicit event properties.
  function scrubUrls(properties) {
    for (const [key, value] of Object.entries(properties)) {
      if (/^\$?utm_/.test(key) && (!analyticsUtmKeys.includes(key) || (value !== 'other' && !trustedUtm.has(value)))) {
        delete properties[key];
      } else if (/^\$(?:initial_|session_entry_)/.test(key) &&
          !/^\$(?:initial_|session_entry_)(?:url|current_url|referrer|referring_domain|host|pathname)$/.test(key)) {
        delete properties[key];
      } else if (value && typeof value === 'object') {
        scrubUrls(value);
      } else if (typeof value === 'string' && /^https?:\/\//i.test(value)) {
        properties[key] = /referrer/i.test(key)
          ? value.replace(/^(https?:\/\/[^/?#]*).*$/is, '$1')
          : value.replace(/[?#].*$/s, '');
      }
    }
  }

  function preparePostHogEvent(event) {
    if (!analyticsEnabled || !event || !['$pageview', 'lead_saved'].includes(event.event)) return null;
    scrubUrls(event);
    return event;
  }

  function clearPostHogStorage() {
    for (const storageName of ['localStorage', 'sessionStorage']) {
      try {
        const storage = window[storageName];
        for (let i = storage.length - 1; i >= 0; i--) {
          const key = storage.key(i);
          if (/^(?:__)?ph_/.test(key || '')) storage.removeItem(key);
        }
      } catch {}
    }
  }

  function loadMetaPixel() {
    /* Meta Pixel base code */
    !function(f,b,e,v,n,t,s)
    {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
    n.callMethod.apply(n,arguments):n.queue.push(arguments)};
    if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
    n.queue=[];t=b.createElement(e);t.async=!0;
    t.src=v;s=b.getElementsByTagName(e)[0];
    s.parentNode.insertBefore(t,s)}(window, document,'script',
    'https://connect.facebook.net/en_US/fbevents.js');
    window.fbq('set', 'autoConfig', false, pixelId);
    window.fbq('init', pixelId);
    window.fbq('track', 'PageView');
  }

  function applyConsent(analytics, marketing) {
    if (analytics !== analyticsEnabled) {
      analyticsEnabled = analytics;
      if (analytics) {
        if (!window.posthog) window.initializePostHog(preparePostHogEvent);
        window.posthog.opt_in_capturing({ captureEventName: false });
        if (!pageViewCaptured) {
          window.posthog.capture('$pageview');
          pageViewCaptured = true;
        }
      } else {
        window.posthog?.opt_out_capturing({ clear_persistence: true });
        clearPostHogStorage();
      }
    }

    if (marketing !== marketingEnabled) {
      if (!marketing) window.fbq('consent', 'revoke');
      else if (window.fbq) window.fbq('consent', 'grant');
      else loadMetaPixel();
      marketingEnabled = marketing;
    }
  }

  function syncBanner() {
    const analytics = consent.acceptedCategory('analytics');
    const marketing = consent.acceptedCategory('marketing');
    try { localStorage.setItem(consentStorage, JSON.stringify({ analytics, marketing })); } catch {}
    applyConsent(analytics, marketing);
  }

  function honorWithdrawal() {
    try {
      const saved = JSON.parse(localStorage.getItem(consentStorage));
      applyConsent(analyticsEnabled && saved?.analytics === true, marketingEnabled && saved?.marketing === true);
    } catch {}
  }

  window.addEventListener('storage', (event) => {
    if (event.key === consentStorage || event.key === null) honorWithdrawal();
  });
  window.addEventListener('pageshow', honorWithdrawal);
  window.addEventListener('reverse:lead-saved', (event) => {
    if (!analyticsEnabled) return;
    const { source, utm } = event.detail;
    const safeUtm = {};
    for (const key of analyticsUtmKeys) {
      if (utm[key]) safeUtm[key] = trustedUtm.has(utm[key]) ? utm[key] : 'other';
    }
    window.posthog.capture('lead_saved', { source, landing_version: 'main', ...safeUtm });
  });

  // Bar and preferences from GxG Landings Engine's ReVerse profile.
  consent.run({
    cookie: { name: 'reverse_read_only_consent', domain: '' },
    guiOptions: {
      consentModal: { layout: 'bar inline', position: 'bottom', equalWeightButtons: true, flipButtons: false },
      preferencesModal: { layout: 'box', equalWeightButtons: true, flipButtons: false },
    },
    disablePageInteraction: false,
    categories: {
      necessary: { enabled: true, readOnly: true },
      analytics: {},
      marketing: { autoClear: { cookies: [{ name: /^_fb[pc]$/ }] } },
    },
    onConsent: syncBanner,
    onChange: syncBanner,
    language: {
      default: 'en',
      translations: {
        en: {
          consentModal: {
            title: 'We use cookies',
            description: 'We use analytics and marketing cookies only with your consent. You can change your choice at any time in “Cookie Settings”.',
            acceptAllBtn: 'Accept all',
            acceptNecessaryBtn: 'Reject all',
            showPreferencesBtn: 'Manage preferences',
          },
          preferencesModal: {
            title: 'Cookie preferences',
            acceptAllBtn: 'Accept all',
            acceptNecessaryBtn: 'Reject all',
            savePreferencesBtn: 'Save preferences',
            closeIconLabel: 'Close',
            sections: [
              { title: 'Strictly necessary', description: 'Stores your cookie choice in this browser.', linkedCategory: 'necessary' },
              { title: 'Analytics', description: 'Counts visits and completed sign-ups with PostHog on EU servers. PostHog uses a random browser ID.', linkedCategory: 'analytics' },
              {
                title: 'Marketing',
                description: 'Measures our ads with Meta Pixel. Meta receives the page visit, page address, IP address and browser details. Meta may link them to your Facebook or Instagram account.',
                linkedCategory: 'marketing',
              },
              {
                title: 'Change or withdraw',
                description: 'Use “Cookie Settings” next to “Cookies Policy” in the footer. Read our <a class="cc__link" href="/cookies">Cookies Policy</a>.',
              },
            ],
          },
        },
      },
    },
  });

  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-cookie-settings]')) consent.showPreferences();
  });
})();
