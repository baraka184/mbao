# Mbao Manager
Mfumo wa biashara ya mbao (jumla na reja reja). Node.js + HTML/CSS/JS. Kiswahili/English, dark/light.

## Panels
| Cheo | Anachoweza |
|---|---|
| Mmiliki Mkuu | Kila kitu + watumiaji, mipangilio, audit log, backup |
| Meneja | Bidhaa, stock, manunuzi, wasambazaji, matumizi, ripoti, kubatilisha mauzo |
| Mfanyakazi | POS, proforma, wateja, mauzo yake, kikokotoo (haoni gharama wala faida) |

## 1. Jaribu kwenye kompyuta yako (Node 20+)
    npm install
    npm start          # http://localhost:3000
    npm test
Mara ya kwanza utaunda akaunti ya Mmiliki. Data ya local iko `data/db.json`.

## 2. Weka Appwrite Cloud
1. Fungua project kwenye cloud.appwrite.io. Chukua **Project ID** na **API Endpoint** (Settings).
2. Tengeneza **API key** ya muda yenye ruhusa zote za Databases (database, tables, columns, indexes).
3. Unda database na table (mara moja tu):

   Linux/Mac:

       APPWRITE_ENDPOINT=https://<REGION>.cloud.appwrite.io/v1 APPWRITE_PROJECT_ID=<id> APPWRITE_API_KEY=<key> npm run setup:appwrite

   Windows PowerShell:

       $env:APPWRITE_ENDPOINT="https://<REGION>.cloud.appwrite.io/v1"; $env:APPWRITE_PROJECT_ID="<id>"; $env:APPWRITE_API_KEY="<key>"; npm run setup:appwrite

   Ukimaliza, futa hiyo API key.
4. **Functions → Create function**: runtime **Node.js 22**, entrypoint `src/main.js`, build command `npm install`.
5. Settings za function:
   - **Execute access**: `Any` (app ina login yake)
   - **Scopes**: rows.read, rows.write (transactions zinazitumia)
   - **Timeout**: 60 sekunde
   - **Variables**: `SESSION_SECRET` (herufi 32+ za nasibu), `SETUP_KEY` (neno lako la siri). Zalisha secret: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
6. **Create deployment → Manual**, pakia `code.tar.gz`:

       tar --exclude=node_modules --exclude=data --exclude=code.tar.gz -czf code.tar.gz .

   Weka "Activate deployment after build". (Au unganisha GitHub repo.)
7. **Domains** ya function: fungua link yake, weka Setup key, unda Mmiliki Mkuu. Fanya hivi mara moja baada ya deploy.

## Mipaka ya kujua
- Bei, stock na ruhusa vinakaguliwa na server.
- Hadi bidhaa 40 kwa risiti moja (free plan inaruhusu operations 100 kwa transaction).
- Uandishi unapita mmoja mmoja; unafaa duka dogo/la kati. Ripoti zinasoma rekodi zote za kipindi, hivyo data ikiwa kubwa sana zitapungua kasi.
- VAT inahesabiwa kama imo ndani ya bei. Risiti **si** risiti ya TRA EFD/VFD.
- Hakuna offline mode wala matawi mengi.
- Backup ya JSON ni ya kuhifadhi nakala; haina kitufe cha restore.
