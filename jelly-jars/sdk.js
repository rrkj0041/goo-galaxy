// Thin wrapper around the YouTube Playables SDK (window.ytgame).
// - Inside YouTube (IN_PLAYABLES_ENV = true) it calls the real SDK.
// - When testing locally it keeps saves in memory and shows a fake ad,
//   so the whole game flow can be tried in a normal browser.
// Progress is NEVER saved with localStorage/cookies: Playables only allows cloud save.
'use strict';

const YT = (() => {
  const sdk = typeof window.ytgame !== 'undefined' ? window.ytgame : null;
  const inEnv = !!(sdk && sdk.IN_PLAYABLES_ENV);
  let memorySave = '';

  function safe(fn, fallback) {
    try { return fn(); } catch (e) { return fallback; }
  }

  function logError(msg) {
    if (inEnv) safe(() => sdk.health.logError());
    console.warn('[game]', msg);
  }

  // Local-only stand-in for an ad. Resolves after a short countdown.
  function fakeAd(title) {
    return new Promise((resolve) => {
      const box = document.getElementById('fake-ad');
      const count = document.getElementById('fake-ad-count');
      document.getElementById('fake-ad-title').textContent = title;
      let n = 2;
      count.textContent = n;
      box.hidden = false;
      const timer = setInterval(() => {
        n -= 1;
        count.textContent = n;
        if (n <= 0) {
          clearInterval(timer);
          box.hidden = true;
          resolve(true);
        }
      }, 700);
    });
  }

  return {
    inEnv,

    firstFrameReady() { if (sdk) safe(() => sdk.game.firstFrameReady()); },
    gameReady() { if (sdk) safe(() => sdk.game.gameReady()); },

    async loadData() {
      if (!inEnv) return memorySave;
      try { return (await sdk.game.loadData()) || ''; }
      catch (e) { logError('loadData failed'); return ''; }
    },

    async saveData(text) {
      if (!inEnv) { memorySave = text; return; }
      try { await sdk.game.saveData(text); }
      catch (e) { logError('saveData failed'); }
    },

    isAudioEnabled() {
      if (!sdk) return true;
      return safe(() => sdk.system.isAudioEnabled(), true);
    },
    onAudioEnabledChange(cb) { if (sdk) safe(() => sdk.system.onAudioEnabledChange(cb)); },
    onPause(cb) { if (sdk) safe(() => sdk.system.onPause(cb)); },
    onResume(cb) { if (sdk) safe(() => sdk.system.onResume(cb)); },

    async getLanguage() {
      if (!inEnv) return navigator.language || 'en';
      try { return (await sdk.system.getLanguage()) || 'en'; }
      catch (e) { return 'en'; }
    },

    sendScore(value) {
      if (!inEnv) return;
      safe(() => sdk.engagement.sendScore({ value: Math.floor(value) }).catch(() => {}));
    },

    async showInterstitial() {
      if (!inEnv) { await fakeAd('Interstitial ad'); return; }
      try { await sdk.ads.requestInterstitialAd(); } catch (e) { /* no ad is fine */ }
    },

    // Returns true only if the player watched the ad and earned the reward.
    async showRewarded(rewardId) {
      if (!inEnv) return fakeAd('Rewarded ad');
      try { return !!(await sdk.ads.requestRewardedAd(rewardId)); }
      catch (e) { return false; }
    },

    logError,
  };
})();
