let settings, generation = 0;
const whatsapp = location.hostname === 'web.whatsapp.com';
let retired = false;
function connected(error) {
  if (retired) return false;
  try {
    if (chrome.runtime?.id && !/extension context invalidated/i.test(error?.message)) return true;
  } catch { /* Chrome can revoke the entire extension API on update. */ }
  retired = true;
  generation++;
  observer.disconnect();
  visible.disconnect();
  clearTimeout(timer);
  clearTimeout(draft?.timer);
  draft = null;
  dirty.clear();
  cache.clear();
  models.clear();
  restoreOriginal(document);
  document.querySelectorAll('.relay-ui').forEach(el=>el.remove());
  if (!settings?.enabled) return false;
  settings.enabled = false;
  const notice = panel('reconnect');
  notice.setAttribute('role','status');
  display(notice,'Relay disconnected. Save any draft before reloading this tab.');
  button(notice,'Reload tab',()=>location.reload());
  button(notice,'Dismiss',()=>notice.remove());
  document.body.append(notice);
  return false;
}
function chatName() {
  if (!whatsapp) return '';
  const title = document.querySelector('#main header [data-testid="conversation-info-header-chat-title"], #main header span[title]');
  return title?.getAttribute('title') || title?.textContent.trim() || '';
}
let activeChat = '';
chrome.runtime.onMessage.addListener((msg, sender, send) => {
  if (msg.type === 'currentChat') send({
    name:chatName(), count:document.querySelectorAll('.relay-line').length,
  });
});

function saveButton(parent, original, result, language) {
  const b = button(parent,'Save',async () => {
    try {
      await savePhrase(original,result,language);
      b.textContent = 'Saved';
    } catch { b.textContent = 'Save failed'; }
  });
}

