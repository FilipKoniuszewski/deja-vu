// Independent fictional mornings in the same format as the first comparison.
export const cases = [
  [
    "travel",
    "paraphrase",
    "Po nocnym locie nie wiem, która godzina.",
    "Po podróży samolotem mam rozregulowany zegar biologiczny.",
    "Po nocnym locie szybko przestawiłem się na miejscowy czas.",
  ],
  [
    "noise",
    "paraphrase",
    "Sąsiad urządził imprezę, całą noc słuchałem basów.",
    "Głośna muzyka za ścianą nie dała mi spać.",
    "Na imprezie u sąsiada dobrze się bawiłem i spałem jak kamień.",
  ],
  [
    "intervals",
    "paraphrase",
    "Wczorajsze odcinki na bieżni wciąż siedzą w łydkach.",
    "Czuję mięśnie pod kolanami po szybkich powtórzeniach biegowych.",
    "Po odcinkach na bieżni łydki są świeże.",
  ],
  [
    "water",
    "paraphrase",
    "Boję się dziś wejść do jeziora.",
    "Niepokoi mnie pływanie na otwartej wodzie.",
    "Nie mogę się doczekać wejścia do jeziora.",
  ],
  [
    "coffee",
    "paraphrase",
    "Chyba za późno wypiłem espresso, do północy oczy szeroko otwarte.",
    "Po wieczornej kawie długo czekałem na sen.",
    "Wypiłem espresso późno, ale usnąłem w minutę.",
  ],
  [
    "deadline",
    "paraphrase",
    "Od czwartej myślę o terminie oddania prezentacji.",
    "Nad ranem obudziły mnie obawy, czy zdążę ze slajdami.",
    "Prezentację oddałem w terminie i spałem spokojnie.",
  ],
  [
    "trainer",
    "paraphrase",
    "Po dwóch godzinach w siodle trudno mi usiąść.",
    "Po długiej jeździe bolą mnie pośladki.",
    "Po dwóch godzinach w siodle mogę wygodnie siedzieć.",
  ],
  [
    "cold",
    "paraphrase",
    "W nocy trząsłem się pod cienkim kocem.",
    "Zmarzłem podczas snu, brakowało mi kołdry.",
    "Pod cienkim kocem było mi za gorąco.",
  ],
  [
    "throat",
    "negation",
    "Gardło już mnie nie drapie.",
    "Minęło podrażnienie gardła.",
    "Gardło dalej mnie drapie.",
  ],
  [
    "cramp",
    "negation",
    "Tej nocy nie było skurczy.",
    "Pierwszy spokojny sen bez łapania mięśni.",
    "Tej nocy znowu były skurcze.",
  ],
  [
    "nausea",
    "negation",
    "Po śniadaniu nie jest mi niedobrze.",
    "Poranny posiłek tym razem bez mdłości.",
    "Po śniadaniu jest mi niedobrze.",
  ],
  [
    "wind",
    "negation",
    "Nie martwi mnie wiatr przed jazdą.",
    "Podchodzę spokojnie do roweru mimo podmuchów.",
    "Martwi mnie wiatr przed jazdą.",
  ],
  [
    "nose",
    "short",
    "Zatkany nos.",
    "Nie mogę oddychać przez nos.",
    "Nos wreszcie drożny.",
  ],
  [
    "hands",
    "short",
    "Mrowienie dłoni.",
    "Czuję igiełki w palcach rąk.",
    "Mrowienie dłoni minęło.",
  ],
  [
    "dream",
    "short",
    "Koszmary.",
    "Obudziły mnie straszne sny.",
    "Przyjemne sny do rana.",
  ],
  [
    "stairs",
    "short",
    "Zadyszka na schodach.",
    "Po wejściu na piętro brak mi tchu.",
    "Po schodach bez zadyszki.",
  ],
] as const;

export const unmatched = [
  "Jak zwykle.",
  "Hmm.",
  "Kupiłem nowy czepek.",
  "Dziś odbiór paczki.",
];
export const pool = cases.flatMap(([, , , match, opposite]) => [
  match,
  opposite,
]);
export const queries = [...cases.map((row) => row[2]), ...unmatched];
