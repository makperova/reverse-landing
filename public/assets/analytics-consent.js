(() => {
  const pixelId = '2358199994938969';
  const preferenceKey = 'reverse-marketing-consent';
  const panel = document.getElementById('marketing-consent');
  let preference;
  let trackingInitialized = false;
  let settingsButton = null;

  function enableTracking() {
    if (trackingInitialized) {
      window.fbq('consent', 'grant');
      window.posthog.opt_in_capturing({ captureEventName: false });
      return;
    }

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
    window.loadPostHogPageViews();
    trackingInitialized = true;
  }

  try {
    preference = localStorage.getItem(preferenceKey);
  } catch {
    // Consent can still be managed for the current page if storage is blocked.
  }

  if (preference === 'accepted') enableTracking();
  if (preference !== 'accepted' && preference !== 'declined') panel.hidden = false;

  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-cookie-settings]');
    if (!button) return;
    settingsButton = button;
    panel.hidden = false;
    panel.querySelector('button').focus();
  });

  panel.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;

    const choice = button.value;
    if (choice !== preference) {
      if (choice === 'accepted') {
        enableTracking();
      } else if (trackingInitialized) {
        window.fbq('consent', 'revoke');
        window.posthog.opt_out_capturing();
      }

      preference = choice;
      try {
        localStorage.setItem(preferenceKey, choice);
      } catch {
        // The choice still applies to the current page.
      }
    }

    panel.hidden = true;
    if (settingsButton) settingsButton.focus();
  });
})();
