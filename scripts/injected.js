(function () {
  console.log('[Netflix Dual Subtitles] Injected script active.');

  let currentTrackCues = [];
  let lastSessionId = null;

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

  async function loadEnglishSubtitleTrack() {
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

    const timedTextTracks = player.getTimedTextTrackList();
    if (!timedTextTracks) return;

    const enTrack = timedTextTracks.find(t => t.bcp47 === 'en' || t.language === 'en' || (t.label && t.label.toLowerCase().includes('english')));

    if (!enTrack) {
      window.postMessage({ type: 'NF_DUAL_SUB_STATUS', status: 'NO_ENGLISH_TRACK' }, '*');
      return;
    }

    // Request English track download URL
    const trackDownloadUrls = enTrack.ttDownloadables;
    if (!trackDownloadUrls) return;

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
      console.error('[Netflix Dual Subtitles] Failed to fetch English track:', err);
    }
  }

  function parseTimedText(rawText) {
    const cues = [];
    try {
      if (rawText.trim().startsWith('{')) {
        const json = JSON.parse(rawText);
        if (json.xml || json.tt) {
          // JSON timedtext format parser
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
        // XML / TTML parser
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
  setInterval(() => {
    loadEnglishSubtitleTrack();
    
    const video = document.querySelector('video');
    if (!video || currentTrackCues.length === 0) return;

    const currentMs = video.currentTime * 1000;
    const activeCue = currentTrackCues.find(c => currentMs >= c.start && currentMs <= c.end);

    window.postMessage({
      type: 'NF_DUAL_SUB_UPDATE',
      text: activeCue ? activeCue.text : ''
    }, '*');
  }, 250);

})();
