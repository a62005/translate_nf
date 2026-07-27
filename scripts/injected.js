(function () {
  console.log('[Netflix Dual Subtitles] Enhanced injected main world script active.');

  let currentTrackCues = [];

  // Intercept fetch & XHR to capture Netflix timedtext subtitle files
  const originalFetch = window.fetch;
  window.fetch = async function (...args) {
    const response = await originalFetch.apply(this, args);
    try {
      const url = typeof args[0] === 'string' ? args[0] : (args[0] && args[0].url ? args[0].url : '');
      if (url && isPossibleSubtitleUrl(url)) {
        const clone = response.clone();
        clone.text().then(text => {
          const cues = parseTimedText(text);
          if (cues && cues.length > 0) {
            currentTrackCues = cues;
            console.log('[Netflix Dual Subtitles] Captured fetch subtitle track with ' + cues.length + ' cues.');
            sendPrefetchSignal(cues);
          }
        }).catch(() => {});
      }
    } catch (e) {}
    return response;
  };

  const originalXhrOpen = XMLHttpRequest.prototype.open;
  const originalXhrSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this._url = url;
    return originalXhrOpen.call(this, method, url, ...rest);
  };

  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener('load', function () {
      try {
        if (this._url && isPossibleSubtitleUrl(this._url) && this.responseText) {
          const cues = parseTimedText(this.responseText);
          if (cues && cues.length > 0) {
            currentTrackCues = cues;
            console.log('[Netflix Dual Subtitles] Captured XHR subtitle track with ' + cues.length + ' cues.');
            sendPrefetchSignal(cues);
          }
        }
      } catch (e) {}
    });
    return originalXhrSend.apply(this, args);
  };

  function sendPrefetchSignal(cues) {
    if (!cues || cues.length === 0) return;
    const texts = cues.map(c => c.text).filter(Boolean);
    window.postMessage({
      type: 'NF_DUAL_SUB_PREFETCH',
      texts: texts
    }, '*');
  }

  function isPossibleSubtitleUrl(url) {
    const lower = url.toLowerCase();
    return lower.includes('timedtext') ||
           lower.includes('/?o=') ||
           lower.includes('.xml') ||
           lower.includes('.vtt') ||
           lower.includes('nflxso') ||
           lower.includes('dfxp') ||
           lower.includes('bifs') ||
           lower.includes('/range/');
  }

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

  async function tryLoadPlayerTrack() {
    if (currentTrackCues.length > 0) return;
    const vp = getPlayer();
    if (!vp) return;
    try {
      const sessionIds = vp.getAllPlayerSessionIds();
      if (!sessionIds || sessionIds.length === 0) return;
      const player = vp.getVideoPlayerBySessionId(sessionIds[sessionIds.length - 1]);
      if (!player) return;

      const timedTextTracks = player.getTimedTextTrackList();
      if (!timedTextTracks || timedTextTracks.length === 0) return;
      const targetTrack = player.getTimedTextTrack() || timedTextTracks[0];
      if (!targetTrack || !targetTrack.ttDownloadables) return;

      const downloadableKey = Object.keys(targetTrack.ttDownloadables)[0];
      const downloadInfo = targetTrack.ttDownloadables[downloadableKey];
      if (!downloadInfo || !downloadInfo.urls) return;

      const urlKeys = Object.keys(downloadInfo.urls);
      const xmlOrJsonUrl = downloadInfo.urls[urlKeys[0]];
      if (xmlOrJsonUrl) {
        const res = await originalFetch(xmlOrJsonUrl);
        const data = await res.text();
        const cues = parseTimedText(data);
        if (cues.length > 0) {
          currentTrackCues = cues;
          sendPrefetchSignal(cues);
        }
      }
    } catch (err) {}
  }

  function parseTimedText(rawText) {
    const cues = [];
    if (!rawText || typeof rawText !== 'string') return cues;
    try {
      const trimmed = rawText.trim();
      if (trimmed.startsWith('{')) {
        const json = JSON.parse(trimmed);
        const events = json.events || (json.tt && json.tt.body && json.tt.body.div && json.tt.body.div.p);
        if (Array.isArray(events)) {
          events.forEach(ev => {
            let text = '';
            if (ev.sements && Array.isArray(ev.sements)) {
              text = ev.sements.map(s => s.value || s.text || '').join('');
            } else if (ev.segments && Array.isArray(ev.segments)) {
              text = ev.segments.map(s => s.value || s.text || '').join('');
            } else if (typeof ev.text === 'string') {
              text = ev.text;
            }
            if (text && ev.tStartMs !== undefined) {
              const dur = ev.dDurationMs || 3000;
              cues.push({ start: ev.tStartMs, end: ev.tStartMs + dur, text: text.trim() });
            }
          });
        }
      } else if (trimmed.includes('<tt') || trimmed.includes('<p') || trimmed.includes('xmlns')) {
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(trimmed, 'text/xml');
        const pElements = xmlDoc.getElementsByTagName('p');
        for (let p of pElements) {
          const beginStr = p.getAttribute('begin');
          const endStr = p.getAttribute('end');
          const text = p.textContent;
          if (beginStr && text && text.trim()) {
            const start = parseTimeToMs(beginStr);
            const end = endStr ? parseTimeToMs(endStr) : start + 3000;
            cues.push({ start, end, text: text.trim() });
          }
        }
      } else if (trimmed.startsWith('WEBVTT') || trimmed.includes('-->')) {
        const lines = trimmed.split('\n');
        let currentCue = null;
        for (let line of lines) {
          line = line.trim();
          if (line.includes('-->')) {
            const parts = line.split('-->');
            currentCue = {
              start: parseTimeToMs(parts[0].trim()),
              end: parseTimeToMs(parts[1].trim()),
              text: ''
            };
            cues.push(currentCue);
          } else if (currentCue && line && !line.startsWith('WEBVTT') && !/^\d+$/.test(line)) {
            currentCue.text += (currentCue.text ? ' ' : '') + line;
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

  // Fast 100ms interval for sync
  setInterval(() => {
    tryLoadPlayerTrack();

    const video = document.querySelector('video');
    if (!video || currentTrackCues.length === 0) return;

    const currentMs = video.currentTime * 1000;
    const activeCue = currentTrackCues.find(c => currentMs >= c.start && currentMs <= c.end);

    window.postMessage({
      type: 'NF_DUAL_SUB_UPDATE',
      text: activeCue ? activeCue.text : ''
    }, '*');
  }, 100);

})();