function panel(type) {
  const el = document.createElement('div');
  el.className = 'relay-ui relay-' + type;
  el.setAttribute('translate','no');
  return el;
}
function button(parent, label, fn) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.onclick = event => {
    event.stopPropagation();
    if (event.isTrusted && (parent.classList.contains('relay-reconnect') || connected())) fn();
  };
  parent.append(b);
  return b;
}
function display(parent, text, runs) {
  const span = document.createElement('span');
  span.dir = 'auto';
  span.append(formattedText(text,runs));
  parent.replaceChildren(span);
}
function copyButton(parent, text, runs) {
  const b = button(parent,'Copy', async () => {
    try {
      if (runs && globalThis.ClipboardItem && navigator.clipboard.write) {
        const rich = document.createElement('div');
        rich.style.whiteSpace = 'pre-wrap';
        rich.append(formattedText(text,runs));
        await navigator.clipboard.write([new ClipboardItem({
          'text/plain':new Blob([text],{type:'text/plain'}),
          'text/html':new Blob([rich.outerHTML],{type:'text/html'})
        })]).catch(()=>navigator.clipboard.writeText(text));
      } else await navigator.clipboard.writeText(text);
      b.textContent = 'Copied';
    } catch { b.textContent = 'Select to copy'; }
  });
}
const excluded = '.relay-ui,[data-testid*="quoted"],[data-testid="msg-meta"],[data-testid*="read-more"],[data-testid*="readmore"],[aria-hidden="true"],button,[role="button"]:not([data-testid="msg-container"])';
function messageParts(row) {
  // WhatsApp can split one message into many formatted spans. Keep the
  // outer text blocks in document order and avoid double counting children.
  for (const selector of ['[data-pre-plain-text]', '[data-testid="msg-text"],.selectable-text']) {
    const candidates = row.matches(selector) ? [row] : [...row.querySelectorAll(selector)];
    const parts = candidates.filter(node =>
      !node.closest('.relay-ui,[data-testid*="quoted"],[data-testid="msg-meta"]') &&
      !candidates.some(other => other !== node && other.contains(node)));
    if (parts.length) return parts;
  }
  return [];
}
// Derive formatting from a small allowlist. Never use chat HTML as output.
function styleTags(node) {
  const tags = [];
  if (node.matches('strong,b,h1,h2,h3,h4,h5,h6') || /bold|[6-9]00/.test(node.style.fontWeight)) tags.push('strong');
  if (node.matches('em,i') || node.style.fontStyle === 'italic') tags.push('em');
  if (node.matches('s,strike,del') || node.style.textDecoration.includes('line-through')) tags.push('s');
  if (node.matches('code,pre,tt') || node.style.fontFamily.includes('monospace')) tags.push('code');
  if (node.matches('u') || node.style.textDecoration.includes('underline')) tags.push('u');
  return tags;
}
function messageText(row) {
  return messageParts(row).map(node=>readText(node,true)).filter(Boolean).join('\n');
}
function readText(node, message = false, tokens = null) {
  const clone = node.cloneNode(true);
  // Remove the empty wrapper around a quote too. Leaving it behind
  // would turn it into a blank paragraph before the translated body.
  if (message) {
    for (const quote of clone.querySelectorAll('[data-testid*="quoted"]')) {
      let wrapper = quote;
      while (wrapper.parentElement && wrapper.parentElement !== clone &&
             wrapper.parentElement.childNodes.length === 1) wrapper = wrapper.parentElement;
      wrapper.remove();
    }
  }
  clone.querySelectorAll(message ? excluded : '.relay-ui').forEach(el=>el.remove());
  if (message) {
    // WhatsApp reserves space for the clock with an unmarked sibling after
    // the body and optional expansion button. The real clock lives outside.
    const meta = node.closest('[data-testid="msg-container"],[role="row"],.message-in,.message-out')
      ?.querySelector('[data-testid="msg-meta"]');
    const compact = value => value.replace(/[\s\u200e\u200f\u061c]/g,'').toLowerCase();
    const clock = compact(meta?.textContent || '');
    for (const body of clone.querySelectorAll('span[data-testid="selectable-text"]')) {
      const sibling = body.nextElementSibling;
      if (!sibling?.matches('span:last-child:not([data-testid])') || !clock) continue;
      const stamp = compact(sibling.textContent);
      if (!/\p{N}[:.٫]\p{N}/u.test(stamp) || !clock.includes(stamp)) continue;
      sibling.remove();
      if (body.nextSibling?.nodeType === Node.TEXT_NODE && !body.nextSibling.textContent.trim())
        body.nextSibling.remove();
    }
  }
  if (tokens) {
    // Temporary IDs stay in this detached clone. Only plain text is translated.
    const walker = document.createTreeWalker(clone,NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const leaf = walker.currentNode;
      if (!leaf.data.trim()) continue;
      const tags = new Set();
      for (let el = leaf.parentElement; el; el = el.parentElement)
        for (const tag of styleTags(el)) tags.add(tag);
      if (!tags.size) continue;
      const index = tokens.push({tags:[...tags],text:leaf.data}) - 1;
      leaf.data = '\uE000' + index + '\uE001';
    }
  }
  // Emit a boundary between adjacent blocks, never an extra newline for
  // every wrapper. Explicit breaks and empty paragraphs are real lines.
  function render(parent, depth = 0) {
    if (parent.nodeType === Node.TEXT_NODE) return parent.data;
    if (parent.nodeType !== Node.ELEMENT_NODE) return '';
    if (parent.tagName === 'IMG') return parent.alt;
    if (parent.tagName === 'BR') return '\n';
    if (parent.matches('ol,ul')) {
      let number = parent.start;
      return [...parent.children].filter(el=>el.matches('li')).map(item=>{
        if (item.hasAttribute('value')) number = item.value;
        const marker = parent.tagName === 'OL' ? number++ + '. ' : '- ';
        return '  '.repeat(depth) + marker + render(item,depth+1);
      }).join('\n');
    }
    if (parent.matches('p,div,li') && parent.childNodes.length === 1 &&
        parent.firstElementChild?.matches('br')) return '';
    const blocks = 'p,div,ul,ol,h1,h2,h3,h4,h5,h6,pre,blockquote';
    const chunks = [];
    let inline = '';
    for (const child of parent.childNodes) {
      if (child.nodeType === Node.TEXT_NODE && /^\s*\n\s*$/.test(child.data) &&
          (child.previousSibling?.matches?.(blocks) || child.nextSibling?.matches?.(blocks)) &&
          !parent.closest('pre,.selectable-text')) continue;
      if (child.nodeType === Node.ELEMENT_NODE && child.matches(blocks)) {
        if (inline) chunks.push(inline);
        inline = '';
        chunks.push(render(child,depth));
      } else inline += render(child,depth);
    }
    if (inline) chunks.push(inline);
    return chunks.join('\n');
  }
  return render(clone);
}

