(() => {
  const consent = window.CookieConsent;
  if (!consent) return;

  const pixelId = '2358199994938969';
  let analyticsEnabled = false;
  let marketingEnabled = false;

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

  function syncBanner() {
    const analytics = consent.acceptedCategory('analytics');
    const marketing = consent.acceptedCategory('marketing');

    if (analytics !== analyticsEnabled) {
      if (!analytics) window.posthog.opt_out_capturing();
      else if (window.posthog) window.posthog.opt_in_capturing({ captureEventName: false });
      else window.loadPostHogPageViews();
      analyticsEnabled = analytics;
    }

    if (marketing !== marketingEnabled) {
      if (!marketing) window.fbq('consent', 'revoke');
      else if (window.fbq) window.fbq('consent', 'grant');
      else loadMetaPixel();
      marketingEnabled = marketing;
    }
  }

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
            description: 'We use analytics and marketing cookies only with your consent. You can change your choice at any time in “Cookie settings”.',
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
              { title: 'Analytics', description: 'Counts page visits with PostHog on EU servers.', linkedCategory: 'analytics' },
              {
                title: 'Marketing',
                description: 'Measures our ads with Meta Pixel. Meta receives the page visit, page address, IP address and browser details. Meta may link them to your Facebook or Instagram account.',
                linkedCategory: 'marketing',
              },
              {
                title: 'Change or withdraw',
                description: 'Use “Cookie settings” at the bottom of the page at any time. Read our <a class="cc__link" href="/cookies">Cookies Policy</a>.',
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
