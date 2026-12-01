// Startdaten aus PLAN.md, Abschnitt 7.
// Werden NUR beim allerersten Start der App eingespielt. Danach ändert eine
// Änderung hier nichts mehr an den gespeicherten Daten im Browser.
//
// Alle Nährwerte pro 100 g. note: "Etikett" = von der Packung, "ca." = Durchschnittswert.
// unit: optionale Portion, z. B. { name: 'Riegel', grams: 55 }, sonst null.
// barcode: Strichcode-Nummer (nur Ziffern), sonst null.
// Die id darf sich nie ändern – Rezepte und Tageseinträge verweisen darauf.

export const STARTLEBENSMITTEL = [
  // ----- 7.1 Markenprodukte -----
  { id: 'vly-high-protein', name: 'vly Erbsendrink High Protein', kcal: 43, protein: 5, carbs: 0, fat: 1.9, unit: null, note: 'Etikett', barcode: null },
  { id: 'alpro-soja-natur', name: 'Alpro Soja-Joghurtalternative Natur', kcal: 51, protein: 4, carbs: 2.3, fat: 2.3, unit: null, note: 'Etikett', barcode: null },
  { id: 'edeka-protein-wraps', name: 'Edeka Protein Wraps', kcal: 310, protein: 19, carbs: 38, fat: 7.8, unit: { name: 'Wrap', grams: 40 }, note: 'Etikett', barcode: null },
  { id: 'edeka-protein-broetchen', name: 'Edeka Protein Brötchen', kcal: 275, protein: 21, carbs: 25, fat: 8.6, unit: null, note: 'Etikett', barcode: null },
  { id: 'vetain-riegel-zimtschnecke', name: 'Vetain Crispy Proteinriegel Zimtschnecke', kcal: 390, protein: 21.8, carbs: 31, fat: 18, unit: { name: 'Riegel', grams: 55 }, note: 'Etikett', barcode: null },
  { id: 'koro-riegel-schoko-brownie', name: 'KoRo Proteinriegel Schoko Brownie', kcal: 368, protein: 24, carbs: 23, fat: 17, unit: { name: 'Riegel', grams: 55 }, note: 'ca.', barcode: null }, // KH berechnet
  { id: 'sportness-riegel-salted-caramel', name: 'Sportness Proteinriegel Salted Caramel (dm, vegan)', kcal: 377, protein: 24, carbs: 30, fat: 17, unit: { name: 'Riegel', grams: 45 }, note: 'ca.', barcode: null }, // KH geschätzt
  { id: 'dmbio-kichererbsenwaffeln', name: 'dmBio Kichererbsenwaffeln', kcal: 383, protein: 19, carbs: 61, fat: 5, unit: null, note: 'Etikett', barcode: null },
  { id: 'koro-soja-crispies-60', name: 'KoRo Soja Protein Crispies 60 %', kcal: 363, protein: 60, carbs: 26, fat: 1.8, unit: null, note: 'Etikett', barcode: null },
  { id: 'koro-soja-crispies-kakao', name: 'KoRo Soja Protein Crispies Kakao', kcal: 362, protein: 58, carbs: 28, fat: 1.9, unit: null, note: 'Etikett', barcode: null },
  { id: 'dmbio-soja-schnetzel', name: 'dmBio Soja Schnetzel (trocken)', kcal: 371, protein: 52, carbs: 16, fat: 7.6, unit: null, note: 'Etikett', barcode: null },

  // ----- 7.2 Grundzutaten -----
  { id: 'haferflocken', name: 'Haferflocken', kcal: 370, protein: 13.5, carbs: 58.7, fat: 7, unit: null, note: 'ca.', barcode: null },
  { id: 'sojaflocken', name: 'Sojaflocken', kcal: 420, protein: 37, carbs: 12, fat: 21, unit: null, note: 'ca.', barcode: null }, // unsicher, Packung prüfen
  { id: 'kakaopulver', name: 'Kakaopulver, stark entölt', kcal: 360, protein: 20, carbs: 11, fat: 11, unit: null, note: 'ca.', barcode: null },
  { id: 'kakaonibs', name: 'Kakaonibs', kcal: 600, protein: 13, carbs: 5, fat: 52, unit: null, note: 'ca.', barcode: null },
  { id: 'reis-weiss-roh', name: 'Reis weiß (roh)', kcal: 350, protein: 7, carbs: 78, fat: 0.6, unit: null, note: 'ca.', barcode: null },
  { id: 'vollkornreis-roh', name: 'Vollkornreis (roh)', kcal: 350, protein: 7.5, carbs: 72, fat: 2.7, unit: null, note: 'ca.', barcode: null },
  { id: 'quinoa-roh', name: 'Quinoa (roh)', kcal: 360, protein: 14, carbs: 58, fat: 6, unit: null, note: 'ca.', barcode: null },
  { id: 'nudeln-roh', name: 'Nudeln Hartweizen (roh)', kcal: 355, protein: 12.5, carbs: 70, fat: 1.5, unit: null, note: 'ca.', barcode: null },
  { id: 'linsennudeln-roh', name: 'Linsennudeln (roh)', kcal: 340, protein: 25, carbs: 50, fat: 2, unit: null, note: 'ca.', barcode: null },
  { id: 'rote-linsen-roh', name: 'Rote Linsen (roh)', kcal: 340, protein: 24, carbs: 50, fat: 1.5, unit: null, note: 'ca.', barcode: null },
  { id: 'kichererbsen-dose', name: 'Kichererbsen Dose (abgetropft)', kcal: 120, protein: 7, carbs: 14, fat: 2.5, unit: null, note: 'ca.', barcode: null },
  { id: 'tofu-natur', name: 'Tofu natur', kcal: 140, protein: 15, carbs: 1.5, fat: 8.5, unit: null, note: 'ca.', barcode: null },
  { id: 'raeuchertofu', name: 'Räuchertofu', kcal: 160, protein: 17, carbs: 1.5, fat: 9.5, unit: null, note: 'ca.', barcode: null },
  { id: 'seidentofu', name: 'Seidentofu', kcal: 55, protein: 5.5, carbs: 1, fat: 3, unit: null, note: 'ca.', barcode: null },
  { id: 'tempeh', name: 'Tempeh', kcal: 190, protein: 20, carbs: 8, fat: 10, unit: null, note: 'ca.', barcode: null },
  { id: 'edamame-tk', name: 'Edamame TK (geschält)', kcal: 135, protein: 12, carbs: 4, fat: 6.5, unit: null, note: 'ca.', barcode: null },
  { id: 'brokkoli', name: 'Brokkoli', kcal: 34, protein: 3.8, carbs: 2.7, fat: 0.2, unit: null, note: 'ca.', barcode: null },
  { id: 'spinat', name: 'Spinat', kcal: 23, protein: 2.9, carbs: 1.4, fat: 0.4, unit: null, note: 'ca.', barcode: null },
  { id: 'gruenkohl-tk', name: 'Grünkohl TK', kcal: 37, protein: 4.3, carbs: 2.5, fat: 0.9, unit: null, note: 'ca.', barcode: null },
  { id: 'tk-gemuesemischung', name: 'TK-Gemüsemischung', kcal: 40, protein: 2.5, carbs: 5, fat: 0.4, unit: null, note: 'ca.', barcode: null },
  { id: 'suesskartoffel', name: 'Süßkartoffel', kcal: 80, protein: 1.6, carbs: 17, fat: 0.1, unit: null, note: 'ca.', barcode: null },
  { id: 'kartoffel', name: 'Kartoffel', kcal: 75, protein: 2, carbs: 15.6, fat: 0.1, unit: null, note: 'ca.', barcode: null },
  { id: 'karotte', name: 'Karotte', kcal: 36, protein: 0.8, carbs: 7, fat: 0.2, unit: null, note: 'ca.', barcode: null },
  { id: 'tomate', name: 'Tomate', kcal: 18, protein: 1, carbs: 2.6, fat: 0.2, unit: null, note: 'ca.', barcode: null },
  { id: 'fruehlingszwiebel', name: 'Frühlingszwiebel', kcal: 27, protein: 1.8, carbs: 4.5, fat: 0.2, unit: null, note: 'ca.', barcode: null },
  { id: 'banane', name: 'Banane', kcal: 93, protein: 1.1, carbs: 20, fat: 0.2, unit: { name: 'Stück', grams: 120 }, note: 'ca.', barcode: null },
  { id: 'heidelbeeren-tk', name: 'Heidelbeeren TK', kcal: 45, protein: 0.6, carbs: 9.5, fat: 0.6, unit: null, note: 'ca.', barcode: null },
  { id: 'kokosmilch', name: 'Kokosmilch Dose (vollfett)', kcal: 190, protein: 1.5, carbs: 3, fat: 19, unit: null, note: 'ca.', barcode: null },
  { id: 'cashewkerne', name: 'Cashewkerne', kcal: 590, protein: 20, carbs: 27, fat: 46, unit: null, note: 'ca.', barcode: null },
  { id: 'erdnussmus', name: 'Erdnussmus', kcal: 620, protein: 26, carbs: 12, fat: 50, unit: null, note: 'ca.', barcode: null },
  { id: 'tahin', name: 'Tahin (Sesampaste)', kcal: 640, protein: 22, carbs: 5, fat: 58, unit: { name: 'EL', grams: 15 }, note: 'ca.', barcode: null },
  { id: 'sonnenblumenkerne', name: 'Sonnenblumenkerne', kcal: 590, protein: 21, carbs: 12, fat: 51, unit: null, note: 'ca.', barcode: null },
  { id: 'kuerbiskerne', name: 'Kürbiskerne', kcal: 580, protein: 32, carbs: 5, fat: 49, unit: null, note: 'ca.', barcode: null },
  { id: 'leinsamen', name: 'Leinsamen', kcal: 530, protein: 20, carbs: 2, fat: 42, unit: null, note: 'ca.', barcode: null },
  { id: 'chiasamen', name: 'Chiasamen', kcal: 470, protein: 21, carbs: 2, fat: 31, unit: null, note: 'ca.', barcode: null },
  { id: 'hanfsamen', name: 'Hanfsamen geschält', kcal: 580, protein: 31, carbs: 3, fat: 49, unit: null, note: 'ca.', barcode: null },
  { id: 'hefeflocken', name: 'Hefeflocken', kcal: 360, protein: 50, carbs: 15, fat: 5, unit: null, note: 'ca.', barcode: null },
  { id: 'oel', name: 'Öl (Raps / Oliven / Sesam)', kcal: 900, protein: 0, carbs: 0, fat: 100, unit: { name: 'EL', grams: 10 }, note: 'ca.', barcode: null },
  { id: 'tomatenmark', name: 'Tomatenmark', kcal: 85, protein: 4.5, carbs: 13, fat: 0.5, unit: null, note: 'ca.', barcode: null },
  { id: 'sojasauce', name: 'Sojasauce', kcal: 60, protein: 8, carbs: 5, fat: 0, unit: null, note: 'ca.', barcode: null },
  { id: 'ahornsirup', name: 'Ahornsirup', kcal: 260, protein: 0, carbs: 67, fat: 0, unit: null, note: 'ca.', barcode: null },
  { id: 'ketchup', name: 'Ketchup', kcal: 100, protein: 1.2, carbs: 23, fat: 0.1, unit: null, note: 'ca.', barcode: null },
  { id: 'pesto-vegan', name: 'Pesto vegan (Glas)', kcal: 450, protein: 4, carbs: 6, fat: 45, unit: null, note: 'ca.', barcode: null },
  { id: 'sauerteigbrot', name: 'Sauerteigbrot', kcal: 220, protein: 6, carbs: 43, fat: 1.3, unit: { name: 'Scheibe', grams: 50 }, note: 'ca.', barcode: null },
  { id: 'proteinpulver-vegan', name: 'Veganes Proteinpulver', kcal: 380, protein: 75, carbs: 6, fat: 6, unit: { name: 'Scoop', grams: 30 }, note: 'ca.', barcode: null },
  { id: 'spirulina', name: 'Spirulina', kcal: 330, protein: 60, carbs: 15, fat: 7, unit: null, note: 'ca.', barcode: null },
];