function styledRuns(row) {
  const tokens = [];
  const source = messageText(row);
  if (/[\uE000\uE001]/.test(source)) return null;
  const layout = messageParts(row).map(node=>readText(node,true,tokens)).filter(Boolean).join('\n');
  if (!tokens.length) return null;
  const runs = layout.split(/\uE000(\d+)\uE001/).map((part,i)=>
    i % 2 ? tokens[Number(part)] : {text:part,tags:[]});
  return runs.map(r=>r.text).join('') === source ? runs : null;
}
async function translateMessage(row,text,from,target) {
  const runs = styledRuns(row);
  if (!runs) return translate(text,from,target);
  const words = runs.filter(r=>!r.tags.includes('code') && /\p{L}/u.test(r.text));
  if (!words.length) return {result:text,language:from};
  const batch = words.map(r=>r.text).join('\n');
  const {result,language} = await translate(batch,from,target);
  const lines = result.split('\n');
  let cursor = 0;
  for (const run of words) {
    const count = run.text.split('\n').length;
    run.text = lines.slice(cursor,cursor+count).join('\n');
    cursor += count;
  }
  return {result:runs.map(r=>r.text).join(''),language,runs};
}
function formattedText(text,runs) {
  const fragment = document.createDocumentFragment();
  for (const run of runs || [{text,tags:[]}]) {
    let node = fragment;
    for (const tag of run.tags) node = node.appendChild(document.createElement(tag));
    node.append(run.text);
  }
  return fragment;
}

// Leave WhatsApp's own buttons, expansion links and event handlers in place.
const keepVisible = '.relay-ui, button, [role="button"], [data-testid*="read-more"], [data-testid*="readmore"], [data-testid="msg-meta"], [data-testid*="quoted"]';
function restoreOriginal(root) {
  root.querySelectorAll('.relay-replacement').forEach(node=>node.remove());
  if (root.nodeType === Node.ELEMENT_NODE) root.removeAttribute('data-relay-mask');
  root.querySelectorAll('[data-relay-mask]').forEach(node=>node.removeAttribute('data-relay-mask'));
}
function replaceInline(row, result, runs) {
  const parts = messageParts(row);
  if (!parts.length) return;
  const translated = document.createElement('span');
  translated.className = 'relay-ui relay-replacement';
  translated.dir = 'auto';
  translated.translate = false;
  translated.append(formattedText(result,runs));
  // Insert at the first real text node, after any quote or sender label.
  // Keep the native expansion control in the same WhatsApp subtree.
  let first;
  for (const part of parts) {
    const walker = document.createTreeWalker(part,NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const leaf = walker.currentNode;
      const skip = leaf.parentElement.closest(excluded);
      if (!leaf.data.trim() || (skip && part.contains(skip))) continue;
      first = leaf;
      break;
    }
    if (first) break;
  }
  if (!first) return;
  const body = first.parentElement.closest('.selectable-text,[data-testid="msg-text"]');
  if (body && parts.some(part=>part.contains(body)) && !body.querySelector(keepVisible))
    body.before(translated);
  else first.before(translated);
  const mask = node => {
    if (node.matches(keepVisible)) return;
    if (!node.querySelector(keepVisible)) {
      node.dataset.relayMask = 'hide';
      return;
    }
    // Only shrink text on the path to a retained control. Hiding its
    // ancestor with display:none would also disable Read more.
    node.dataset.relayMask = 'text';
    for (const child of node.children) mask(child);
  };
  for (const part of parts) mask(part);

  return translated;
}

