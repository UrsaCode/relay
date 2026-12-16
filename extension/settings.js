const defaults = {
  enabled: true, cloud: false, engine: null, source: 'auto', read: 'en', reply: 'es',
  inline: false, incoming: false, outgoing: false, live: false
};
const languages = 'af sq am ar hy as ay az bm eu be bn bho bs bg ca ceb zh-CN zh-TW co hr cs da dv doi nl en eo et ee fil fi fr fy gl ka de el gn gu ht ha haw he hi hmn hu is ig ilo id ga it ja jv kn kk km rw gom ko kri ku ckb ky lo la lv ln lt lg lb mk mai mg ms ml mt mi mr mni-Mtei lus mn my ne no ny or om ps fa pl pt pa qu ro ru sm sa gd nso sr st sn sd si sk sl so es su sw sv tg ta tt te th ti ts tr tk ak uk ur ug uz vi cy xh yi yo zu'.split(' ');
const providers = {
  local: {name:'Chrome on device'},
  google: {name:'Google Translate', host:'https://translate.googleapis.com'},
  gemini: {name:'Gemini', host:'https://generativelanguage.googleapis.com', key:true, model:'gemini-3.1-flash-lite'},
  openai: {name:'ChatGPT (OpenAI API)', host:'https://api.openai.com', key:true, model:'gpt-4.1-mini'},
  deepl: {name:'DeepL', host:'https://api-free.deepl.com', pro:'https://api.deepl.com', key:true},
  ollama: {name:'Ollama', host:'http://127.0.0.1', model:'gemma3:4b'}
};
function engineOrigin({id,pro}) {
  const provider = providers[id];
  return (pro && provider.pro) || provider.host;
}
async function readSettings() {
  const prefs = await chrome.storage.local.get({...defaults,profiles:{}});
  // Profiles from Relay 1.2 only have the Google switch.
  prefs.engine ??= {id:prefs.cloud ? 'google' : 'local', revision:'legacy-' + prefs.cloud};
  prefs.usesWorker = prefs.engine.id !== 'local';
  return prefs;
}

async function savePhrase(original, result, language) {
  const key = 'phrase:' + crypto.randomUUID();
  await chrome.storage.local.set({[key]:{original,result,language,created:Date.now()}});
}