// Rezepte aus 7.3. portions = für wie viele Portionen die Mengen gedacht sind.
// Die Zutaten verweisen über foodId auf die Lebensmittel oben.
export const STARTREZEPTE = [
  {
    id: 'overnight-oats', name: 'Overnight Oats', portions: 1,
    ingredients: [
      { foodId: 'haferflocken', grams: 60 },
      { foodId: 'vly-high-protein', grams: 200 },
      { foodId: 'kakaopulver', grams: 5 },
      { foodId: 'kakaonibs', grams: 10 },
      { foodId: 'sojaflocken', grams: 20 },
    ],
  },
  {
    id: 'joghurt-muesli', name: 'Joghurt-Müsli', portions: 1,
    ingredients: [
      { foodId: 'alpro-soja-natur', grams: 250 },
      { foodId: 'koro-soja-crispies-60', grams: 30 },
    ],
  },
  {
    id: 'kichererbsen-curry', name: 'Kichererbsen-Curry', portions: 4,
    ingredients: [
      { foodId: 'kichererbsen-dose', grams: 480 },
      { foodId: 'suesskartoffel', grams: 500 },
      { foodId: 'spinat', grams: 200 },
      { foodId: 'kokosmilch', grams: 400 },
      { foodId: 'reis-weiss-roh', grams: 250 },
      { foodId: 'oel', grams: 15 },
    ],
  },
  {
    id: 'quinoa-tofu-brokkoli', name: 'Quinoa mit Tofu & Brokkoli', portions: 3,
    ingredients: [
      { foodId: 'quinoa-roh', grams: 200 },
      { foodId: 'tofu-natur', grams: 400 },
      { foodId: 'brokkoli', grams: 500 },
      { foodId: 'oel', grams: 15 },
      { foodId: 'sojasauce', grams: 30 },
    ],
  },
  {
    id: 'vollkornreis-tempeh-edamame', name: 'Vollkornreis mit Tempeh & Edamame', portions: 3,
    ingredients: [
      { foodId: 'vollkornreis-roh', grams: 250 },
      { foodId: 'tempeh', grams: 200 },
      { foodId: 'edamame-tk', grams: 200 },
      { foodId: 'brokkoli', grams: 400 },
      { foodId: 'oel', grams: 15 },
    ],
  },
  {
    id: 'linsensuppe-raeuchertofu', name: 'Linsensuppe mit Räuchertofu', portions: 4,
    ingredients: [
      { foodId: 'rote-linsen-roh', grams: 300 },
      { foodId: 'raeuchertofu', grams: 200 },
      { foodId: 'karotte', grams: 300 },
      { foodId: 'kartoffel', grams: 400 },
      { foodId: 'oel', grams: 15 },
    ],
  },
  {
    id: 'pesto-nudeln-tofu', name: 'Pesto-Nudeln mit Tofu', portions: 3,
    ingredients: [
      { foodId: 'nudeln-roh', grams: 300 },
      { foodId: 'pesto-vegan', grams: 100 },
      { foodId: 'tk-gemuesemischung', grams: 450 },
      { foodId: 'tofu-natur', grams: 300 },
    ],
  },
  {
    id: 'bbq-tofu-wraps', name: 'BBQ-Tofu-Wraps', portions: 1,
    ingredients: [
      { foodId: 'edeka-protein-wraps', grams: 80 },
      { foodId: 'tofu-natur', grams: 150 },
      { foodId: 'tomatenmark', grams: 30 },
      { foodId: 'sojasauce', grams: 10 },
      { foodId: 'ahornsirup', grams: 10 },
      { foodId: 'oel', grams: 5 },
    ],
  },
  {
    id: 'reis-sojachunks-bbq', name: 'Reis mit Sojachunks & BBQ-Sauce', portions: 2,
    ingredients: [
      { foodId: 'reis-weiss-roh', grams: 150 },
      { foodId: 'dmbio-soja-schnetzel', grams: 80 },
      { foodId: 'tomatenmark', grams: 40 },
      { foodId: 'sojasauce', grams: 20 },
      { foodId: 'ahornsirup', grams: 15 },
      { foodId: 'oel', grams: 10 },
    ],
  },
  {
    id: 'tofu-ruehrei-wraps', name: 'Tofu-Rührei mit Wraps', portions: 1,
    ingredients: [
      { foodId: 'tofu-natur', grams: 200 },
      { foodId: 'tahin', grams: 15 },
      { foodId: 'hefeflocken', grams: 10 },
      { foodId: 'tomate', grams: 80 },
      { foodId: 'fruehlingszwiebel', grams: 20 },
      { foodId: 'edeka-protein-wraps', grams: 80 },
    ],
  },
  {
    id: 'linsennudeln-ketchup', name: 'Linsennudeln mit Ketchup', portions: 1,
    ingredients: [
      { foodId: 'linsennudeln-roh', grams: 125 },
      { foodId: 'ketchup', grams: 40 },
    ],
  },
  {
    id: 'protein-smoothie', name: 'Protein-Smoothie', portions: 1,
    ingredients: [
      { foodId: 'heidelbeeren-tk', grams: 100 },
      { foodId: 'banane', grams: 100 },
      { foodId: 'proteinpulver-vegan', grams: 30 },
      { foodId: 'gruenkohl-tk', grams: 30 },
      { foodId: 'spirulina', grams: 3 },
      { foodId: 'vly-high-protein', grams: 250 },
    ],
  },
];

export const STARTDATEN = { foods: STARTLEBENSMITTEL, recipes: STARTREZEPTE };
