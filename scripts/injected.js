(function () {
  console.log('[Netflix Dual Subtitles] Zero-latency injected main world script active.');

  let currentTrackCues = [];

  function isTimedTextContent(text) {
    if (!text || typeof text !== 'string') return false;
    const trimmed = text.trim();
    return trimmed.includes('tStartMs') ||
           trimmed.includes('dDurationMs') ||
           trimmed.includes('<p begin=') ||
           trimmed.includes('<p ') ||
           trimmed.includes('<tt') ||
           trimmed.startsWith('WEBVTT') ||
           trimmed.includes('-->');
  }

  function sendPrefetchSignal(cues) {
    if (!cues || cues.length === 0) return;
    const texts = cues.map(c => c.text).filter(Boolean);
    window.postMessage({
      type: 'NF_DUAL_SUB_PREFETCH',
      texts: texts
    }, '*');
  }

  // Intercept fetch & XHR to capture ALL Netflix timedtext subtitle files
  const originalFetch = window.fetch;
  window.fetch = async function (...args) {
    const response = await originalFetch.apply(this, args);
    try {
      const clone = response.clone();
      clone.text().then(text => {
        if (text && isTimedTextContent(text)) {
          const cues = parseTimedText(text);
          if (cues && cues.length > 0) {
            currentTrackCues = cues;
            console.log('[Netflix Dual Subtitles] Captured fetch subtitle track with ' + cues.length + ' cues.');
            sendPrefetchSignal(cues);
          }
        }
      }).catch(() => {});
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
        if (this.responseText && isTimedTextContent(this.responseText)) {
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

  // Synchronize cues with video playback frame-by-frame (requestAnimationFrame)
  let lastActiveText = null;
  function syncCuesFrame() {
    const video = document.querySelector('video');
    if (video && currentTrackCues.length > 0) {
      const currentMs = video.currentTime * 1000;
      const activeCue = currentTrackCues.find(c => currentMs >= c.start && currentMs <= c.end);
      const textToPost = activeCue ? activeCue.text : '';
      if (textToPost !== lastActiveText) {
        lastActiveText = textToPost;
        window.postMessage({
          type: 'NF_DUAL_SUB_UPDATE',
          text: textToPost
        }, '*');
      }
    }
    requestAnimationFrame(syncCuesFrame);
  }
  requestAnimationFrame(syncCuesFrame);

})();
