(function () {
  console.log('[Netflix Dual Subtitles] Injected script active with Machine Translation fallback.');

  let currentTrackCues = [];
  let lastSessionId = null;
  let isNativeEnglish = false;
  const translationCache = new Map();
  const pendingTranslations = new Set();

  function getPlayer() {
    try {
      const netflixVal = window.netflix;
      if (!netflixVal || !netflixVal.appContext) return null;
      const playerApp = netflixVal.appContext.state.playerApp;
      if (!playerApp) return null;
      const api = playerApp.getAPI();
      if (!api || !api.videoPlayer) return null;
      return api.videoPlayer;
    } catch (e) {
      return null;
    }
  }

  async function loadSubtitleTrack() {
    const vp = getPlayer();
    if (!vp) return;

    const sessionIds = vp.getAllPlayerSessionIds();
    if (!sessionIds || sessionIds.length === 0) return;
    
    const sessionId = sessionIds[sessionIds.length - 1];
    const player = vp.getVideoPlayerBySessionId(sessionId);
    if (!player) return;

    if (sessionId === lastSessionId && currentTrackCues.length > 0) {
      return; // Already loaded for this session
    }

    lastSessionId = sessionId;
    currentTrackCues = [];
    isNativeEnglish = false;

    const timedTextTracks = player.getTimedTextTrackList();
    if (!timedTextTracks || timedTextTracks.length === 0) return;

    // 1. Try loading native English track
    let targetTrack = timedTextTracks.find(t => t.bcp47 === 'en' || t.language === 'en' || (t.label && t.label.toLowerCase().includes('english')));

    if (targetTrack) {
      isNativeEnglish = true;
    } else {
      // 2. Fallback: load currently active non-English subtitle track for real-time translation
      isNativeEnglish = false;
      const currentTrack = player.getTimedTextTrack();
      targetTrack = currentTrack || timedTextTracks[0];
      window.postMessage({ type: 'NF_DUAL_SUB_STATUS', status: 'USING_MACHINE_TRANSLATION' }, '*');
    }

    if (!targetTrack || !targetTrack.ttDownloadables) return;

    const trackDownloadUrls = targetTrack.ttDownloadables;
    const downloadableKey = Object.keys(trackDownloadUrls)[0];
    const downloadInfo = trackDownloadUrls[downloadableKey];
    if (!downloadInfo || !downloadInfo.urls) return;

    const urlKeys = Object.keys(downloadInfo.urls);
    const xmlOrJsonUrl = downloadInfo.urls[urlKeys[0]];

    try {
      const res = await fetch(xmlOrJsonUrl);
      const data = await res.text();
      currentTrackCues = parseTimedText(data);
      window.postMessage({ type: 'NF_DUAL_SUB_STATUS', status: 'READY' }, '*');
    } catch (err) {
      console.error('[Netflix Dual Subtitles] Failed to fetch subtitle track:', err);
    }
  }

  async function translateToEnglish(text) {
    if (!text || !text.trim()) return '';
    const cleanText = text.trim();
    if (translationCache.has(cleanText)) {
      return translationCache.get(cleanText);
    }

    if (pendingTranslations.has(cleanText)) return '';
    pendingTranslations.add(cleanText);

    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&q=${encodeURIComponent(cleanText)}`;
      const res = await fetch(url);
      const data = await res.json();
      let translated = '';
      if (data && data[0]) {
        translated = data[0].map(item => item[0]).join('');
      }
      translationCache.set(cleanText, translated);
      pendingTranslations.delete(cleanText);
      return translated;
    } catch (e) {
      console.error('[Netflix Dual Subtitles] Translation API error:', e);
      pendingTranslations.delete(cleanText);
      return cleanText;
    }
  }

  function parseTimedText(rawText) {
    const cues = [];
    try {
      if (rawText.trim().startsWith('{')) {
        const json = JSON.parse(rawText);
        if (json.xml || json.tt) {
          const events = json.events || (json.tt && json.tt.body && json.tt.body.div && json.tt.body.div.p);
          if (Array.isArray(events)) {
            events.forEach(ev => {
              if (ev.sements) {
                const text = ev.sements.map(s => s.value).join('');
                cues.push({ start: ev.tStartMs, end: ev.tStartMs + ev.dDurationMs, text });
              } else if (ev.text) {
                cues.push({ start: ev.tStartMs, end: ev.tStartMs + ev.dDurationMs, text: ev.text });
              }
            });
          }
        }
      } else {
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(rawText, 'text/xml');
        const pElements = xmlDoc.getElementsByTagName('p');
        for (let p of pElements) {
          const beginStr = p.getAttribute('begin');
          const endStr = p.getAttribute('end');
          const text = p.textContent;
          if (beginStr && endStr && text) {
            cues.push({
              start: parseTimeToMs(beginStr),
              end: parseTimeToMs(endStr),
              text: text.trim()
            });
          }
        }
      }
    } catch (e) {
      console.error('[Netflix Dual Subtitles] Cue parsing error:', e);
    }
    return cues;
  }

  function parseTimeToMs(timeStr) {
    if (!timeStr) return 0;
    if (timeStr.endsWith('ms')) return parseInt(timeStr, 10);
    if (timeStr.endsWith('s')) return parseFloat(timeStr) * 1000;
    const parts = timeStr.split(':');
    if (parts.length === 3) {
      const hrs = parseFloat(parts[0]);
      const mins = parseFloat(parts[1]);
      const secs = parseFloat(parts[2]);
      return (hrs * 3600 + mins * 60 + secs) * 1000;
    }
    return 0;
  }

  // Poll video element currentTime & sync subtitle cue
  setInterval(async () => {
    loadSubtitleTrack();
    
    const video = document.querySelector('video');
    if (!video) return;

    const currentMs = video.currentTime * 1000;
    let textToDisplay = '';

    if (currentTrackCues.length > 0) {
      const activeCue = currentTrackCues.find(c => currentMs >= c.start && currentMs <= c.end);
      if (activeCue && activeCue.text) {
        if (isNativeEnglish) {
          textToDisplay = activeCue.text;
        } else {
          textToDisplay = await translateToEnglish(activeCue.text);
        }
      }
    } else {
      // DOM fallback if track is not loaded
      const domSub = document.querySelector('.player-timedtext');
      if (domSub && domSub.textContent) {
        textToDisplay = await translateToEnglish(domSub.textContent);
      }
    }

    window.postMessage({
      type: 'NF_DUAL_SUB_UPDATE',
      text: textToDisplay || ''
    }, '*');
  }, 250);

})();