const rows = new WeakMap();
const visible = new IntersectionObserver(entries => {
  if (!connected()) return;
  for (const {target,isIntersecting} of entries) {
    if (isIntersecting) rows.get(target)?.auto();
  }
});
function bindMessage(row) {
  if (row.closest('footer,header,[contenteditable=true],[data-testid="quoted-message"]')) return;
  if (row.parentElement?.closest(rowSelector)) return;
  const text = messageText(row);
  const sent = isOutgoing(row);
  const old = rows.get(row);
  if (old?.text === text && old.sent === sent && old.el.isConnected &&
      (!old.replacement || old.replacement.isConnected)) return;
  const collapsed = !!row.querySelector('[data-testid*="read-more"],[data-testid*="readmore"]');
  // Expanding a caption can replace the entire text subtree, including
  // Relay's controls. Resume only a translation the reader had visible.
  const expanded = old?.collapsed && !collapsed && text.startsWith(old.text.replace(/(?:…|\.{3})\s*$/u,'').trimEnd());
  const resume = (old?.replacement?.isConnected || expanded) && old?.target;
  if (old) restoreOriginal(row);
  old?.el.remove();
  visible.unobserve(row);
  if (!text || !hasWords(text)) return;
  const el = panel('line');
  const anchor = messageParts(row).at(-1);
  if (!anchor) return;
  if (anchor.matches('[data-pre-plain-text]')) anchor.append(el);
  else anchor.after(el);
  let started = false;
  const state = {text,sent,el,collapsed};
  function reset() {
    if (state.replacement) restoreOriginal(row);
    state.replacement = null;
    state.target = null;
    el.replaceChildren();
    button(el,'⇄ Translate',run);
  }
  async function run(target = settings.read) {
    started = true;
    state.target = target;
    display(el,'Translating...');
    try {
      const {result,language,runs} = await translateMessage(row,text,settings.source,target);
      if (!el.isConnected || !connected() || messageText(row) !== text) return;
      if (result.trim() === text.trim()) {
        el.replaceChildren();
        if (settings.reply !== 'auto' && settings.reply !== target) {
          const label = new Intl.DisplayNames('en',{type:'language'}).of(settings.reply);
          button(el,'Translate to ' + label,()=>run(settings.reply));
        } else {
          display(el,language === target ? 'Already in your reading language' : 'Translation unchanged');
        }
      } else {
        if (settings.inline) {
          state.replacement = replaceInline(row,result,runs);
        }
        if (state.replacement) el.replaceChildren();
        else display(el,result,runs);
        copyButton(el,result,runs);
        saveButton(el,text,result,target);
      }
      button(el,state.replacement ? 'Show original' : 'Hide',reset);
    } catch (e) {
      if (!el.isConnected || !connected(e)) return;
      display(el,e.message);
      button(el,'Retry',run);
    }
  }
  reset();
  state.auto = () => {
    if (!started && settings[sent ? 'outgoing' : 'incoming']) run();
  };
  rows.set(row,state);
  if (resume) run(resume);
  visible.observe(row);
}

