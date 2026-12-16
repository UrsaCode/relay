const cache = new Map();
const models = new Map();

// Only start installed models in the background. Downloads require a user action.
function warmLocal(from, to, reply) {
  if (!settings.enabled || settings.usesWorker) return;
  const prepare = async (key, api, options = {}) => {
    if (!api || models.has(key)) return;
    if (await api.availability(options) === 'available' && settings.enabled && !settings.usesWorker)
      await model(key, api, options, true);
  };
  const pair = (a,b) => {
    if (a && b && a !== b && a !== 'auto' && b !== 'auto')
      prepare(a+':'+b, globalThis.Translator, {sourceLanguage:a,targetLanguage:b}).catch(()=>{});
  };
  if (from === 'auto' || reply) prepare('detect',globalThis.LanguageDetector).catch(()=>{});
  pair(from === 'auto' ? (reply && reply !== 'auto' ? reply : 'en') : from,to);
  pair(to,reply);
}

async function model(key, api, options = {}, installed = false) {
  if (!api) throw Error('Local translation unavailable. Try Chrome 138+ or enable Google in Relay.');
  if (!models.has(key)) {
    const pending = (async () => {
      const status = installed ? 'available' : await api.availability(options);
      if (status === 'unavailable') throw Error('Unsupported locally. Try Google in Relay.');
      if (status === 'downloadable' && !navigator.userActivation.isActive)
        throw Error('Click Translate or Retry to download the language pack.');
      if (status === 'downloadable' || status === 'downloading') {
        options = {...options, monitor(m) {
          m.addEventListener('downloadprogress', event => {
            const result = document.getElementById('result');
            if (location.protocol === 'chrome-extension:' && result && document.getElementById('run')?.disabled)
              result.textContent = 'Preparing language pack (' + Math.round(event.loaded * 100) + '%)';
          });
        }};
      }
      return api.create(options);
    })();
    models.set(key, pending);
    pending.catch(() => models.delete(key));
  }
  return models.get(key);
}

async function detectLocal(text) {
  const detector = await model('detect', globalThis.LanguageDetector);
  const language = (await detector.detect(text))[0]?.detectedLanguage;
  if (!language || language === 'und') throw Error('Choose a source language in Relay.');
  return language;
}

async function replyLanguage(text) {
  const existing = cache.get(JSON.stringify([text,'auto',settings.read]));
  if (existing || settings.usesWorker)
    return (await (existing || translate(text,'auto',settings.read))).language;
  return detectLocal(text);
}

async function requestPlain(text, from, to, revision) {
  if (revision !== settings.engine.revision) throw Error('Translation engine changed. Try again.');
  if (settings.usesWorker) {
    const data = await chrome.runtime.sendMessage({type:'translate',text,from,to,revision});
    if (revision !== settings.engine.revision) throw Error('Translation engine changed. Try again.');
    if (data.error) throw Error(data.error);
    return data;
  }
  if (from === 'auto') from = await detectLocal(text);
  if (from === to) return {result:text, language:from};
  const translator = await model(from + ':' + to, globalThis.Translator,
    {sourceLanguage:from,targetLanguage:to});
  return {result:await translator.translate(text), language:from};
}

// Keep layout outside the model. Try one batch for context and speed, then
// retry by line only if the provider merged or split the source lines.
async function request(text, from, to) {
  const revision = settings.engine.revision;
  const parts = text.split(/(\r\n|[\r\n\u2028\u2029])/);
  const fields = [];
  for (let i = 0; i < parts.length; i += 2) {
    const line = parts[i];
    const prefix = line.match(/^\s*(?:(?:[-*+\u2022\u25e6\u25aa\u2023]|\d+[.)]|[a-zA-Z]\)|>+)\s+)*/u)[0];
    const body = line.slice(prefix.length).trimEnd();
    if (!/\p{L}/u.test(body)) continue;
    fields.push({i, prefix, body, suffix:line.slice(prefix.length + body.length)});
  }
  if (!fields.length) return {result:text, language:from};
  const batch = fields.map(f=>f.body).join('\n');
  const response = await requestPlain(batch,from,to,revision);
  const lines = response.result.trim().split(/\r\n|[\r\n\u2028\u2029]/).filter(s=>s.trim());
  if (lines.length !== fields.length) {
    let cursor = 0;
    const retry = async () => {
      while (cursor < fields.length) {
        const n = cursor++;
        const translated = fields.length === 1 ? response :
          await requestPlain(fields[n].body,from === 'auto' ? response.language || from : from,to,revision);
        lines[n] = translated.result.replace(/[\r\n\u2028\u2029]+/g,' ');
      }
    };
    await Promise.all(Array.from({length:Math.min(3,fields.length)},retry));
  }
  fields.forEach(({i,prefix,body,suffix},n)=>{
    parts[i] = prefix + (lines[n]?.trim() || body) + suffix;
  });
  return {result:parts.join(''),language:response.language};
}

function translate(text, from, to) {
  const key = JSON.stringify([text,from,to]);
  if (!cache.has(key)) {
    const job = request(text,from,to);
    cache.set(key,job);
    job.catch(() => { if (cache.get(key) === job) cache.delete(key); });
    if (cache.size > 200) cache.delete(cache.keys().next().value);
  }
  return cache.get(key);
}
