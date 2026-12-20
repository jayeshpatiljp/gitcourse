export const COUNTRIES: Array<[string, string]> = [
  ["IN", "India"],
  ["US", "United States"],
  ["GB", "United Kingdom"],
  ["CA", "Canada"],
  ["AU", "Australia"],
  ["DE", "Germany"],
  ["JP", "Japan"],
  ["FR", "France"],
  ["BR", "Brazil"],
  ["SG", "Singapore"],
  ["KR", "South Korea"],
  ["NL", "Netherlands"],
  ["SE", "Sweden"],
  ["CH", "Switzerland"],
  ["NO", "Norway"],
  ["FI", "Finland"],
  ["DK", "Denmark"],
  ["IT", "Italy"],
  ["ES", "Spain"],
  ["PL", "Poland"],
  ["IE", "Ireland"],
  ["NZ", "New Zealand"],
  ["MX", "Mexico"],
  ["AR", "Argentina"],
  ["ZA", "South Africa"],
  ["AE", "United Arab Emirates"],
  ["SA", "Saudi Arabia"],
  ["IL", "Israel"],
  ["TR", "Turkey"],
  ["ID", "Indonesia"],
  ["MY", "Malaysia"],
  ["TH", "Thailand"],
  ["VN", "Vietnam"],
  ["PH", "Philippines"],
  ["NG", "Nigeria"],
  ["KE", "Kenya"],
  ["EG", "Egypt"],
  ["PT", "Portugal"],
  ["BE", "Belgium"],
  ["AT", "Austria"],
  ["CZ", "Czechia"],
  ["GR", "Greece"],
  ["CL", "Chile"],
  ["CO", "Colombia"],
  ["UA", "Ukraine"],
  ["RO", "Romania"],
  ["TW", "Taiwan"],
  ["HK", "Hong Kong"],
  ["PK", "Pakistan"],
  ["BD", "Bangladesh"]
];

export const CATEGORIES: Array<{ slug: string; name: string; sortOrder: number }> = [
  { slug: "geography", name: "Geography", sortOrder: 1 },
  { slug: "science", name: "Science", sortOrder: 2 },
  { slug: "history", name: "History", sortOrder: 3 },
  { slug: "mathematics", name: "Mathematics", sortOrder: 4 },
  { slug: "technology", name: "Technology", sortOrder: 5 },
  { slug: "nature", name: "Nature", sortOrder: 6 }
];

export interface SeedQuestion {
  categorySlug: string;
  difficulty: number;
  prompt: string;
  options: Array<{ id: string; text: string }>;
  correctOptionId: string;
  explanation: string;
  sourceTitle: string;
  sourceUrl: string;
  licenseNote: string;
}

function q(
  categorySlug: string,
  difficulty: number,
  prompt: string,
  choices: [string, string, string, string],
  correctIdx: number,
  explanation: string,
  sourceTitle: string,
  sourceUrl: string
): SeedQuestion {
  const ids = ["a", "b", "c", "d"];
  return {
    categorySlug,
    difficulty,
    prompt,
    options: choices.map((text, idx) => ({ id: ids[idx], text })),
    correctOptionId: ids[correctIdx],
    explanation,
    sourceTitle,
    sourceUrl,
    licenseNote: "Editorial trivia attribution (CC BY-SA / public domain facts)"
  };
}

