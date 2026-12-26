// Fixed fictional queries, one intended memory and one hard negative per query.
// Each model searches the entire pool of memories and negatives.
export const cases = [
  [
    "coding",
    "paraphrase",
    "Zarwałem noc przez projekt.",
    "Programowałem do drugiej w nocy.",
    "Projekt skończyłem przed kolacją, wyspałem się.",
  ],
  [
    "legs",
    "paraphrase",
    "Nogi jak z betonu.",
    "Czuję ciężkość w udach.",
    "Nogi świeże, ale brakuje mi motywacji.",
  ],
  [
    "drive",
    "paraphrase",
    "Nie mam ochoty trenować.",
    "Brak zapału do ćwiczeń.",
    "Mam wielką ochotę trenować.",
  ],
  [
    "sleep",
    "paraphrase",
    "Dziewięć godzin w łóżku i dalej ziewam.",
    "Spałem długo, a rano nadal niewyspany.",
    "Po dziewięciu godzinach wstałem wypoczęty.",
  ],
  [
    "child",
    "paraphrase",
    "Mały budził nas co godzinę.",
    "Sen w kawałkach przez płacz synka.",
    "Mały przespał całą noc, mnie obudził budzik.",
  ],
  [
    "race",
    "paraphrase",
    "Ściska mnie w żołądku przed zawodami.",
    "Stresuję się startem, aż czuję to w brzuchu.",
    "Ściska mnie w żołądku po wczorajszej kolacji.",
  ],
  [
    "pool",
    "paraphrase",
    "Po wczorajszym kraulu czuję ramiona.",
    "Barki obolałe po basenie.",
    "Po basenie czuję tylko łydki.",
  ],
  [
    "heat",
    "paraphrase",
    "Przez upał nie mogłem zasnąć.",
    "W sypialni było jak w saunie, długo się kręciłem.",
    "Mimo upału zasnąłem od razu.",
  ],
  [
    "fatigue",
    "negation",
    "Nie jestem zmęczony.",
    "Czuję się wypoczęty.",
    "Jestem zmęczony.",
  ],
  [
    "knee",
    "negation",
    "Kolano już nie boli.",
    "Ból w kolanie ustąpił.",
    "Kolano wciąż boli.",
  ],
  [
    "work",
    "negation",
    "Praca mnie dziś nie stresuje.",
    "Spokój przed dniem w biurze.",
    "Praca mnie dziś stresuje.",
  ],
  [
    "alarm",
    "negation",
    "Nie słyszałem budzika.",
    "Przespałem poranny alarm.",
    "Słyszałem budzik i od razu wstałem.",
  ],
  [
    "hunger",
    "short",
    "Wilczy głód.",
    "Obudziłem się bardzo głodny.",
    "Kompletnie bez apetytu.",
  ],
  [
    "head",
    "short",
    "Ból głowy.",
    "Od rana pulsuje mi w skroniach.",
    "Głowa już nie boli.",
  ],
  [
    "thirst",
    "short",
    "Suszy mnie.",
    "Ogromne pragnienie po przebudzeniu.",
    "Suchy kaszel nad ranem.",
  ],
  [
    "back",
    "short",
    "Sztywne plecy.",
    "Kręgosłup jak deska po wstaniu.",
    "Plecy rozluźnione.",
  ],
] as const;

// No relevant memory exists. Inspect the nearest score without inventing a threshold.
export const unmatched = [
  "OK.",
  "Tak sobie.",
  "Zgubiłem okulary.",
  "Jutro odbieram rower z serwisu.",
];
export const pool = cases.flatMap(([, , , match, opposite]) => [
  match,
  opposite,
]);
export const queries = [...cases.map((row) => row[2]), ...unmatched];
