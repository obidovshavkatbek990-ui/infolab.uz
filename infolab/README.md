# InfoLab — Informatika va AT o'quv portali

5–11-sinflar uchun to'liq ishlaydigan o'quv platformasi. O'qituvchi darslar, testlar va sinflarni boshqaradi. O'quvchilar o'z login-paroli bilan istalgan qurilmadan kiradi. Barcha ma'lumotlar bitta serverda saqlanadi.

**Texnologiyalar:** Node.js 22 (Express 5) · SQLite (Node'ning ichki `node:sqlite` moduli) · HTML, CSS, JavaScript (freymvorksiz, ES-modullar).

---

## Tez ishga tushirish (o'z kompyuteringizda)

1. [Node.js](https://nodejs.org) ning **22.13 yoki undan yangi** versiyasini o'rnating.
2. Papkada terminal oching va quyidagilarni bajaring:
   ```bash
   npm install
   npm start
   ```
3. Brauzerda `http://localhost:3000` manzilini oching.
4. Birinchi ochilishda **«Portalni ishga tushiramiz»** oynasi chiqadi. U yerda maktab nomini, ismingizni, login va parolingizni kiriting — bu administrator hisobi bo'ladi.
   «Namunaviy darslar» belgisini qoldirsangiz, namunaviy darslar, 10-A va 11-B sinflari hamda sinov o'quvchisi yaratiladi. Sinov o'quvchisining login va paroli ekranda ko'rsatiladi.

Bir xil Wi-Fi tarmog'idagi o'quvchilar kompyuteringizning IP manzili orqali kira oladi (masalan, `http://192.168.1.15:3000`).

## Testlar

```bash
npm test
```
23 ta avtomatik test xavfsizlik va asosiy jarayonlarni tekshiradi: CSRF, rollar, javoblar sizib chiqmasligi, taymer, qayta topshirish, fayl yuklash, parolni buzishga urinishlarni cheklash.

---

## Imkoniyatlar

### O'quvchi
- **Bosh sahifa:** daraja va XP, kunlik faollik seriyasi 🔥, sinfdagi o'rin, «keyingi qadam», yaqinlashayotgan muddatlar, e'lonlar, yutuqlar.
- **O'quv yo'li:** choraklar bo'yicha darslar xaritasi, har bir dars holati (yangi / jarayonda / topshirilgan).
- **Dars sahifasi** — 5 bosqich: Ma'ruza → Taqdimot → Video → Viktorina → Test. Har bir material «O'rgandim» deb belgilanadi (+5 XP).
- **Viktorina o'yini:** har bir savolga 20 soniya, tez javob uchun qo'shimcha ball, seriya va rekord. Javoblar serverda tekshiriladi.
- **Imtihon rejimi:** to'liq ekran, savollar xaritasi, «keyin qaytish» belgisi va klaviatura bilan boshqarish (A–D, ←/→).
  Javoblar avtomatik saqlanadi. Sahifa yopilib qolsa ham test davom ettiriladi. Taymer server vaqti bo'yicha ishlaydi.
- **Natija va javoblar tahlili** (o'qituvchi ruxsat bergan bo'lsa, to'g'ri javoblar ham ko'rsatiladi).
- **Natijalar dinamikasi**, **sinf reytingi** (podium), **profil va 7 ta yutuq**, parolni o'zgartirish.

### O'qituvchi
- **Panel:** 14 kunlik faollik grafigi, sinflar bo'yicha o'rtacha baho, eng qiyin mavzular, e'tibor talab qiladigan darslar.
- **Kurs konstruktori:** har bir sinf uchun choraklar doskasi. Darslarni sudrab boshqa chorakka ko'chirish, yashirish yoki ochish, nusxa olish mumkin.
- **Dars muharriri:**
  - Materiallar uchun Google Drive yoki YouTube havolasi, yoki serverga fayl yuklash (PDF, MP4, rasm).
  - **Word (.docx) importi:** tayyor testlar avtomatik aniqlanadi (`1. Savol / A) … / Javob: B`, `*B`, `+/−` va **HEMIS `++++ / ====`** formatlari). Tayyor test topilmasa, ma'ruza matnidan savollar tuziladi va matn darsga joylanadi.
  - Savollarni matn ko'rinishida nusxalab joylash, ularni qo'lda tahrirlash va tartibini o'zgartirish.
  - Test sozlamalari: vaqt chegarasi, topshirish muddati, savollarni aralashtirish, to'g'ri javoblarni ko'rsatish.
  - Saqlanmagan o'zgarishlar bo'lsa, sahifadan chiqishda ogohlantiradi.
- **Test tahlili:** har bir savol necha foiz to'g'ri yechilgani va qaysi variant qancha tanlangani — eng qiyin savollar tepada turadi.
- **Sinflar:**
  - O'quvchini bittalab yoki ro'yxatdan ommaviy qo'shish. Login va parollar avtomatik yaratiladi va kartochka qilib chop etiladi.
  - Parolni tiklash, bloklash (o'quvchi darhol tizimdan chiqariladi), boshqa sinfga o'tkazish.
- **Jurnal:** «o'quvchi × dars» jadvali, filtrlar, javoblarni ko'rish, qayta topshirishga ruxsat, Excel (CSV) eksport.
- **E'lonlar:** hammaga, parallel sinflarga yoki bitta sinfga yuboriladi, muhimlarini tepaga mahkamlash mumkin.
- **Sozlamalar (admin):** maktab nomi, qo'shimcha o'qituvchilar, darslarni .json eksport/import qilish (eski bir faylli portal fayllari ham qabul qilinadi).

---

## Xavfsizlik

| Xavf | Himoya |
|---|---|
| Parollarning o'g'irlanishi | bcrypt hash. O'quvchi paroli faqat yaratilganda bir marta ko'rsatiladi |
| Parolni tanlab buzish | Login urinishlari cheklangan (IP va login bo'yicha), vaqt bo'yicha teng javob |
| Sessiyani o'g'irlash | Tasodifiy 256-bitli token, `HttpOnly` + `SameSite` cookie, bazada faqat hash saqlanadi, 7 kunda tugaydi |
| CSRF | Har bir so'rovda maxsus token tekshiriladi + faqat JSON qabul qilinadi |
| XSS | Barcha matnlar ekranlanadi, ma'ruza HTML'i ruxsat etilgan teglar ro'yxati bo'yicha tozalanadi, qat'iy CSP (inline skript yo'q) |
| Javoblarni ko'chirib olish | To'g'ri javoblar o'quvchi brauzeriga **umuman yuborilmaydi** — baho serverda hisoblanadi |
| Vaqtni aldash | Taymer serverda. Vaqt tugagach, faqat o'z vaqtida saqlangan javoblar hisoblanadi |
| Boshqa birovning ma'lumotiga kirish | Har bir so'rovda rol va egalik tekshiriladi |
| Zararli fayl yuklash | Fayl turi birinchi baytlari bo'yicha tekshiriladi (faqat PDF/MP4/WEBM/MP3/PNG/JPG/WEBP). Fayllarni faqat tizimga kirganlar ko'radi |
| SQL injection | Faqat parametrlangan so'rovlar |
| Begona admin yaratishi | `SETUP_TOKEN` o'rnatilsa, birinchi admin hisobini faqat kodni biladigan kishi yaratadi |

---

## Internetga joylash (deploy)

Saytga doimiy disk kerak, chunki ma'lumotlar bazasi va fayllar `DATA_DIR` papkasida saqlanadi.

**Render.com** (loyihada tayyor `render.yaml` bor):
1. Loyihani GitHub'ga yuklang.
2. Render'da **New → Blueprint** ni tanlang, repozitoriyni ulang va **Apply** ni bosing. Starter tarifdagi xizmat va 1 GB doimiy disk avtomatik yaratiladi.
3. **Environment** bo'limidan `SETUP_TOKEN` qiymatini nusxalab oling — birinchi admin hisobini yaratishda so'raladi.

> Render'ning bepul tarifida disk saqlanmaydi: server qayta ishga tushganda yoki 15 daqiqa so'rovsiz qolib uxlaganda baza o'chib ketadi. Shu sababli Starter tarif kerak.

**Docker:**
```bash
docker build -t infolab .
docker run -d -p 3000:3000 -v infolab-data:/data -e SETUP_TOKEN=maxfiy-kod infolab
```

**Zaxira nusxa:** `data/` papkasini (yoki Docker volume'ni) muntazam nusxalab turing — barcha ma'lumotlar shu yerda.

Barcha sozlamalar ro'yxati `.env.example` faylida.

## Papkalar tuzilishi

```
server.js              — server, xavfsizlik sarlavhalari, xatolarni qayta ishlash
src/db.js              — SQLite sxemasi
src/security.js        — sessiya, CSRF, parollar, so'rovlar chegarasi
src/attempts.js        — test: savollarni qotirish, baholash, taymer
src/questions.js       — Word o'qish, test formatlarini aniqlash, savol generatori
src/stats.js           — XP, daraja, seriya, yutuqlar, reyting
src/routes/            — auth, student, teacher, files API
public/                — interfeys (index.html, css, js)
test/api.test.js       — avtomatik testlar
```