export const QUESTIONS: SeedQuestion[] = [
  // Geography (8)
  q("geography", 1, "Which country has the most natural lakes in the world?", ["Canada", "Russia", "Finland", "United States"], 0, "Canada contains more natural lakes than all other countries combined, accounting for over 60% of the world's natural lakes.", "World Atlas / Natural Resources Canada", "https://natural-resources.canada.ca"),
  q("geography", 2, "Which strait separates Asia from North America?", ["Bering Strait", "Strait of Malacca", "Strait of Gibraltar", "Strait of Dover"], 0, "The Bering Strait separates Russia and Alaska by about 85 kilometers.", "Encyclopaedia Britannica", "https://www.britannica.com/place/Bering-Strait"),
  q("geography", 2, "What is the world's largest landlocked country by land area?", ["Mongolia", "Kazakhstan", "Chad", "Bolivia"], 1, "Kazakhstan covers 2.72 million square kilometers without direct access to an open ocean.", "UN Statistics Division", "https://unstats.un.org"),
  q("geography", 1, "What is the capital city of New Zealand?", ["Auckland", "Christchurch", "Wellington", "Hamilton"], 2, "Wellington became New Zealand's capital in 1865 due to its central location.", "New Zealand Government", "https://www.govt.nz"),
  q("geography", 2, "Which river flows through the most countries?", ["Nile", "Amazon", "Danube", "Mekong"], 2, "The Danube flows through or borders 10 European countries from Germany to the Black Sea.", "International Commission for the Protection of the Danube River", "https://www.icpdr.org"),
  q("geography", 3, "Which sovereign nation has the most time zones, including overseas territories?", ["Russia", "United States", "France", "United Kingdom"], 2, "France spans 12 time zones across its mainland and overseas departments and territories.", "Guinness World Records / INSEE", "https://www.insee.fr"),
  q("geography", 2, "Mount Kilimanjaro is located in which country?", ["Kenya", "Tanzania", "Uganda", "Ethiopia"], 1, "Mount Kilimanjaro rises 5,895 meters in northeastern Tanzania near the Kenyan border.", "UNESCO World Heritage Centre", "https://whc.unesco.org"),
  q("geography", 3, "Which desert is the largest non-polar desert on Earth?", ["Gobi", "Kalahari", "Sahara", "Arabian"], 2, "The Sahara covers roughly 9.2 million square kilometers across North Africa.", "Encyclopaedia Britannica", "https://www.britannica.com/place/Sahara-desert-Africa"),

  // Science (8)
  q("science", 1, "Which organelle contains most of a eukaryotic cell's genetic material?", ["Ribosome", "Nucleus", "Cell membrane", "Golgi apparatus"], 1, "The cell nucleus houses chromosomes made of DNA.", "National Human Genome Research Institute", "https://www.genome.gov"),
  q("science", 2, "Which chemical element has the symbol W?", ["Vanadium", "Tungsten", "Tin", "Tantalum"], 1, "W stands for wolfram, the historical name for tungsten.", "IUPAC Periodic Table", "https://iupac.org"),
  q("science", 3, "What is the SI derived unit of catalytic activity?", ["Joule", "Katal", "Tesla", "Pascal"], 1, "One katal equals one mole of substrate converted per second.", "BIPM SI Brochure", "https://www.bipm.org"),
  q("science", 1, "Which gas makes up roughly 78% of Earth's dry atmosphere?", ["Oxygen", "Carbon dioxide", "Nitrogen", "Argon"], 2, "Dry air is approximately 78.08% nitrogen and 20.95% oxygen.", "NASA Earth Fact Sheet", "https://nssdc.gsfc.nasa.gov"),
  q("science", 2, "At what temperature are Celsius and Fahrenheit equal?", ["-32", "-40", "0", "-273"], 1, "-40 degrees Celsius equals -40 degrees Fahrenheit.", "NIST", "https://www.nist.gov"),
  q("science", 2, "Which subatomic particle carries no net electric charge?", ["Proton", "Electron", "Neutron", "Positron"], 2, "Neutrons are electrically neutral hadrons found in atomic nuclei.", "CERN", "https://home.cern"),
  q("science", 3, "What is the approximate speed of light in a vacuum?", ["300,000 m/s", "300,000 km/s", "150,000 km/s", "30,000 km/s"], 1, "Light travels at exactly 299,792,458 meters per second in vacuum.", "BIPM / NIST", "https://physics.nist.gov"),
  q("science", 2, "Which planet in our solar system has the highest surface temperature?", ["Mercury", "Venus", "Mars", "Jupiter"], 1, "Venus's dense carbon dioxide atmosphere creates a runaway greenhouse effect averaging ~465 C.", "NASA Solar System Exploration", "https://science.nasa.gov"),

  // History (8)
  q("history", 1, "In which year did the Berlin Wall fall?", ["1987", "1988", "1989", "1991"], 2, "East Germany opened the Berlin Wall crossings on November 9, 1989.", "German Historical Museum", "https://www.dhm.de"),
  q("history", 3, "In which year was the Treaty of Tordesillas signed?", ["1453", "1492", "1494", "1517"], 2, "Spain and Portugal signed the Treaty of Tordesillas in June 1494.", "Library of Congress", "https://www.loc.gov"),
  q("history", 1, "Which civilisation built Machu Picchu?", ["Maya", "Aztec", "Inca", "Olmec"], 2, "Machu Picchu was built in the 15th century by the Inca Empire.", "UNESCO World Heritage Centre", "https://whc.unesco.org"),
  q("history", 2, "Which empire was ruled by Ashoka the Great?", ["Gupta Empire", "Maurya Empire", "Chola Dynasty", "Mughal Empire"], 1, "Ashoka ruled the Maurya Empire across most of the Indian subcontinent in the 3rd century BCE.", "Encyclopaedia Britannica", "https://www.britannica.com"),
  q("history", 2, "In which year did humans first land on the Moon during Apollo 11?", ["1967", "1968", "1969", "1971"], 2, "Neil Armstrong and Buzz Aldrin landed on the Moon on July 20, 1969.", "NASA Apollo History", "https://www.nasa.gov"),
  q("history", 2, "Who was the first woman to win a Nobel Prize?", ["Rosalind Franklin", "Marie Curie", "Ada Lovelace", "Lise Meitner"], 1, "Marie Curie won the Nobel Prize in Physics in 1903 and Chemistry in 1911.", "NobelPrize.org", "https://www.nobelprize.org"),
  q("history", 3, "Which ancient library was a major center of scholarship in Ptolemaic Egypt?", ["Library of Pergamum", "Library of Alexandria", "Library of Ashurbanipal", "Nalanda"], 1, "The Royal Library of Alexandria flourished under the Ptolemaic dynasty.", "Encyclopaedia Britannica", "https://www.britannica.com"),
  q("history", 2, "The Magna Carta was sealed in 1215 under which English king?", ["Henry II", "Richard I", "King John", "Edward I"], 2, "King John sealed the Magna Carta at Runnymede in June 1215.", "UK Parliament Archives", "https://www.parliament.uk"),

  // Mathematics (8)
  q("mathematics", 1, "What is 15% of 240?", ["24", "30", "36", "42"], 2, "0.15 multiplied by 240 equals 36.", "Standard Arithmetic", "https://mathworld.wolfram.com"),
  q("mathematics", 1, "What is the only even prime number?", ["0", "1", "2", "4"], 2, "2 is divisible only by 1 and itself; every other even integer > 2 is divisible by 2.", "Wolfram MathWorld", "https://mathworld.wolfram.com"),
  q("mathematics", 1, "What is the sum of the first 10 positive integers (1 through 10)?", ["45", "50", "55", "60"], 2, "Using n(n+1)/2 for n=10 gives 10 * 11 / 2 = 55.", "Wolfram MathWorld", "https://mathworld.wolfram.com"),
  q("mathematics", 2, "What is the sum of the interior angles of a Euclidean triangle?", ["90 degrees", "180 degrees", "270 degrees", "360 degrees"], 1, "In Euclidean geometry, a triangle's interior angles always sum to 180 degrees.", "Euclid's Elements", "https://mathworld.wolfram.com"),
  q("mathematics", 2, "What is the value of 2 raised to the power of 10?", ["512", "1000", "1024", "2048"], 2, "2^10 equals 1024.", "Standard Arithmetic", "https://mathworld.wolfram.com"),
  q("mathematics", 3, "Which mathematician is known for the last theorem proved by Andrew Wiles in 1994?", ["Carl Friedrich Gauss", "Pierre de Fermat", "Leonhard Euler", "Bernhard Riemann"], 1, "Fermat's Last Theorem states that a^n + b^n = c^n has no positive integer solutions for n > 2.", "Clay Mathematics Institute", "https://www.claymath.org"),
  q("mathematics", 2, "What is the square root of 1,089?", ["31", "33", "37", "39"], 1, "33 * 33 = 1,089.", "Standard Arithmetic", "https://mathworld.wolfram.com"),
  q("mathematics", 3, "In probability, what is the expected value of a fair six-sided die roll?", ["3.0", "3.5", "4.0", "2.5"], 1, "(1+2+3+4+5+6)/6 = 21/6 = 3.5.", "Probability Theory", "https://mathworld.wolfram.com"),

  // Technology (8)
  q("technology", 1, "What does HTTP status code 404 indicate?", ["Internal server error", "Resource not found", "Request accepted", "Access forbidden"], 1, "HTTP 404 Not Found means the origin server did not find a current representation for the target resource.", "RFC 9110", "https://www.rfc-editor.org/rfc/rfc9110"),
  q("technology", 1, "Which data structure operates in Last-In, First-Out (LIFO) order?", ["Queue", "Stack", "Binary heap", "Linked list"], 1, "A stack pushes and pops elements from the top in LIFO order.", "NIST DADS", "https://xlinux.nist.gov/dads/"),
  q("technology", 1, "Which language defines the semantic structure of web pages?", ["CSS", "HTML", "SQL", "Python"], 1, "HTML (HyperText Markup Language) structures web documents.", "W3C / WHATWG", "https://html.spec.whatwg.org"),
  q("technology", 2, "What does DNS stand for on the internet?", ["Dynamic Network System", "Domain Name System", "Distributed Node Service", "Data Naming Standard"], 1, "The Domain Name System translates human-readable domain names into IP addresses.", "IETF RFC 1034", "https://www.rfc-editor.org"),
  q("technology", 2, "Which protocol provides encrypted transport for HTTPS?", ["FTP", "TLS", "SMTP", "ICMP"], 1, "HTTPS runs HTTP over Transport Layer Security (TLS).", "IETF RFC 8446", "https://www.rfc-editor.org"),
  q("technology", 3, "What is the worst-case time complexity of binary search on a sorted array of n items?", ["O(1)", "O(log n)", "O(n)", "O(n log n)"], 1, "Binary search halves the search interval on each comparison, giving O(log n) worst-case time.", "CLRS / NIST", "https://xlinux.nist.gov/dads/"),
  q("technology", 2, "In relational databases, what does ACID stand for?", ["Atomicity, Consistency, Isolation, Durability", "Availability, Caching, Indexing, Durability", "Atomicity, Concurrency, Integrity, Distribution", "Access, Control, Isolation, Data"], 0, "ACID properties guarantee reliable database transactions.", "PostgreSQL Documentation", "https://www.postgresql.org/docs/"),
  q("technology", 2, "Who proposed the World Wide Web in 1989 while working at CERN?", ["Vint Cerf", "Tim Berners-Lee", "Alan Turing", "Linus Torvalds"], 1, "Tim Berners-Lee wrote the initial proposal for the World Wide Web at CERN in March 1989.", "CERN", "https://home.cern"),

  // Nature (8)
  q("nature", 1, "What is the largest living animal on Earth by mass?", ["African bush elephant", "Blue whale", "Whale shark", "Colossal squid"], 1, "Blue whales can reach weights exceeding 150 metric tons.", "NOAA Fisheries", "https://www.fisheries.noaa.gov"),
  q("nature", 1, "Which process allows plants to convert sunlight into chemical energy?", ["Respiration", "Fermentation", "Photosynthesis", "Transpiration"], 2, "Photosynthesis converts light energy, water, and CO2 into glucose and oxygen.", "Encyclopaedia Britannica", "https://www.britannica.com"),
  q("nature", 2, "What are animals primarily active at dawn and dusk called?", ["Nocturnal", "Diurnal", "Crepuscular", "Arboreal"], 2, "Crepuscular species are most active during twilight hours.", "National Geographic", "https://www.nationalgeographic.org"),
  q("nature", 2, "Which bird is capable of sustained backward flight?", ["Peregrine falcon", "Hummingbird", "Swift", "Albatross"], 1, "Hummingbirds rotate their wings in a figure-eight pattern, enabling backward and hovering flight.", "Cornell Lab of Ornithology", "https://www.allaboutbirds.org"),
  q("nature", 2, "Which mammal is capable of true powered flight?", ["Flying squirrel", "Sugar glider", "Bat", "Colugo"], 2, "Bats (order Chiroptera) are the only mammals capable of true sustained flight.", "Smithsonian Institution", "https://www.si.edu"),
  q("nature", 3, "What is the hardest naturally occurring mineral on the Mohs scale?", ["Quartz", "Topaz", "Corundum", "Diamond"], 3, "Diamond ranks 10 on the Mohs scale of mineral hardness.", "USGS", "https://www.usgs.gov"),
  q("nature", 2, "Which ocean is the deepest on Earth?", ["Atlantic Ocean", "Indian Ocean", "Pacific Ocean", "Southern Ocean"], 2, "The Pacific Ocean contains the Mariana Trench, reaching nearly 11,000 meters deep.", "NOAA", "https://oceanservice.noaa.gov"),
  q("nature", 2, "What type of rock is formed from cooled magma or lava?", ["Sedimentary", "Metamorphic", "Igneous", "Limestone"], 2, "Igneous rocks crystallize from molten magma underground or lava at the surface.", "USGS", "https://www.usgs.gov")
];
