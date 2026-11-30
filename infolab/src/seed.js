'use strict';
const { one, run } = require('./db');
const { generatePassword } = require('./security');

const Q = (text, options, answer) => ({ text, options, answer });

const DEMO = [
  {
    grade: 10, num: 1, quarter: 1, title: 'Algoritm va uning xossalari', type: 'Oddiy dars', test_time: 10,
    summary: "Algoritm tushunchasi, xossalari, turlari va blok-sxemalar.",
    lecture_html: `<h2>Algoritm nima?</h2><p><b>Algoritm</b> — biror masalani yechish uchun bajariladigan aniq va tartiblangan amallar ketma-ketligi. Bu atama IX asrda yashagan buyuk vatandoshimiz <b>Muhammad al-Xorazmiy</b> nomidan kelib chiqqan.</p><h3>Algoritmning xossalari</h3><ul><li><b>Diskretlik</b> — algoritm alohida qadamlardan iborat.</li><li><b>Tushunarlilik</b> — har bir buyruq ijrochiga tushunarli.</li><li><b>Aniqlik</b> — har bir qadam bir ma'noli.</li><li><b>Natijaviylik</b> — chekli qadamdan so'ng natijaga olib keladi.</li><li><b>Ommaviylik</b> — bir turdagi barcha masalalar uchun yaroqli.</li></ul><h3>Blok-sxema</h3><p>Shart <b>romb</b>, boshlanish va tugash <b>oval</b>, amal esa <b>to'rtburchak</b> shaklida chiziladi.</p><h3>Algoritm turlari</h3><ul><li><b>Chiziqli</b> — buyruqlar ketma-ket bajariladi.</li><li><b>Tarmoqlanuvchi</b> — shartga qarab turli yo'nalishda davom etadi.</li><li><b>Takrorlanuvchi (siklik)</b> — ayrim amallar bir necha marta takrorlanadi.</li></ul>`,
    tests: [
      Q("«Algoritm» atamasi qaysi olim nomi bilan bog'liq?", ['Abu Rayhon Beruniy', 'Muhammad al-Xorazmiy', 'Ibn Sino', "Mirzo Ulug'bek"], 1),
      Q("Algoritmning alohida qadamlardan iborat bo'lish xossasi?", ['Ommaviylik', 'Natijaviylik', 'Diskretlik', 'Aniqlik'], 2),
      Q("Shartga qarab turli yo'nalishda bajariladigan algoritm?", ['Tarmoqlanuvchi', 'Chiziqli', 'Takrorlanuvchi', 'Ommaviy'], 0),
      Q("Chekli qadamdan so'ng natija berish qaysi xossa?", ['Diskretlik', 'Tushunarlilik', 'Ommaviylik', 'Natijaviylik'], 3),
      Q('Blok-sxemada shart qaysi shakl bilan tasvirlanadi?', ["To'rtburchak", 'Romb', 'Oval', 'Parallelogramm'], 1),
      Q('Ayrim amallar takrorlanadigan algoritm qanday ataladi?', ['Chiziqli', 'Tarmoqlanuvchi', 'Takrorlanuvchi (siklik)', 'Diskret'], 2)
    ],
    quiz: [
      Q('1 bayt necha bitga teng?', ['4', '8', '16', '2'], 1),
      Q('Blok-sxemada boshlanish va tugash qaysi shaklda?', ['Oval', 'Romb', 'Kvadrat', 'Uchburchak'], 0),
      Q('CPU nima?', ['Monitor', 'Markaziy protsessor', 'Tezkor xotira', 'Klaviatura'], 1)
    ]
  },
  {
    grade: 10, num: 2, quarter: 1, title: 'Python: for va while sikllari', type: "Amaliy mashg'ulot", test_time: 15,
    summary: "range() funksiyasi, for va while sikllari, break va continue.",
    lecture_html: `<h2>Sikl operatorlari</h2><p><b>Sikl</b> — amallarni bir necha marta takrorlash imkonini beruvchi konstruksiya. Python tilida ikki xil sikl bor: <code>for</code> va <code>while</code>.</p><h3>for sikli</h3><pre><code>for i in range(5):
    print(i)      # 0 1 2 3 4</code></pre><p><code>range(start, stop, step)</code> — <i>start</i> dan <i>stop</i> gacha (stop kirmaydi) <i>step</i> qadam bilan sonlar hosil qiladi.</p><h3>while sikli</h3><pre><code>n = 1
while n &lt;= 3:
    print(n)
    n += 1</code></pre><h3>break va continue</h3><ul><li><code>break</code> — siklni to'liq to'xtatadi.</li><li><code>continue</code> — joriy qadamni o'tkazib, keyingisiga o'tadi.</li></ul>`,
    tests: [
      Q("Python'dagi sikl operatorlari qaysilar?", ['if va else', 'for va while', 'def va return', 'try va except'], 1),
      Q('range(5) qaysi sonlarni hosil qiladi?', ['1, 2, 3, 4, 5', '0, 1, 2, 3, 4, 5', '0, 1, 2, 3, 4', '1, 2, 3, 4'], 2),
      Q("Siklni to'liq to'xtatuvchi operator?", ['break', 'continue', 'pass', 'return'], 0),
      Q('continue operatori nima qiladi?', ["Dasturni to'xtatadi", 'Siklni tugatadi', 'Hech narsa qilmaydi', "Joriy qadamni o'tkazib, keyingisiga o'tadi"], 3),
      Q('for i in range(2, 10, 3) da i qiymatlari?', ['2, 4, 6, 8', '2, 5, 8', '3, 6, 9', '2, 5, 8, 11'], 1),
      Q("while sikli qachon to'xtaydi?", "Shart False bo'lganda|Shart True bo'lganda|10 marta takrorlangach|Hech qachon".split('|'), 0),
      Q('Qaysi biri cheksiz sikl?', ['for i in range(10):', "for c in 'abc':", 'while True:', 'while False:'], 2),
      Q('sum(range(1, 5)) natijasi?', ['15', '5', '4', '10'], 3)
    ],
    quiz: [
      Q("print(len('Python')) natijasi?", ['5', '6', '7', 'Xato'], 1),
      Q('Bit nechta qiymat qabul qiladi?', ['2', '8', '10', '16'], 0),
      Q("Python'da izoh qaysi belgi bilan yoziladi?", ['//', '#', '--', '/*'], 1)
    ]
  },
  {
    grade: 10, num: 3, quarter: 2, title: "Ma'lumotlar bazasi asoslari", type: 'Oddiy dars', test_time: 0,
    summary: "Jadval, yozuv, maydon, kalit tushunchalari.",
    lecture_html: `<h2>Ma'lumotlar bazasi</h2><p><b>Ma'lumotlar bazasi (MB)</b> — tartiblangan holda saqlanadigan o'zaro bog'liq ma'lumotlar majmui. Relyatsion MB ma'lumotlarni <b>jadvallar</b> ko'rinishida saqlaydi: satrlar — <b>yozuvlar</b>, ustunlar — <b>maydonlar</b>.</p><p>Har bir yozuvni yagona aniqlovchi maydon <b>birlamchi kalit</b> deyiladi. Ma'lumotlarni so'rash uchun <b>SQL</b> tili ishlatiladi.</p>`,
    tests: [
      Q("Relyatsion MB ma'lumotlarni qanday saqlaydi?", ["Jadvallarda", "Rasmlarda", "Daraxt ko'rinishida", 'Audio fayllarda'], 0),
      Q('Jadvaldagi ustun nima deb ataladi?', ['Yozuv', 'Maydon', 'Kalit', 'Hisobot'], 1),
      Q('Yozuvni yagona aniqlovchi maydon?', ['Indeks', 'Formula', 'Birlamchi kalit', 'Filtr'], 2),
      Q("Ma'lumotlarni so'rash tili?", ['HTML', 'CSS', 'Python', 'SQL'], 3)
    ],
    quiz: []
  },
  {
    grade: 11, num: 1, quarter: 1, title: 'Kompyuter tarmoqlari va Internet', type: 'Oddiy dars', test_time: 0,
    summary: 'LAN, WAN, IP-manzil, protokollar.',
    lecture_html: `<h2>Kompyuter tarmog'i</h2><p><b>Kompyuter tarmog'i</b> — ma'lumot almashish uchun o'zaro bog'langan qurilmalar majmui.</p><ul><li><b>LAN</b> — lokal tarmoq.</li><li><b>MAN</b> — shahar tarmog'i.</li><li><b>WAN</b> — global tarmoq (Internet).</li></ul><p>Qurilma tarmoqda <b>IP-manzil</b> orqali aniqlanadi; veb-sahifalar <b>HTTP/HTTPS</b> orqali uzatiladi.</p>`,
    tests: [
      Q('LAN qanday tarmoq?', ['Global', 'Lokal', "Shahar tarmog'i", "Sun'iy yo'ldosh"], 1),
      Q('IP-manzil vazifasi?', ['Qurilmani tarmoqda aniqlash', 'Faylni siqish', 'Virusdan himoya', 'Ekranni sozlash'], 0),
      Q('Veb-sahifalar qaysi protokol orqali uzatiladi?', ['FTP', 'SMTP', 'HTTP/HTTPS', 'POP3'], 2)
    ],
    quiz: [Q('Wi-Fi qanday aloqa?', ['Simli', 'Simsiz', 'Optik', 'Telefon liniyasi'], 1)]
  }
];

