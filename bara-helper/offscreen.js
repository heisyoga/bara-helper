'use strict';
/* Plays the soft reminder chime for background.js (service workers cannot play audio). */
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== 'bara-chime') return false;
  const audio = new Audio(chrome.runtime.getURL('audio/chime.wav'));
  audio.volume = 0.8;
  const done = () => sendResponse({ ok: true });
  audio.addEventListener('ended', done, { once: true });
  audio.addEventListener('error', done, { once: true });
  audio.play().catch(done);
  setTimeout(done, 4000); // never block the announcement
  return true;
});