let draft;
function bindDraft(box, undo = null) {
  const text = box && readText(box);
  if (draft?.box === box && draft?.text === text && draft?.el.isConnected) {
    draft.position();
    return;
  }
  draft?.el.remove();
  clearTimeout(draft?.timer);
  draft = null;
  if (!text || (!undo && !hasWords(text))) return;
  const el = panel('draft');
  const state = draft = {box,text,el};
  document.body.append(el);
  function position() {
    const rect = box.getBoundingClientRect();
    const top = box.closest('footer').getBoundingClientRect().top;
    const bottom = Math.max(8,Math.min(innerHeight - 110,innerHeight - top + 8));
    const width = Math.min(innerWidth - 16,Math.max(220,rect.width));
    el.style.bottom = bottom + 'px';
    el.style.left = Math.max(8,Math.min(rect.left,innerWidth - width - 8)) + 'px';
    el.style.maxWidth = width + 'px';
    const height = Math.max(96,Math.min(320,innerHeight - bottom - 8));
    el.style.maxHeight = height + 'px';
    el.style.setProperty('--relay-preview-height',Math.min(220,height-72)+'px');
  }
  state.position = position;
  position();
  const current = () => draft === state && connected() && box.isConnected &&
    chatName() === activeChat && readText(box) === text;
  function replace(value,previous) {
    if (!current()) return;
    box.focus();
    const range = document.createRange();
    range.selectNodeContents(box);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    if (!document.execCommand('insertText',false,value)) {
      selection.collapseToEnd();
      display(el,value);
      copyButton(el,value);
      button(el,'Close',reset);
      return;
    }
    bindDraft(box,{previous});
  }
  function reset() {
    el.replaceChildren();
    if (undo?.previous) button(el,'Restore draft',()=>replace(undo.previous,null));
    button(el,'⇄ Translate draft',run);
    button(el,'×',() => {
      clearTimeout(state.timer);
      el.hidden = true;
    });
  }
  async function run() {
    clearTimeout(state.timer);
    if (!current()) return;
    display(el,'Translating...');
    try {
      let to = settings.reply;
      if (to === 'auto') {
        const last = [...document.querySelectorAll(rowSelector)].reverse().find(row => rows.get(row)?.el.isConnected && !isOutgoing(row));
        if (!last) throw Error('Choose a reply language in Relay.');
        to = settings.source === 'auto' ? await replyLanguage(messageText(last)) : settings.source;
        if (!current()) return;
        if (!to) throw Error('Cannot detect reply language.');
      }
      const {result} = await translate(text,'auto',to);
      if (!current()) return;
      display(el,result);
      if (result !== text) button(el,'Use translation',()=>replace(result,text));
      copyButton(el,result);
      button(el,'×',reset);
    } catch (e) {
      if (!current() || !connected(e)) return;
      display(el,e.message);
      button(el,'Retry',run);
      button(el,'×',reset);
    }
  }
  reset();
  if (settings.live && !undo) state.timer = setTimeout(run,settings.usesWorker ? 750 : 250);
}
window.addEventListener('resize',()=>draft?.position());

let selectionPanel;
document.addEventListener('pointerdown',e => {
  if (!selectionPanel?.contains(e.target)) selectionPanel?.remove();
},true);
document.addEventListener('pointerup',e => {
  if (!settings?.enabled || !connected() || e.target.closest('.relay-ui,[contenteditable=true],input,textarea')) return;
  const text = window.getSelection()?.toString();
  if (!text?.trim()) return;
  const el = selectionPanel = panel('selection');
  el.style.left = Math.max(6,Math.min(e.clientX,innerWidth-340)) + 'px';
  el.style.top = Math.max(6,Math.min(e.clientY+12,innerHeight-220)) + 'px';
  document.body.append(el);
  async function run() {
    display(el,'Translating...');
    try {
      const {result} = await translate(text,settings.source,settings.read);
      display(el,result);
      copyButton(el,result);
      saveButton(el,text,result,settings.read);
    } catch (err) {
      if (!el.isConnected || !connected(err)) return;
      display(el,err.message);
      button(el,'Retry',run);
    }
    button(el,'×',()=>el.remove());
  }
  button(el,'⇄ Translate selection',run);
});

