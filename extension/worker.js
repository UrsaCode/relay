importScripts('settings.js','providers.js');

async function translate({text, from, to, revision}) {
  const {engine} = await readSettings();
  const provider = providers[engine.id];
  if (!provider?.host || revision !== engine.revision) throw Error('Translation engine changed. Try again.');
  if (!languages.includes(to) || !(from === 'auto' || languages.includes(from))) throw Error('Check language settings.');
  const origin = engineOrigin(engine);
  const secret = 'key:' + engine.id;
  const key = provider.key && (await chrome.storage.session.get(secret))[secret];
  if (provider.key && !key) throw Error('Enter your ' + provider.name + ' key in the Relay dashboard.');
  if (!await chrome.permissions.contains({origins:[origin+'/*']}))
    throw Error('Allow access to ' + provider.name + ' in the Relay dashboard.');
  if (engine.id === 'google') {
    const query = new URLSearchParams({client:'gtx', sl:from, tl:to, dt:'t'});
    const data = await send(origin + '/translate_a/single?' + query, new URLSearchParams({q:text}));
    const result = data[0]?.map(row => row[0]).join('');
    if (!result) throw Error('No translation returned.');
    return {result, language:data[2]};
  }
  const lines = text.split('\n');
  const output = engine.id === 'deepl'
    ? await deepL(origin,key,lines,from,to,revision)
    : await translateModel(engine,origin,key,lines,from,to);
  if (!Array.isArray(output?.lines) || output.lines.length !== lines.length ||
      output.lines.some(line => typeof line !== 'string' || !line.trim()))
    throw Error('Incomplete translation. Try a shorter message or a different model.');
  const language = from === 'auto' ? normalizeLanguage(output.language) : from;
  return {language,result:output.lines.map(line=>line.replace(/[\r\n\u2028\u2029]+/g,' ')).join('\n')};
}

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (msg.type !== 'translate' || sender.id !== chrome.runtime.id) return;
  translate(msg).then(respond, e => respond({error:e.message}));
  return true;
});
