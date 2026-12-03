/* global samples */
const $ = id => document.getElementById(id);
const narrow = matchMedia('(max-width:850px)');
const editions = structuredClone(samples);
const histories = {he:[], en:[]};
let lang = 'he';
let selected = null;
let reading = narrow.matches;
let phone = false;
const t = (he,en) => lang === 'he' ? he : en;
const issue = () => editions[lang];
const names = () => ({
  hero:t('כתבת פתיחה','Cover story'), text:t('טקסט','Text'), split:t('תמונה וטקסט','Photo and text'),
  quote:t('ציטוט','Quote'), gallery:t('שתי תמונות','Photo pair'), photo:t('תמונה','Photograph'),
  callout:t('הזמנה לפעולה','Call to action')
});
const glyphs = {hero:'▤',text:'Tt',split:'◧',quote:'“ ”',gallery:'◫',photo:'▧',callout:'↗'};
const imagePath = value => typeof value === 'number' ? '../../public/images/gallery/0'+value+'.webp' : value;
function node(tag,text,cls) {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
function button(text,click,cls) {
  const b = node('button',text,cls);
  b.onclick = click;
  return b;
}
function photo(value,alt='') {
  const img = node('img');
  img.src = imagePath(value);
  img.alt = alt;
  return img;
}
function saveUndo() {
  const stack = histories[lang];
  stack.push({issue:structuredClone(issue()),selected});
  if(stack.length > 40) stack.shift();
  $('undo').disabled = false;
}
function showSection(index) {
  $('sections').children[index]?.scrollIntoView({block:'start'});
}
function choose(index) {
  selected = index;
  reading = false;
  draw();
  if(index!==null) showSection(index);
  $('panel').scrollTop = 0;
  $('panel').querySelector('button')?.focus({preventScroll:true});
}
function renderBlock(b,i) {
  const part = node('div',null,'block '+b.type);
  part.classList.toggle('reverse',Boolean(b.reverse));
  part.classList.toggle('wide',Boolean(b.wide));
  if (!reading) {
    part.classList.toggle('selected',selected === i);
    part.tabIndex = 0;
    part.setAttribute('role','button');
    part.setAttribute('aria-label',t('עריכה','Edit')+' '+(i+1)+' · '+(b.title || names()[b.type]));
    part.onclick = () => choose(i);
    part.onkeydown = e => {
      if(e.key === 'Enter' || e.key === ' ') {e.preventDefault();choose(i);}
    };
  }
  if(b.type === 'gallery') {
    const pair = node('div');
    pair.append(photo(b.image,b.alt),photo(b.image2,b.alt2));
    part.append(pair);
  } else if(b.image) part.append(photo(b.image,b.alt));
  const copy = node('div',null,'copy');
  if(b.eyebrow) copy.append(node('div',b.eyebrow,'eyebrow'));
  if(b.title) copy.append(node('h2',b.title));
  if(b.body) copy.append(node('p',b.body));
  if(b.action) {
    const action = node('span',b.action,'cta');
    action.title = b.url || '';
    copy.append(action);
  }
  if(copy.childElementCount) part.append(copy);
  if(b.caption) part.append(node('div',b.caption,'caption'));
  return part;
}
function inbox() {
  $('inbox').replaceChildren(node('strong',issue().subject),node('span',issue().preheader));
}
function field(obj,key,label,rows=0) {
  const wrapper = node('label',label);
  const control = node(rows ? 'textarea':'input');
  if(key.startsWith('alt')) control.placeholder = t('תארי מה רואים בתמונה','Describe what’s in the image');
  if(rows) control.rows = rows;
  if(key === 'url') {control.type = 'url';control.dir = 'ltr';}
  control.value = obj[key] || '';
  let pristine = true;
  control.onfocus = () => {pristine = true;};
  control.oninput = () => {
    if(pristine) saveUndo();
    pristine = false;
    obj[key] = control.value;
    if(obj === issue()) inbox();
    else $('sections').children[selected].replaceWith(renderBlock(obj,selected));
  };
  wrapper.append(control);
  return wrapper;
}
function outline(panel) {
  const info = node('details');
  info.append(node('summary',t('נושא המייל וטקסט מקדים','Subject and preheader')),
    field(issue(),'subject',t('נושא','Subject')),field(issue(),'preheader',t('טקסט מקדים','Preheader'),2));
  const row = node('div',null,'row');
  row.append(node('h2',t('מבנה הגיליון','Issue outline')),button(t('＋ הוספה','＋ Add'),openPicker,'primary'));
  panel.append(info,row);
  issue().blocks.forEach((b,i) => {
    const item = button('',()=>choose(i),'outline');
    const desc = node('div');
    desc.append(node('small',names()[b.type]),node('b',b.title || b.caption || b.body || '…'));
    item.append(node('span',String(i+1).padStart(2,'0'),'number'),
      b.image ? photo(b.image) : node('span',glyphs[b.type],'glyph'),desc);
    panel.append(item);
  });
  panel.append(node('p',t('בחרי חלק לעריכה. הכותרת העליונה ופרטי ההסרה קבועים. הקישורים והשליחה מושבתים בדוגמה.',
    'Select a section to edit. Branding and unsubscribe details are locked. Links and sending are disabled.'),'note'));
}
function imageEditor(panel,b,key,alt) {
  const thumbs = node('div',null,'thumbs');
  for(let n=1;n<=8;n++) {
    const pick = button('',()=>replace(n));
    pick.append(photo(n,t('תמונה ','Photo ')+n));
    pick.setAttribute('aria-pressed',n===b[key]);
    thumbs.append(pick);
  }
  function replace(value) {
    if(value===b[key]) return;
    saveUndo();
    b[key]=value;
    b[alt]=({
      1:t('מרצה מדברת בפני קהל היושב באולם','A speaker addressing a seated auditorium audience'),
      8:t('מבט מהצד על מרצה ליד דוכן באולם הרצאות','A side view of a woman speaking beside a lecture hall podium')
    })[value] || '';
    for (const sample of samples[lang].blocks) {
      if(sample.image===value) b[alt]=sample.alt;
      if(sample.image2===value) b[alt]=sample.alt2;
    }
    const scroll = panel.scrollTop;
    draw();
    panel.scrollTop = scroll;
    showSection(selected);
  }
  const upload = node('input');
  upload.type='file';
  upload.accept='image/png,image/jpeg,image/webp';
  upload.onchange=()=>{
    const file=upload.files[0];
    if(!file) return;
    if(!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size>10000000) {
      alert(t('בחרי תמונת JPG, PNG או WebP עד 10MB','Choose a JPG, PNG or WebP up to 10 MB'));
      upload.value='';
      return;
    }
    const url=URL.createObjectURL(file);
    const test=new Image();
    test.onload=()=>{if(upload.isConnected) replace(url); else URL.revokeObjectURL(url);};
    test.onerror=()=>{URL.revokeObjectURL(url);alert(t('לא ניתן לפתוח את התמונה','Could not open this image'));};
    test.src=url;
  };
  const label=node('label',t('תמונה מהמחשב','Choose a local file'));
  label.append(upload);
  panel.append(node('b',t('תמונה','Photo')+(b.image2 ? (key==='image'?' 1':' 2'):'')),thumbs,label,
    field(b,alt,t('תיאור נגיש לתמונה','Image alt text'),2));
}
function inspector(panel,b) {
  const list=issue().blocks;
  const row=node('div',null,'row');
  row.append(button(t('כל החלקים','Outline'),()=>choose(null)),node('h2',names()[b.type]+' · '+(selected+1)));
  const actions=node('div',null,'actions');
  function move(by) {
    saveUndo();
    list.splice(selected,1);
    list.splice(selected+by,0,b);
    choose(selected+by);
  }
  const up=button(t('↑ למעלה','↑ Up'),()=>move(-1));
  const down=button(t('↓ למטה','↓ Down'),()=>move(1));
  up.disabled=selected===0;
  down.disabled=selected===list.length-1;
  actions.append(up,down,button(t('שכפול','Copy'),()=>insert(structuredClone(b))),
    button(t('מחיקה','Delete'),()=>{saveUndo();list.splice(selected,1);choose(null);},'danger'));
  panel.append(row,actions,button(t('＋ הוספה אחרי חלק זה','＋ Insert after this section'),openPicker));
  if(b.type==='split'||b.type==='photo') {
    const key=b.type==='split'?'reverse':'wide';
    const flip=button(key==='reverse'?t('החלפת צד לתמונה','Swap sides'):t('רוחב מלא','Full width'),()=>{
      saveUndo();b[key]=!b[key];choose(selected);
    });
    flip.setAttribute('aria-pressed',Boolean(b[key]));
    panel.append(flip);
  }
  if('eyebrow' in b) panel.append(field(b,'eyebrow',t('כותרת משנה','Kicker')));
  if('title' in b) panel.append(field(b,'title',t('כותרת','Headline'),2));
  if('body' in b) panel.append(field(b,'body',t('תוכן','Body'),6));
  if('caption' in b) panel.append(field(b,'caption',t('כיתוב','Caption'),2));
  if(['split','hero','text','callout'].includes(b.type)) {
    panel.append(field(b,'action',t('כיתוב לכפתור (לא חובה)','Button label (optional)')),
      field(b,'url',t('כתובת יעד לתצוגה בלבד','Destination (preview only)')));
  }
  if(b.image) imageEditor(panel,b,'image','alt');
  if(b.image2) imageEditor(panel,b,'image2','alt2');
}
function insert(block) {
  saveUndo();
  const index=selected===null ? issue().blocks.length : selected+1;
  issue().blocks.splice(index,0,block);
  choose(index);
}
function openPicker() {
  $('types').replaceChildren();
  for(const [type,name] of Object.entries(names())) {
    const pick=button(name,()=>{
      const b=structuredClone(samples[lang].blocks.find(x=>x.type===type));
      if('title' in b) b.title=t('כותרת חדשה','New headline');
      if('body' in b) b.body=t('כאן אפשר לכתוב את התוכן שלך.','Write your copy here.');
      if('caption' in b) b.caption='';
      if('eyebrow' in b) b.eyebrow='';
      if(b.action) {b.action=t('לפרטים נוספים','Learn more');b.url='';}
      $('picker').close();
      insert(b);
    });
    pick.prepend(node('span',glyphs[type],'glyph'));
    $('types').append(pick);
  }
  $('picker').showModal();
}
function draw() {
  const text={
    studio:t('סטודיו לדיוור','Newsletter studio'), status:t('דוגמה מקומית · שינויים עד לרענון','Local sample · Edits reset on reload'),
    desktop:t('מחשב','Desktop'),mobile:t('נייד','Mobile'),undo:t('ביטול פעולה','Undo'),
    view:reading?t('עריכה','Edit'):t('תצוגה מקדימה','Preview'),pickerTitle:t('הוספת חלק','Add a section'),
    brand:t('שירות עם משמעות','Service with Meaning'),secondary:t('Service with Meaning','שירות עם משמעות'),
    date:t('דצמבר 2026','Dec 2026'),signature:t('שירות עם משמעות (ע״ר 580843829)','Service with Meaning (580843829)'),
    address:t('מעלה הדקל 8, מצפה רמון 8060000','8 Ma’ale HaDekel St., Mitzpe Ramon 8060000, Israel'),
    reason:t('קיבלת את המייל כי נרשמת לעדכונים של שירות עם משמעות.','You signed up for news from Service with Meaning.'),
    prefs:t('ניהול העדפות','Manage preferences'),unsubscribe:t('הסרה מרשימת התפוצה','Unsubscribe'),privacy:t('מדיניות פרטיות','Privacy policy')
  };
  document.documentElement.lang=lang;
  document.documentElement.dir=t('rtl','ltr');
  document.title=text.brand+' · '+text.studio;
  document.body.classList.toggle('reading',reading);
  for(const [id,value] of Object.entries(text)) $(id).textContent=value;
  for(const id of ['en','he']) $(id).setAttribute('aria-pressed',id===lang);
  $('closePicker').setAttribute('aria-label',t('סגירה','Close'));
  $('undo').disabled=!histories[lang].length;
  $('panel').replaceChildren();
  if(selected===null) outline($('panel'));
  else inspector($('panel'),issue().blocks[selected]);
  inbox();
  $('sections').replaceChildren(...issue().blocks.map(renderBlock));
}
function setWidth(mobile) {
  phone=mobile;
  $('canvas').classList.toggle('phone',phone);
  $('desktop').setAttribute('aria-pressed',!phone);
  $('mobile').setAttribute('aria-pressed',phone);
  if(narrow.matches && !reading) {reading=true;draw();}
  if(selected!==null) showSection(selected);
}
$('desktop').onclick=()=>setWidth(false);
$('mobile').onclick=()=>setWidth(true);
$('closePicker').onclick=()=>$('picker').close();
$('view').onclick=()=>{
  reading=!reading;
  draw();
  if(selected!==null) showSection(selected);
};
$('undo').onclick=()=>{
  const previous=histories[lang].pop();
  editions[lang]=previous.issue;
  selected=previous.selected;
  draw();
  if(selected!==null) showSection(selected);
};
for(const code of ['he','en']) $(code).onclick=()=>{
  lang=code;
  selected=null;
  draw();
  $('canvas').scrollTop=$('panel').scrollTop=0;
};
setWidth(false);
draw();
