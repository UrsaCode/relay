importScripts('settings.js');

async function translate({text, from, to}) {
  if (!(await chrome.storage.local.get(defaults)).cloud) throw Error('Google translation is off.');
  if (!languages.includes(to) || !(from === 'auto' || languages.includes(from))) throw Error('Check language settings.');
  const query = new URLSearchParams({client:'gtx', sl:from, tl:to, dt:'t'});
  const response = await fetch('https://translate.googleapis.com/translate_a/single?' + query, {
    method:'POST', body:new URLSearchParams({q:text}), credentials:'omit',
    cache:'no-store', signal:AbortSignal.timeout(15000)
  });
  if (!response.ok) throw Error('Google returned ' + response.status + '. Try again later.');
  const data = await response.json();
  const result = data[0]?.map(row => row[0]).join('');
  if (!result) throw Error('No translation returned.');
  return {result, language:data[2]};
}

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (msg.type !== 'translate' || sender.id !== chrome.runtime.id) return;
  translate(msg).then(respond, e => respond({error:e.message}));
  return true;
});
