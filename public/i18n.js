// [Kiswahili, English]
const T = {
  dashboard:['Dashibodi','Dashboard'],pos:['Uza (POS)','Sell (POS)'],sales:['Mauzo','Sales'],orders:['Oda / Proforma','Orders / Proforma'],
  products:['Bidhaa na Stock','Products & Stock'],purchases:['Manunuzi','Purchases'],movements:['Mienendo ya Stock','Stock Movements'],
  customers:['Wateja','Customers'],suppliers:['Wasambazaji','Suppliers'],expenses:['Matumizi','Expenses'],reports:['Ripoti','Reports'],
  calculator:['Kikokotoo cha Mbao','Timber Calculator'],users:['Watumiaji','Users'],audit:['Kumbukumbu','Audit Log'],settings:['Mipangilio','Settings'],account:['Akaunti Yangu','My Account'],
  owner:['Mmiliki Mkuu','Owner'],manager:['Meneja','Manager'],staff:['Mfanyakazi','Staff'],
  login:['Ingia','Sign in'],logout:['Toka','Sign out'],setup:['Anzisha Mfumo','Set up system'],setupKey:['Setup key','Setup key'],
  username:['Jina la mtumiaji','Username'],password:['Nenosiri (herufi 8+)','Password (8+ characters)'],current:['Nenosiri la sasa','Current password'],next:['Nenosiri jipya','New password'],
  business:['Jina la biashara','Business name'],name:['Jina','Name'],phone:['Simu','Phone'],address:['Anwani','Address'],tin:['TIN','TIN'],
  vatRate:['VAT % (0 kama hujasajiliwa)','VAT % (0 if not registered)'],staffMaxDiscount:['Punguzo la juu la mfanyakazi %','Max staff discount %'],
  species:['Aina ya mti','Species'],grade:['Daraja','Grade'],thickness:['Unene (inchi)','Thickness (in)'],width:['Upana (inchi)','Width (in)'],length:['Urefu (futi)','Length (ft)'],
  treated:['Imetibiwa (dawa)','Treated'],retail:['Reja reja','Retail'],wholesale:['Jumla','Wholesale'],wholesaleMin:['Idadi ya chini ya jumla','Wholesale min qty'],
  cost:['Gharama (kwa ubao)','Cost (per piece)'],reorder:['Kiwango cha tahadhari','Reorder level'],stock:['Stock (mbao)','Stock (pieces)'],openingStock:['Stock ya kuanzia','Opening stock'],
  product:['Bidhaa','Product'],qty:['Idadi','Qty'],price:['Bei','Price'],total:['Jumla kuu','Total'],amount:['Kiasi','Amount'],subtotal:['Jumla ndogo','Subtotal'],
  discount:['Punguzo (TSh)','Discount (TSh)'],transport:['Usafiri (TSh)','Transport (TSh)'],vat:['VAT iliyomo','VAT included'],paid:['Alicholipa','Paid'],due:['Deni','Balance due'],
  method:['Njia ya malipo','Payment method'],cash:['Taslimu','Cash'],mobile:['Simu (M-Pesa n.k.)','Mobile money'],bank:['Benki','Bank'],credit:['Mkopo','Credit'],
  saleType:['Aina ya mauzo','Sale type'],customer:['Mteja','Customer'],walkin:['Mteja wa kawaida','Walk-in customer'],customerName:['Jina la mteja','Customer name'],
  delivery:['Inahitaji kupelekwa','Needs delivery'],pending:['Haijapelekwa','Pending'],delivered:['Imepelekwa','Delivered'],markDelivered:['Weka imepelekwa','Mark delivered'],
  cart:['Kikapu','Cart'],emptyCart:['Bonyeza bidhaa kuiongeza.','Tap a product to add it.'],completeSale:['Kamilisha mauzo','Complete sale'],saveProforma:['Hifadhi proforma','Save proforma'],
  search:['Tafuta...','Search...'],add:['Ongeza','Add'],edit:['Hariri','Edit'],save:['Hifadhi','Save'],cancel:['Ghairi','Cancel'],close:['Funga','Close'],print:['Chapisha','Print'],view:['Angalia','View'],
  archive:['Ficha','Archive'],restore:['Rudisha','Restore'],remove:['Futa','Delete'],void:['Batilisha','Void'],reason:['Sababu','Reason'],confirm:['Una uhakika?','Are you sure?'],
  toSale:['Uza oda hii','Convert to sale'],open:['Wazi','Open'],sold:['Imeuzwa','Sold'],cancelled:['Imeghairiwa','Cancelled'],completed:['Imekamilika','Completed'],
  receive:['Pokea mzigo','Receive stock'],adjust:['Rekebisha stock','Adjust stock'],adjustQty:['Idadi (+ ongeza, - punguza)','Qty (+ add, - remove)'],unitCost:['Gharama kwa ubao','Unit cost'],
  addLine:['Ongeza mstari','Add line'],permit:['Namba ya kibali / TP','Transit permit no.'],supplier:['Msambazaji','Supplier'],none:['— Hakuna —','— None —'],
  type:['Aina','Type'],creditLimit:['Kikomo cha mkopo','Credit limit'],balance:['Deni','Balance'],pay:['Pokea / Lipa','Record payment'],
  category:['Kundi','Category'],note:['Maelezo','Note'],transportCat:['Usafiri','Transport'],wages:['Mishahara','Wages'],rent:['Kodi ya pango','Rent'],power:['Umeme / Mafuta','Power / Fuel'],
  sawing:['Kupasua / Kuranda','Sawing / Planing'],treatment:['Dawa ya mbao','Treatment'],fees:['Ushuru na vibali','Levies & permits'],other:['Mengineyo','Other'],
  date:['Tarehe','Date'],time:['Muda','Time'],by:['Na','By'],number:['Namba','No.'],status:['Hali','Status'],action:['Tendo','Action'],role:['Cheo','Role'],active:['Hai','Active'],disabled:['Amezuiwa','Disabled'],
  disable:['Zuia','Disable'],enable:['Ruhusu','Enable'],newPassword:['Nenosiri jipya (acha wazi kama hubadili)','New password (blank to keep)'],
  from:['Kuanzia','From'],to:['Hadi','To'],filter:['Chuja','Filter'],csv:['Pakua CSV','Download CSV'],backup:['Pakua backup','Download backup'],
  todaySales:['Mauzo ya leo','Sales today'],todayCount:['Risiti za leo','Receipts today'],todayProfit:['Faida ghafi ya leo','Gross profit today'],stockValue:['Thamani ya stock','Stock value'],
  debts:['Madeni ya wateja','Customer debts'],pendingDeliveries:['Zinasubiri kupelekwa','Pending deliveries'],week:['Mauzo ya siku 7','Last 7 days'],lowStock:['Stock inayoisha','Low stock'],
  revenue:['Mapato (bila VAT)','Revenue (ex VAT)'],cogs:['Gharama ya bidhaa','Cost of goods'],gross:['Faida ghafi','Gross profit'],net:['Faida halisi','Net profit'],count:['Idadi ya mauzo','Sales count'],
  byType:['Jumla vs Reja reja','Wholesale vs Retail'],byMethod:['Kwa njia ya malipo','By payment method'],byStaff:['Kwa mfanyakazi','By staff'],byProduct:['Kwa bidhaa','By product'],byExpense:['Matumizi kwa kundi','Expenses by category'],
  debtors:['Wanaotudai... tunaowadai','Debtors (owe us)'],creditors:['Tunaowadaiwa','Creditors (we owe)'],
  boardFeet:['Board feet','Board feet'],cubic:['Mita za ujazo (m³)','Cubic metres (m³)'],pieces:['Idadi ya mbao','Pieces'],pricePerFoot:['Bei kwa futi (hiari)','Price per foot (optional)'],estimate:['Makadirio ya bei','Price estimate'],
  nothing:['Hakuna taarifa bado.','Nothing here yet.'],saved:['Imehifadhiwa','Saved'],thanks:['Asante, karibu tena!','Thank you, come again!'],receipt:['Risiti','Receipt'],proforma:['Proforma Invoice','Proforma Invoice'],voided:['IMEBATILISHWA','VOID'],
  // makosa
  e_required:['Jaza sehemu zote muhimu','Fill in all required fields'],e_badNumber:['Namba si sahihi','Invalid number'],e_badValue:['Taarifa si sahihi','Invalid value'],e_badItems:['Weka bidhaa (zisizidi 40)','Add items (max 40)'],
  e_noStock:['Stock haitoshi','Not enough stock'],e_belowWholesaleMin:['Idadi haijafikia kiwango cha jumla','Below wholesale minimum quantity'],e_discountTooHigh:['Punguzo limezidi ruhusa yako','Discount exceeds your limit'],
  e_creditNeedsCustomer:['Mkopo unahitaji mteja aliyesajiliwa','Credit needs a registered customer'],e_creditLimit:['Amezidi kikomo cha mkopo','Credit limit exceeded'],e_creditNeedsSupplier:['Chagua msambazaji kwa deni','Choose a supplier for unpaid amount'],
  e_duplicateItem:['Bidhaa imejirudia','Duplicate product'],e_overPayment:['Malipo yamezidi deni','Payment exceeds balance'],e_badLogin:['Jina au nenosiri si sahihi','Wrong username or password'],e_locked:['Akaunti imefungwa kwa dakika 5','Account locked for 5 minutes'],
  e_badUsername:['Username: herufi 3-20 (a-z, 0-9, _)','Username: 3-20 characters (a-z, 0-9, _)'],e_weakPassword:['Nenosiri liwe herufi 8 au zaidi','Password must be 8+ characters'],e_userExists:['Username ipo tayari','Username already taken'],
  e_badSetupKey:['Setup key si sahihi','Wrong setup key'],e_alreadySetup:['Mfumo umeshaanzishwa','Already set up'],e_badPassword:['Nenosiri la sasa si sahihi','Current password is wrong'],
  e_forbidden:['Huna ruhusa','Not allowed'],e_notFound:['Haijapatikana','Not found'],e_loginRequired:['Tafadhali ingia tena','Please sign in again'],e_server:['Hitilafu ya mfumo, jaribu tena','Server error, try again'],
};
T.debtors = ['Wateja wanaodaiwa','Debtors (owe us)'];
T.creditors = ['Tunaowadaiwa (wasambazaji)','Creditors (we owe)'];

const pref = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
export const setPref = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
export let lang = pref('lang') === 'en' ? 'en' : 'sw';
export let theme = pref('theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
export const toggleLang = () => { lang = lang === 'sw' ? 'en' : 'sw'; setPref('lang', lang); };
export const toggleTheme = () => { theme = theme === 'dark' ? 'light' : 'dark'; setPref('theme', theme); };
export const t = (k) => T[k]?.[lang === 'sw' ? 0 : 1] ?? k;
