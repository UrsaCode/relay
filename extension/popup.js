const field = id => document.getElementById(id);
const dashboard = document.body.classList.contains('dashboard');
const names = new Intl.DisplayNames('en', {type:'language'});
const sorted = languages.map(code => [names.of(code),code]).sort(([a],[b])=>a.localeCompare(b));
const icons = {
  settings:'M3 6h8m4 0h6M3 18h4m4 0h10M13 4v4M9 16v4M3 12h13m4 0h1M18 10v4',
  translate:'M3 5h12M9 2v3M5 9q3 5 7 6M13 5Q11 14 3 17M13 21l4-11 4 11m-6-4h5',
  book:'M5 4q0-1 2-1h12v18H7q-2 0-2-2zm0 15q0-2 2-2h12M9 8h6',
  chat:'M4 4h16v13H9l-5 4zM8 9h8m-8 4h5',
  inline:'M3 5h18M3 10h12M3 15h18M3 20h8',
  arrow:'M5 19 19 5M6 5h13v13',
  incoming:'M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4',
  outgoing:'M3 10 21 3l-7 18-4-8zM10 13 21 3',
  live:'M4 20l4-1L21 6l-3-3L5 16zM15 6l3 3',
  shield:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5zM9 11l2 2 4-4'
};
const icon = key => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[key]+'"/></svg>';
const toggle = (key,title,symbol=key) => '<label class="row">'+icon(symbol)+title+'<input type="checkbox" id="'+key+'"></label>';
const select = (key,title,auto='') => '<label class="pick">'+title+'<select id="'+key+'">'+(auto?'<option value="auto">'+auto+'</option>':'')+'</select></label>';
const brand = '<div class="brand"><img src="icon48.png" alt="">Relay</div>';
const power = '<label class="power"><span id="state">Active</span><input type="checkbox" id="enabled" aria-label="Enable Relay"></label>';
const pages = {settings:'Translation', translate:'Quick translate', book:'Phrasebook', chat:'Chat preferences'};
const tools = dashboard ? `
<section id="translate" hidden>
<h1>Quick translate</h1>
<p>Check a phrase before you put it in a chat.</p>
<div class="sheet">
${select('from','Translate from','Auto-detect')}${select('to','Translate to')}
<textarea id="original" placeholder="Type or paste text" dir="auto" aria-label="Original text"></textarea>
<button class="primary" id="run">Translate</button>
<div id="result" role="status" dir="auto"></div>
<small id="timing" hidden></small><div id="actions" hidden><button id="copy">Copy</button> <button id="save">Save phrase</button> <button id="listen">Listen</button></div>
</div></section>
<section id="book" hidden><h1>Phrasebook</h1><p>Only phrases you save appear here. They stay in this browser profile.</p>
<input type="search" id="search" placeholder="Search either language" aria-label="Search phrases"><div id="phrases"></div></section>
<section id="chat" hidden><h1>Chat preferences</h1><p>Open Relay from the toolbar in a WhatsApp chat and select “This chat” to customize it. Chats with identical titles share preferences.</p><div id="profiles"></div></section>
` : '';
document.body.innerHTML = `
${dashboard ? '<aside>'+brand+'<nav>'+Object.entries(pages).map(([key,title])=>'<a href="#'+key+'">'+icon(key)+title+'</a>').join('')+'</nav><div class="asideFoot">'+power+'<small>Relay '+chrome.runtime.getManifest().version+'</small></div></aside>' : '<header>'+brand+power+'</header>'}
<main>
<section id="settings">
${dashboard ? '<div class="banner"><h1>Translation</h1><p>Set your defaults for every chat.</p></div>' : '<div id="scope" hidden><button id="all">All chats</button><button id="one">This chat</button></div>'}
<div id="personal" hidden><strong id="chatName"></strong>${toggle('paused','Pause this chat','chat')}</div>
<div class="languages">
${select('read',icon('book')+'Read messages in')}
${select('reply',icon('live')+'Write replies in','Match last incoming')}
${select('source',icon('translate')+'Source language','Auto-detect')}
</div>
<h2>WhatsApp Web</h2>
<div class="sheet">${toggle('incoming','Translate incoming messages')}${toggle('outgoing','Translate sent messages')}${toggle('live','Preview replies as I type')}${toggle('inline','Replace original text inline')}</div>
<div id="engine"><h2>Translation engine</h2><div class="sheet">${toggle('cloud','Use Google Translate','shield')}<p id="note"></p></div></div>
<div id="customNote" hidden>Saved locally by chat title. Chats with the same title share preferences.</div>
</section>
${tools}
</main>
${dashboard?'':'<footer><button id="quick">'+icon('translate')+'Quick translate</button><button id="open">Dashboard '+icon('arrow')+'</button></footer>'}
`;
let settings, chat = '', scoped = false, loadId = 0, requestId = 0;
const personalKeys = ['source','read','reply','inline','incoming','outgoing','live','paused'];
function redraw() {
  const overrides = scoped ? settings.profiles['chat:'+chat] : {};
  const values = {...settings,paused:false,...overrides};
  for (const key of [...Object.keys(defaults),'paused']) {
    if (typeof values[key] === 'boolean') field(key).checked = values[key];
    else field(key).value = values[key];
  }
  field('state').textContent = settings.enabled ? 'Active' : 'Paused';
  field('note').textContent = settings.cloud
    ? 'Google receives translated text, including live drafts. Service limits may apply.'
    : 'On-device mode. Enable this to send text and live drafts to Google for more languages.';
  field('personal').hidden = field('customNote').hidden = !scoped;
  field('engine').hidden = scoped;
  if (!dashboard) {
    field('scope').hidden = !chat;
    field('chatName').textContent = chat;
    field('one').classList.toggle('active',scoped);
    field('all').classList.toggle('active',!scoped);
  }
}
async function load() {
  const id = ++loadId;
  const next = await chrome.storage.local.get({...defaults,profiles:{}});
  if (id !== loadId) return;
  if (next.cloud !== settings?.cloud) {
    cache.clear();
    if (dashboard && settings) {
      requestId++;
      field('run').disabled = false;
      field('result').textContent = '';
      field('actions').hidden = field('timing').hidden = true;
    }
  }
  settings = next;
  if (dashboard) warmLocal(settings.source,settings.read,settings.reply);
  redraw();
  if (dashboard) renderProfiles();
}
async function update(changes) {
  if (scoped && Object.keys(changes).every(key=>personalKeys.includes(key))) {
    const {profiles} = await chrome.storage.local.get({profiles:{}});
    const key = 'chat:'+chat;
    profiles[key] = {...profiles[key],...changes};
    changes = {profiles};
  }
  await chrome.storage.local.set(changes);
  await load();
}
for (const el of document.querySelectorAll('select')) {
  for (const [name,code] of sorted) el.add(new Option(name,code));
}
for (const key of [...Object.keys(defaults),'paused']) {
  const el = field(key);
  el.onchange = async () => {
    const value = el.tagName === 'SELECT' ? el.value : el.checked;
    if (key === 'cloud' && value && !await chrome.permissions.request({origins:[originPattern]})) return redraw();
    await update({[key]:value});
    if (key === 'cloud' && !value) await chrome.permissions.remove({origins:[originPattern]});
  };
}
async function init() {
  await load();
  if (dashboard) {
    field('from').value = settings.source;
    field('to').value = settings.read;
    navigate();
    renderPhrases();
    window.onhashchange = navigate;
  } else {
    field('open').onclick = ()=>chrome.runtime.openOptionsPage();
    field('quick').onclick = ()=>chrome.tabs.create({url:chrome.runtime.getURL('dashboard.html#translate')});
    field('all').onclick = ()=>{scoped=false; redraw();};
    field('one').onclick = ()=>{scoped=true; redraw();};
    const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
    if (tab) {
      const info = await chrome.tabs.sendMessage(tab.id,{type:'currentChat'}).catch(()=>null);
      chat = info?.name || '';
      if (chat) field('one').title = info.count + ' messages ready to translate';
    }
    scoped = !!chat && !!settings.profiles['chat:'+chat];
    redraw();
  }
}
function navigate() {
  const key = Object.hasOwn(pages,location.hash.slice(1)) ? location.hash.slice(1) : 'settings';
  for (const id of Object.keys(pages)) {
    field(id).hidden = id !== key;
    document.querySelector('a[href="#'+id+'"]').classList.toggle('active',id===key);
  }
}
function action(container,label,fn) {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = ()=>fn(b);
  container.append(b);
}
function entry(container,title,detail) {
  const row = document.createElement('article');
  const name = document.createElement('strong');
  const text = document.createElement('p');
  name.textContent = title;
  text.textContent = detail;
  name.dir = text.dir = 'auto';
  row.append(name,text);
  container.append(row);
  return row;
}
async function copyText(b,text) {
  try {await navigator.clipboard.writeText(text); b.textContent='Copied';}
  catch {b.textContent='Select to copy';}
}
function speak(text,lang) {
  speechSynthesis.cancel();
  const voice = speechSynthesis.getVoices().find(v=>v.localService && v.lang.split('-')[0]===lang.split('-')[0]);
  if (!voice) return alert('No local voice installed for this language.');
  const line = new SpeechSynthesisUtterance(text);
  line.voice = voice;
  speechSynthesis.speak(line);
}
function renderProfiles() {
  const list = field('profiles');
  list.replaceChildren();
  for (const [key,data] of Object.entries(settings.profiles)) {
    const values = {...settings,...data};
    const row = entry(list,key.slice(5),data.paused?'Paused':'Read in '+names.of(values.read)+', reply in '+(values.reply==='auto'?'Match last incoming':names.of(values.reply)));
    action(row,'Restore defaults',async ()=>{
      const {profiles} = await chrome.storage.local.get({profiles:{}});
      delete profiles[key];
      await update({profiles});
    });
  }
  if (!list.childElementCount) entry(list,'All chats use your defaults','No individual preferences saved yet.');
}
async function renderPhrases() {
  const list = field('phrases');
  const data = await chrome.storage.local.get(null);
  const query = field('search').value.trim().toLowerCase();
  list.replaceChildren();
  for (const [key,item] of Object.entries(data).filter(([key])=>key.startsWith('phrase:')).sort((a,b)=>b[1].created-a[1].created)) {
    if (!(item.original+' '+item.result).toLowerCase().includes(query)) continue;
    const row = entry(list,item.result,item.original);
    action(row,'Copy',b=>copyText(b,item.result));
    action(row,'Listen',()=>speak(item.result,item.language));
    action(row,'Remove',()=>chrome.storage.local.remove(key));
  }
  if (!list.childElementCount) entry(list,query?'No matching phrases':'Your phrasebook is empty',query?'Try another word.':'Choose Save below a translation to keep it here.');
}
if (dashboard) {
  speechSynthesis.getVoices();
  field('search').oninput = renderPhrases;
  const prepare = () => warmLocal(field('from').value,field('to').value);
  field('from').onchange = field('to').onchange = prepare;
  field('original').onfocus = prepare;
  field('original').onkeydown = e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      field('run').click();
    }
  };
  field('run').onclick = async () => {
    const id = ++requestId;
    const original = field('original').value;
    const to = field('to').value;
    field('actions').hidden = field('timing').hidden = true;
    if (!original.trim()) return field('original').focus();
    field('run').disabled = true;
    field('result').textContent = 'Translating...';
    try {
      const from = field('from').value;
      const cached = cache.has(JSON.stringify([original,from,to]));
      const start = performance.now();
      const {result} = await translate(original,from,to);
      if (id !== requestId) return;
      const elapsed = performance.now() - start;
      const duration = elapsed < 1000 ? Math.max(1, Math.round(elapsed)) + ' ms' : (elapsed/1000).toFixed(2) + ' s';
      field('timing').textContent = (cached ? 'Cached' : settings.cloud ? 'Google Translate' : 'On device') + ' in ' + duration;
      field('timing').hidden = false;
      field('result').textContent = result;
      field('actions').hidden = false;
      field('copy').textContent = 'Copy';
      field('copy').onclick = ()=>copyText(field('copy'),result);
      field('listen').onclick = ()=>speak(result,to);
      field('save').textContent = 'Save phrase';
      field('save').onclick = async ()=>{
        await savePhrase(original,result,to);
        field('save').textContent = 'Saved';
      };
    } catch(e) {
      if (id !== requestId) return;
      const result = field('result');
      if (/extension context invalidated/i.test(e.message) || !chrome.runtime?.id) {
        result.textContent = 'Relay disconnected. Save your text before reloading. ';
        action(result,'Reload tab',()=>location.reload());
      } else result.textContent = e.message;
    } finally {if (id === requestId) field('run').disabled=false;}
  };
}
chrome.storage.local.onChanged.addListener(changes=>{
  if (dashboard && Object.keys(changes).some(key=>key.startsWith('phrase:'))) renderPhrases();
  if (Object.keys(changes).some(key=>key in defaults || key==='profiles')) load();
});
init();