function insertTopic(t) {
  const now = Date.now();
  const id = Number(run(`INSERT INTO topics(grade,num,quarter,title,type,summary,lecture_html,test_time,shuffle,show_answers,published,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,1,1,1,?,?)`, t.grade, t.num, t.quarter, t.title, t.type, t.summary || '', t.lecture_html || '', t.test_time || 0, now, now).lastInsertRowid);
  const ins = (kind, list) => list.forEach((q, i) => run('INSERT INTO questions(topic_id,kind,position,text,options,answer) VALUES(?,?,?,?,?,?)', id, kind, i, q.text, JSON.stringify(q.options), q.answer));
  ins('test', t.tests || []); ins('quiz', t.quiz || []);
  return id;
}

/** Creates demo classes, topics, an announcement and one demo student. Must run inside a transaction. */
function seedDemo(authorId) {
  const now = Date.now();
  const cls = id => one('SELECT id FROM classes WHERE grade=? AND letter=?', ...id) || { id: Number(run('INSERT INTO classes(grade,letter) VALUES(?,?)', ...id).lastInsertRowid) };
  const c10 = cls([10, 'A']); cls([11, 'B']);
  DEMO.forEach(insertTopic);
  run('INSERT INTO announcements(author_id,target,text,pinned,created_at) VALUES(?,?,?,1,?)', authorId, 'all',
    "Portalga xush kelibsiz! 🎉 Har bir darsni bosqichma-bosqich o'ting: ma'ruza → taqdimot → video → viktorina → test.", now);
  let login = 'demo10a', i = 2;
  while (one('SELECT 1 FROM users WHERE login = ?', login)) login = 'demo10a' + i++;
  const password = generatePassword();
  const studentId = Number(run('INSERT INTO users(role,name,login,pass_hash,class_id,created_at) VALUES(?,?,?,?,?,?)', 'student', "Sinov O'quvchi", login, '!', c10.id, now).lastInsertRowid);
  return { login, password, studentId };
}

module.exports = { seedDemo, insertTopic };
