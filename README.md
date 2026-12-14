# Goo Galaxy: aapka pehla YouTube Playables game

Space theme wala color-sort puzzle. Kaanch ke pod par tap karo, phir doosre pod par tap karke goo wahan daalo.
Goo sirf same color ke upar ya khaali pod mein ja sakti hai. Har pod mein ek hi rang hone par level jeet jaate ho.

**Online khelo:** https://rrkj0041.github.io/goo-galaxy/

Naam, rang aur background badalne ke liye `goo-galaxy/game.js` mein `GAME_NAME`, `COLORS` aur `THEME` dekho.
## Files

| File | Kya karti hai |
|---|---|
| `goo-galaxy/index.html` | Game ka entry point. YouTube SDK sabse pehle load hota hai |
| `goo-galaxy/sdk.js` | YouTube Playables SDK ka wrapper (save, ads, pause, audio, language) |
| `goo-galaxy/puzzle.js` | Game ke rules aur level generator (har level solve hone ki guarantee) |
| `goo-galaxy/game.js` | Drawing, touch, sound, buttons, win screen |
| `goo-galaxy/style.css` | Page style |
| `tools/test-levels.js` | Check karta hai ki levels solve hote hain (zip mein nahi jaata) |
| `dist/goo-galaxy.zip` | Developer Portal par upload karne wala zip |

## Local chalana

```powershell
python -m http.server 8765
```

Phir browser mein kholo: http://localhost:8765/goo-galaxy/

Testing shortcuts (sirf local par chalte hain, YouTube par ignore ho jaate hain):
- `?level=22`: seedha level 22 khulega
- `?lang=hi`: Hindi text

Local par ads ki jagah ek "fake ad" box dikhta hai, aur save sirf memory mein rehta hai.

## Levels test karna

```powershell
node tools/test-levels.js 100
```

## YouTube ke kaunse rules already pure hain

- [x] SDK sabse pehle load hota hai
- [x] Loading screen par `firstFrameReady()`, game khelne layak hone par `gameReady()`
- [x] Progress sirf YouTube cloud save (`saveData`) mein. localStorage use nahi hota
- [x] Save karne se pehle `loadData()` ka intezaar
- [x] Puraana save data crash nahi karta (version field + safe parsing)
- [x] YouTube mute follow karta hai. Game mein alag mute button nahi hai
- [x] `onPause` par game loop, sound aur input sab ruk jaate hain. `onResume` par wapas
- [x] Best score `sendScore()` se bheja jaata hai aur save wale best se match karta hai
- [x] Interstitial ad har 2 level ke baad
- [x] Rewarded ads: "+ Jar" (ek extra khaali jar) aur undo khatam hone par "+5 undo"
- [x] English + Hindi (`getLanguage()`)
- [x] Color-blind players ke liye har rang par ek alag symbol
- [x] Bundle bahut chhota (~11 KB zip), relative paths, simple file names

## Aapko abhi kya karna hai

1. **Game ko apna banao:** naam, rang (`COLORS` in `game.js`), background, sounds.
   Mushkil kitni tez badhe ye `colorsForLevel()` in `puzzle.js` mein badlo.
2. **Phone par khelke dekho:** same Wi-Fi par phone se `http://<aapke-PC-ka-IP>:8765/goo-galaxy/` kholo.
   (Server ko `--bind 0.0.0.0` ke saath chalana padega.)
3. **Thumbnails banao:** Developer Portal har aspect ratio ka thumbnail maangta hai (design requirements dekho).
4. **Publish karo:** YouTube ka interest form bharo, ya Mediacube/Playgama jaise publisher ke through.
   `dist/goo-galaxy.zip` upload karo, entry point `index.html` chuno.
5. **Upload se pehle:** Playables Test Suite chalao aur IARC age rating lo (Portal ke andar free hai).

## Thumbnails

`thumbnails/` folder mein 5 size ke PNG hain: 16:9 (1920x1080), 9:16 (1080x1920), 1:1 (1080x1080),
4:3 (1440x1080) aur 3:4 (1080x1440). YouTube ke rule ke hisaab se inpar koi text ya logo nahi hai.
Portal jo ratio maange, wahi file upload karo.

Design badalna ho to `tools/thumbnail.html` edit karo, phir server chala ke dobara banao:

```powershell
.\tools\make-thumbnails.ps1
```

## Naya zip banana (code badalne ke baad)

```powershell
Compress-Archive -Path goo-galaxy\* -DestinationPath dist\goo-galaxy.zip -Force
```
