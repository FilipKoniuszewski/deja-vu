// Fictional morning queries, intended memory and hard negative. All memories
// are eligible by construction. The final controls have no intended memory.
const pairs = [
  [
    "train",
    "paraphrase",
    "W wagonie sypialnym prawie nie zmrużyłem oka.",
    "Podczas nocnej podróży pociągiem ledwo spałem.",
    "W wagonie sypialnym wyspałem się świetnie.",
  ],
  [
    "meeting",
    "paraphrase",
    "Stres przed rozmową o podwyżkę.",
    "Denerwuję się negocjacjami pensji z szefem.",
    "Rozmowa o podwyżkę wcale mnie nie stresuje.",
  ],
  [
    "allergy",
    "paraphrase",
    "Od rana kicham przez pyłki.",
    "Znowu seria kichnięć, gdy kwitną trawy.",
    "Pyłki w powietrzu, ale dziś ani razu nie kichnąłem.",
  ],
  [
    "hill",
    "paraphrase",
    "Po wczorajszych zbiegach bolą mnie uda.",
    "Czuję ból czworogłowych po bieganiu w dół.",
    "Mimo wczorajszych zbiegów uda w ogóle nie bolą.",
  ],
  [
    "dog",
    "paraphrase",
    "Pies obudził mnie przed świtem.",
    "Szczekanie mojego pupila zerwało mnie z łóżka, gdy było ciemno.",
    "Pies spał do rana, obudził mnie telefon.",
  ],
  [
    "gear",
    "paraphrase",
    "Cieszę się na pierwszy bieg w nowych butach.",
    "Nie mogę się doczekać wypróbowania nowego obuwia do biegania.",
    "Boję się pierwszego biegu w nowych butach.",
  ],
  [
    "dizzy",
    "negation",
    "Po wstaniu już nie kręci mi się w głowie.",
    "Minęły poranne zawroty głowy przy podnoszeniu się z łóżka.",
    "Po wstaniu kręci mi się w głowie.",
  ],
  [
    "rain",
    "negation",
    "Deszcz mnie dziś nie zniechęca do biegu.",
    "Mimo ulewy nadal chcę pobiegać.",
    "Deszcz mnie dziś zniechęca do biegu.",
  ],
  [
    "ears",
    "negation",
    "Dziś nie szumi mi w uszach.",
    "Wreszcie cisza w uszach, szum ustąpił.",
    "Dziś znów szumi mi w uszach.",
  ],
  [
    "ankle",
    "negation",
    "Kostka już nie jest spuchnięta.",
    "Opuchlizna przy stawie skokowym zeszła.",
    "Kostka wciąż puchnie.",
  ],
  [
    "sweat",
    "negation",
    "Nie obudziłem się dziś zlany potem.",
    "Tym razem noc bez pocenia się.",
    "Obudziłem się dziś zlany potem.",
  ],
  [
    "jaw",
    "negation",
    "Już nie zaciskam zębów w nocy.",
    "Minęło nocne zaciskanie szczęk.",
    "Dalej zaciskam zęby w nocy.",
  ],
  ["voice", "short", "Chrypka.", "Mam zachrypnięty głos.", "Chrypka minęła."],
  [
    "eyes",
    "short",
    "Pieką oczy.",
    "Czuję palenie pod powiekami.",
    "Oczy już nie pieką.",
  ],
  [
    "mood",
    "short",
    "Podły nastrój.",
    "Wstałem w kiepskim humorze.",
    "Doskonały nastrój od rana.",
  ],
  [
    "skin",
    "short",
    "Obtarte pięty.",
    "Buty starły mi skórę na piętach.",
    "Pięty całe, bez otarć.",
  ],
] as const;

const controls = [
  ["stiff", "Sztywność karku.", "Sztywność karku całkiem minęła."],
  [
    "light",
    "Światło nie przeszkadzało mi spać.",
    "Światło przeszkadzało mi spać.",
  ],
  ["elbow", "Łokieć boli przy zginaniu.", "Łokieć przy zginaniu już nie boli."],
  ["panic", "Nie boję się startu w tłumie.", "Boję się startu w tłumie."],
  ["vague", "Normalnie.", "Bardzo nietypowy poranek."],
  ["empty", "Nic szczególnego.", "Wczoraj wymieniłem dętkę."],
  ["parcel", "Czekam na listonosza.", "Kupiłem bilety do kina."],
  ["key", "Zgubiłem klucze.", "Znalazłem stare zdjęcia."],
] as const;

export const memories = [
  ...pairs.flatMap((row) => [row[3], row[4]]),
  ...controls.map((row) => row[2]),
];
export const trials = [
  ...pairs.map(([id, group, query], i) => ({
    id,
    group,
    query,
    target: i * 2,
    negative: i * 2 + 1,
  })),
  ...controls.map(([id, query], i) => ({
    id,
    group: "absent",
    query,
    target: null,
    negative: pairs.length * 2 + i,
  })),
];