const rowSelector = '#main :is([role="row"][data-id],.message-in,.message-out,[data-id^="true_"],[data-id^="false_"],[data-pre-plain-text],[data-testid="msg-container"],[data-testid="msg-text"],.selectable-text)';
function isOutgoing(row) {
  const direction = row.closest('.message-in,.message-out,[data-id^="true_"],[data-id^="false_"]');
  if (direction) return direction.matches('.message-out,[data-id^="true_"]');
  // Newer WhatsApp rows have opaque IDs. Only use the sender and status
  // for this bubble, never those inside a quoted or translated message.
  const bubble = row.closest('[data-testid="msg-container"],[role="row"]') || row;
  const markers = '.message-out,[data-id^="true_"],[data-icon^="msg-check"],[data-icon^="msg-dblcheck"],' +
    '[data-icon="tail-out"],span[aria-label="You:"],[data-testid="msg-meta"] [aria-label],[data-testid="msg-meta"] svg title';
  return [...bubble.querySelectorAll(markers)].some(el => {
    if (el.closest('[data-testid*="quoted"],.relay-ui')) return false;
    if (el.closest('[data-testid="msg-meta"]') && !el.hasAttribute('data-icon')) {
      const status = el.getAttribute('aria-label') || el.textContent;
      return /^(?:wds-ic-)?(?:read|sent|delivered|pending)$/i.test(status.trim());
    }
    return true;
  });
}
function outerRow(node) {
  let row = node.closest(rowSelector);
  while (row?.parentElement?.closest(rowSelector)) row = row.parentElement.closest(rowSelector);
  return row;
}
const dirty = new Set();
let timer;
function scan() {
  timer = null;
  if (!connected()) return;
  if (chatName() !== activeChat) {
    refresh();
    return;
  }
  if (!settings.enabled) { dirty.clear(); return; }
  for (const row of dirty) {
    if (row.isConnected && row.matches(rowSelector)) bindMessage(row);
    else {
      visible.unobserve(row);
      const stale = rows.get(row);
      if (stale) {
        restoreOriginal(row);
        stale.el.remove();
        rows.delete(row);
      }
    }
  }
  dirty.clear();
  bindDraft(document.querySelector('#main footer [contenteditable=true]'));
}
const observer = new MutationObserver(changes => {
  for (const change of changes) {
    const target = change.target.nodeType === 1 ? change.target : change.target.parentElement;
    if (!target || target.closest('.relay-ui')) continue;
    const row = outerRow(target);
    if (row) dirty.add(row);
    for (const node of change.addedNodes) {
      if (node.nodeType !== 1 || node.matches('.relay-ui')) continue;
      if (node.matches(rowSelector)) dirty.add(node);
      node.querySelectorAll(rowSelector).forEach(item => dirty.add(item));
    }
    for (const node of change.removedNodes) {
      if (node.nodeType !== 1) continue;
      if (rows.has(node)) dirty.add(node);
      node.querySelectorAll('.message-in,.message-out,[data-id],[data-pre-plain-text],.selectable-text').forEach(item => dirty.add(item));
    }
    if (!timer) timer = setTimeout(scan,40);
  }
});
async function refresh() {
  if (!connected()) return;
  const id = ++generation;
  let global;
  try {
    global = await readSettings();
  } catch (error) {
    if (connected(error)) console.warn('Relay could not read settings.', error.message);
    return;
  }
  if (!connected() || id !== generation) return;
  const name = chatName();
  const profile = global.profiles['chat:' + name];
  const next = {...global, ...profile, enabled:global.enabled && !profile?.paused};
  if (!next.enabled || next.engine.revision !== settings?.engine.revision) cache.clear();
  activeChat = name;
  settings = next;
  if (whatsapp) warmLocal(settings.source,settings.read,settings.reply);
  observer.disconnect();
  visible.disconnect();
  clearTimeout(timer);
  dirty.clear();
  bindDraft(null);
  restoreOriginal(document);
  document.querySelectorAll('.relay-ui').forEach(el => el.remove());
  if (whatsapp && global.enabled) {
    document.querySelectorAll(rowSelector).forEach(row => dirty.add(row));
    scan();
    observer.observe(document.body,{childList:true,subtree:true,characterData:true,attributeFilter:["title"]});
  }
}
chrome.storage.local.onChanged.addListener(changes => {
  if (Object.keys(changes).some(key => key === 'profiles' || key in defaults)) refresh();
});
window.addEventListener('focus',()=>connected());
window.addEventListener('pageshow',()=>connected());
refresh();
