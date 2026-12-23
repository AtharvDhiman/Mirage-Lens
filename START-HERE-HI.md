# Mirage Lens kaise chalayein

[Mirage Lens kholiye](https://atharvdhiman.github.io/Mirage-Lens/). Homepage par seedha screenshot reader khulta hai. Aap [Lens ka direct link](https://atharvdhiman.github.io/Mirage-Lens/#/lens) bhi share kar sakte hain. Ismein aap Flash aur Harbor ke kalpanik scorecard ka hisaab simulator se mila sakte hain. Website chalane ke liye launcher, wallet, API key ya payment ki zaroorat nahi hai.

## Apni screenshot

1. **Choose image** se PNG ya JPEG chuniye. Aap screenshot seedha paste ya drag bhi kar sakte hain. File 4 MiB aur tasveer 8 megapixels tak ho sakti hai. Pehle personal details aur keys hata dijiye.
2. Tesseract.js 7 aapke browser mein English text apne aap padhta hai. Flash ya Harbor scorecard par Lens strategy, followers, plus ya minus ke saath rakam aur kitne orders poore hue, ye bharne ki koshish karta hai. Doosri tasveeron mein jo text aur numbers milte hain, unka saar dikhta hai.
3. Agar scorecard ki jagah sirf text dikhe toh **Review as a scorecard** dabaiye. Tasveer se har value milaiye. Galti sudhariye aur jo saaf na dikhe use khaali chhodiye. Checkbox dikhe toh review confirm kijiye. Phir **Compare with replay** dabaiye. Simulator aapke check kiye hue aankdon ka istemaal karega.

WebGPU support ho toh **VisionPsy2** kholkar **Run VisionPsy2 on this device** bhi daba sakte hain. Pehli baar Hugging Face se lagbhag 810 MB ka model aur site se 28 MB ki files download hoti hain. Nayi reading purane edits hata deti hai. Dono tareekon mein tasveer aapke device par hi padhi jaati hai. Sirf English text padhne ke liye itna bada download zaroori nahi hai.

## Ek minute mein demo

1. **Flipped sign** chuniye. Scorecard par +$2.00 likha hai. **Raw answer** mein dekhiye ki VisionPsy2 ne kya padha tha.
2. Sign aur counts ko image se milaiye. Phir **Compare with replay** dabaiye. 100 followers par Flash ka hisaab −$2.00 hai. **Figures differ** mein dono amounts ka farq dikhega.
3. **Hidden net** chuniye. Khaali amount ko khaali chhodiye. Compare karne par **Incomplete reading** dikhega. Simulator ke jawab se khaali field mat bhariye.
4. **Blurred receipt** ya **Cropped amount** par **Enlarge image** se digits dekhiye. Jo hissa saaf nahi dikh raha use khaali rakhiye. Quality warning aaye toh review ke baad hi checkbox tick kijiye.
5. **Download report** se printable HTML file save kijiye. Ismein reading, aapke edits aur comparison dekh sakte hain. **Open this comparison** se poora replay khulega.

Ye comparison sirf simulation ka hisaab check karta hai. Isse screenshot ka asli hona saabit nahi hota.

## Offline aur desktop ke vikalp

- **Offline file** mein saat scorecard aur unke liye desktop VisionPsy2 ke pehle se save kiye gaye jawab hain. `dist/Mirage.html` mein nayi tasveer ke liye values khud bhariye.
- **Local AI** ke liye pehli baar [VisionPsy2 setup](tools/vision/README.md) mein model download tak ke steps poore kijiye. Server shuru karne ke liye Windows par `Start-Lens.cmd` double-click kijiye. [Local Lens](http://127.0.0.1:4189/#/lens) mein **Choose image** aur phir **Read image** dabaiye. Model isi computer par chalega. Pehli reading mein thoda waqt lag sakta hai. Server band karne ke liye terminal mein Ctrl+C dabaiye.

Sirf aisi tasveerein use kijiye jinhe share karne ka haq aapke paas hai. Browser OCR ki report mein poora text save nahi hota. VisionPsy2 ki report share karne se pehle model ka jawab padh lijiye.

## Windows par website ka build

[Mirage-Lens ka source code](https://github.com/AtharvDhiman/Mirage-Lens/tree/codex/visionpsy) `codex/visionpsy` branch mein hai. PowerShell mein usi project ka folder kholiye. Agar folder doosri jagah hai toh neeche uska path likhiye. Build ko Node 22.19.0 aur npm 11.6.2 ke saath test kiya gaya hai. Pehli baar packages install karne ke liye internet chahiye.

```powershell
Set-Location -LiteralPath 'D:\Mirage-Lens'
npm.cmd ci
npm.cmd run build
npm.cmd run demo
```

[Local demo](http://127.0.0.1:5173/) kholiye. Agar terminal doosra port dikhaye toh wahi use kijiye. Offline demo ke liye `dist/Mirage.html` double-click kijiye. [Website publish karne ke steps](docs/DEPLOY.md) mein `codex/pages` branch aur live site ki jaanch ka tareeka diya hai.

## DoraHacks ki taiyari

[DoraHacks ke submission notes](submission/DORAHACKS.md) mein event ki details, demo ke steps aur pehle se bane kaam ka zikr hai.

## Story aur dashboard

Lens se [Story](https://atharvdhiman.github.io/Mirage-Lens/#/mirage) ya seedha [Compare](https://atharvdhiman.github.io/Mirage-Lens/#/compare) kholiye. Story mein scroll karte waqt aankdon par click karne se Compare mein utne hi followers ka hisaab khulega.

1. **The signal** mein ek follower se shuru kijiye. **Menu → Compare** se seedha Compare khulta hai.
2. **Order book** mein daayein ya baayein drag karke price levels ghumaiye. Flash ke pehle aath log $100 par kharidte hain. Agle baarah ko $101 dene padte hain.
3. **Crossover** mein 12 followers par Harbor aage nikalta hai. **Replay rank 9** se pehle nau logon ka hisaab dekhiye. Flash mein pehla nuksaan nauve follower ko hua.
4. **The crowd** mein 100 mein se sirf 20 Flash orders poore hote hain. **Compare all 100** ya aakhir mein **Open replay** se sabhi 100 ka result dekhiye.

Browser saare scenes khud banata hai. WebGL 2 na chale toh Canvas 2D mein wahi kahani dikhegi. Awaaz sunne ke liye sound button dabaiye.

**Menu → Casebook** se kitab khulegi. Motion chalu ho toh chart par lens ghumaiye ya phone par ungli se kheechiye. Followers ki ginti badalne par chart ke neeche ka hisaab bhi badlega. Saath ka gol diagram orders dikhata hai. Motion band ho toh **Open replay** mein ginti badal kar hisaab dekhiye. Page palatne ke liye arrow keys ya case number use kijiye. Phone par kitab ke bahar swipe kijiye.

Casebook ka **Open replay** button har case ko uski shuruati ginti par kholta hai. Case 07 mein ek follower se shuru kijiye. Case 08 mein 100 mein se sirf 20 log cap ke andar kharid paate hain. Case 09 mein 20 log kharidte hain, par sirf 15 bech paate hain. Compare mein **Casebook** se usi case par laut sakte hain.

Dashboard par tabs badalne se ribbons ka shape badlega. Mouse se viewing angle badal sakte hain. **Pause motion** se animation ruk jayegi. Doosra tab kholne par bhi yeh setting bani rahegi. **Play motion** se dobara chala sakte hain.

**Compare** mein graph aur dono strategy cards ke saath scroll kijiye. Dono boards par pehle 100 followers mein se har ek ki apni tile hai. Order fill hone par tile upar uthti hai. **Lead change · 12** dabakar dono ka result dekhiye. **Use 12 in comparison** se hi graph ka count badlega. Motion band ho toh bhi teenon buttons kaam karte hain.

**Run lab**, **Evidence**, **History** aur **Method** mein model page ke saath chalega. Neeche scroll karne se agla step dikhega, upar scroll karne se pichhla. Model ko ghumane ke liye drag kijiye. Motion band ho toh neeche diye gaye buttons se step badaliye.

- **Run lab** mein apni settings par pehle 100 tak followers ka preview dekhiye. Har taraf pehle teen price levels tak dikhte hain. Hisaab mein sabhi levels shaamil hain.
- **Evidence** mein entry aur exit ke baad file ke digest ke 32 bytes dekhiye.
- **History** mein filter lagakar har scenario ke closed trades dekhiye. **Inspect scenario** se uski details khulengi.
- **Method** mein Flash ke 100 paper orders mein se 20 fill hote hain. Aath ko faayda aur baarah ko nuksaan hota hai.
