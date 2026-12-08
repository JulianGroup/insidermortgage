// California Property Tax Rate Estimator by ZIP Code
// Based on California State Board of Equalization (BOE) Table 14 average ad valorem
// property tax rates (1.00% Prop 13 base + voter-approved local bonds; excludes
// Mello-Roos and fixed special assessments).
//
// All values are estimates for planning purposes. Actual parcel rates vary by
// Tax Rate Area (TRA).

export const CA_COUNTY_TAX_RATES = {
  'Alameda County': 1.22,
  'Alpine County': 1.03,
  'Amador County': 1.01,
  'Butte County': 1.11,
  'Calaveras County': 1.08,
  'Colusa County': 1.07,
  'Contra Costa County': 1.15,
  'Del Norte County': 1.04,
  'El Dorado County': 1.12,
  'Fresno County': 1.21,
  'Glenn County': 1.09,
  'Humboldt County': 1.09,
  'Imperial County': 1.17,
  'Inyo County': 1.06,
  'Kern County': 1.25,
  'Kings County': 1.12,
  'Lake County': 1.11,
  'Lassen County': 1.04,
  'Los Angeles County': 1.18,
  'Madera County': 1.11,
  'Marin County': 1.12,
  'Mariposa County': 1.03,
  'Mendocino County': 1.13,
  'Merced County': 1.13,
  'Modoc County': 1.03,
  'Mono County': 1.08,
  'Monterey County': 1.14,
  'Napa County': 1.06,
  'Nevada County': 1.08,
  'Orange County': 1.08,
  'Placer County': 1.07,
  'Plumas County': 1.06,
  'Riverside County': 1.17,
  'Sacramento County': 1.16,
  'San Benito County': 1.15,
  'San Bernardino County': 1.12,
  'San Diego County': 1.17,
  'San Francisco County': 1.18,
  'San Joaquin County': 1.14,
  'San Luis Obispo County': 1.13,
  'San Mateo County': 1.11,
  'Santa Barbara County': 1.10,
  'Santa Clara County': 1.19,
  'Santa Cruz County': 1.09,
  'Shasta County': 1.11,
  'Sierra County': 1.04,
  'Siskiyou County': 1.06,
  'Solano County': 1.18,
  'Sonoma County': 1.14,
  'Stanislaus County': 1.14,
  'Sutter County': 1.12,
  'Tehama County': 1.08,
  'Trinity County': 1.05,
  'Tulare County': 1.13,
  'Tuolumne County': 1.08,
  'Ventura County': 1.12,
  'Yolo County': 1.16,
  'Yuba County': 1.12
};

// Ordered [startZip, endZip, countyName, optionalRateOverride] ranges covering
// California ZIP codes (90001 - 96162). More specific ranges appear before broader fallbacks.
const CA_ZIP_RANGES = [
  // Los Angeles County (900xx - 918xx, plus 935xx Antelope Valley)
  [90001, 90899, 'Los Angeles County', 1.19],
  [91001, 91299, 'Los Angeles County', 1.17],
  [91301, 91309, 'Los Angeles County', 1.18],
  [91319, 91320, 'Ventura County'], // Newbury Park / Thousand Oaks
  [91360, 91362, 'Ventura County'], // Thousand Oaks / Westlake Village
  [91377, 91377, 'Ventura County'], // Oak Park
  [91310, 91699, 'Los Angeles County', 1.18],
  [91701, 91701, 'San Bernardino County'], // Rancho Cucamonga
  [91708, 91710, 'San Bernardino County'], // Chino / Chino Hills
  [91729, 91730, 'San Bernardino County'], // Rancho Cucamonga
  [91737, 91739, 'San Bernardino County'], // Rancho Cucamonga
  [91743, 91743, 'San Bernardino County'], // Guasti
  [91752, 91752, 'Riverside County'], // Jurupa Valley / Mira Loma
  [91758, 91764, 'San Bernardino County'], // Ontario / Montclair / Upland
  [91784, 91786, 'San Bernardino County'], // Upland
  [91702, 91899, 'Los Angeles County', 1.18],

  // San Diego County (919xx - 921xx)
  [91901, 91999, 'San Diego County', 1.17],
  [92003, 92099, 'San Diego County', 1.15],
  [92101, 92199, 'San Diego County', 1.18],

  // Imperial & Riverside & San Bernardino (922xx - 925xx)
  [92222, 92222, 'Imperial County'],
  [92227, 92227, 'Imperial County'],
  [92231, 92233, 'Imperial County'],
  [92243, 92244, 'Imperial County'],
  [92249, 92251, 'Imperial County'],
  [92257, 92259, 'Imperial County'],
  [92266, 92266, 'Imperial County'],
  [92273, 92273, 'Imperial County'],
  [92281, 92281, 'Imperial County'],
  [92283, 92283, 'Imperial County'],
  [92252, 92252, 'San Bernardino County'], // Joshua Tree
  [92256, 92256, 'San Bernardino County'], // Morongo Valley
  [92267, 92268, 'San Bernardino County'], // Parker Dam / Pioneertown
  [92277, 92278, 'San Bernardino County'], // Twentynine Palms
  [92284, 92286, 'San Bernardino County'], // Yucca Valley
  [92201, 92299, 'Riverside County'], // Coachella Valley / Palm Springs / Indio / Banning
  [92301, 92399, 'San Bernardino County'],
  [92401, 92499, 'San Bernardino County'],
  [92501, 92599, 'Riverside County'],

  // Orange County (926xx - 928xx)
  [92602, 92699, 'Orange County', 1.07],
  [92701, 92799, 'Orange County', 1.10],
  [92801, 92869, 'Orange County', 1.10],
  [92877, 92883, 'Riverside County'], // Corona
  [92870, 92899, 'Orange County', 1.09],

  // Ventura & Santa Barbara & San Luis Obispo (930xx - 934xx)
  [93013, 93014, 'Santa Barbara County'], // Carpinteria
  [93067, 93067, 'Santa Barbara County'], // Summerland
  [93001, 93099, 'Ventura County'],
  [93101, 93199, 'Santa Barbara County'],
  [93401, 93412, 'San Luis Obispo County'],
  [93420, 93424, 'San Luis Obispo County'],
  [93426, 93426, 'Monterey County'],
  [93428, 93433, 'San Luis Obispo County'],
  [93434, 93441, 'Santa Barbara County'], // Santa Maria / Solvang / Lompoc / Buellton
  [93442, 93449, 'San Luis Obispo County'], // Morro Bay / Paso Robles / Pismo Beach
  [93450, 93450, 'Monterey County'],
  [93451, 93453, 'San Luis Obispo County'],
  [93454, 93460, 'Santa Barbara County'], // Santa Maria / Santa Ynez
  [93463, 93464, 'Santa Barbara County'], // Solvang / Los Olivos
  [93461, 93465, 'San Luis Obispo County'],

  // Central Valley South: Kern, Tulare, Kings, Fresno, Madera, Inyo, Mono (932xx - 938xx)
  [93201, 93202, 'Tulare County'],
  [93203, 93206, 'Kern County'],
  [93210, 93210, 'Fresno County'],
  [93212, 93212, 'Kings County'],
  [93215, 93216, 'Kern County'],
  [93230, 93232, 'Kings County'], // Hanford
  [93234, 93234, 'Fresno County'],
  [93239, 93239, 'Kings County'],
  [93245, 93246, 'Kings County'], // Lemoore
  [93250, 93252, 'Kern County'],
  [93263, 93263, 'Kern County'],
  [93268, 93268, 'Kern County'],
  [93274, 93292, 'Tulare County'], // Tulare / Visalia
  [93207, 93273, 'Tulare County'],
  [93301, 93399, 'Kern County'], // Bakersfield
  [93513, 93515, 'Inyo County'], // Bishop / Big Pine
  [93526, 93526, 'Inyo County'],
  [93545, 93545, 'Inyo County'],
  [93517, 93517, 'Mono County'], // Bridgeport
  [93529, 93529, 'Mono County'], // June Lake
  [93546, 93546, 'Mono County'], // Mammoth Lakes
  [93534, 93539, 'Los Angeles County', 1.18], // Lancaster
  [93543, 93544, 'Los Angeles County', 1.18],
  [93550, 93553, 'Los Angeles County', 1.18], // Palmdale
  [93590, 93591, 'Los Angeles County', 1.18],
  [93501, 93599, 'Kern County'],
  [93601, 93601, 'Madera County'],
  [93610, 93610, 'Madera County'], // Chowchilla
  [93614, 93614, 'Madera County'], // Coarsegold
  [93636, 93639, 'Madera County'], // Madera
  [93643, 93645, 'Madera County'], // Oakhurst
  [93602, 93699, 'Fresno County'],
  [93701, 93899, 'Fresno County'],

  // Monterey & San Benito (939xx)
  [93901, 93962, 'Monterey County'],

  // Bay Area Peninsula & South Bay: San Mateo, San Francisco, Santa Clara (940xx - 944xx, 950xx - 951xx)
  [94022, 94024, 'Santa Clara County', 1.17], // Los Altos
  [94035, 94043, 'Santa Clara County', 1.18], // Mountain View
  [94085, 94089, 'Santa Clara County', 1.19], // Sunnyvale
  [94002, 94099, 'San Mateo County'],
  [94101, 94199, 'San Francisco County'],
  [94203, 94299, 'Sacramento County'], // State government Sacramento ZIPs
  [94301, 94306, 'Santa Clara County', 1.17], // Palo Alto
  [94401, 94499, 'San Mateo County'],

  // East Bay & North Bay: Alameda, Contra Costa, Solano, Napa, Marin, Sonoma (945xx - 949xx)
  [94506, 94507, 'Contra Costa County'], // Danville / Alamo
  [94509, 94509, 'Contra Costa County'], // Antioch
  [94511, 94511, 'Contra Costa County'],
  [94513, 94514, 'Contra Costa County'], // Brentwood / Byron
  [94516, 94531, 'Contra Costa County'], // Concord / Walnut Creek / Martinez / Pittsburg / Pleasant Hill / Lafayette / Orinda / Moraga
  [94547, 94549, 'Contra Costa County'], // Hercules / Lafayette
  [94553, 94553, 'Contra Costa County'], // Martinez
  [94556, 94556, 'Contra Costa County'], // Moraga
  [94561, 94561, 'Contra Costa County'], // Oakley
  [94563, 94565, 'Contra Costa County'], // Orinda / Pinole / Pittsburg
  [94569, 94570, 'Contra Costa County'], // Crockett / Moraga
  [94572, 94572, 'Contra Costa County'], // Rodeo
  [94575, 94575, 'Contra Costa County'], // Moraga
  [94582, 94583, 'Contra Costa County'], // San Ramon
  [94595, 94598, 'Contra Costa County'], // Walnut Creek
  [94508, 94508, 'Napa County'], // Angwin
  [94515, 94515, 'Napa County'], // Calistoga
  [94558, 94559, 'Napa County'], // Napa
  [94562, 94562, 'Napa County'], // Oakville
  [94567, 94567, 'Napa County'], // Pope Valley
  [94573, 94574, 'Napa County'], // Rutherford / St. Helena
  [94576, 94576, 'Napa County'], // Deer Park
  [94581, 94581, 'Napa County'], // Napa
  [94599, 94599, 'Napa County'], // Yountville
  [94503, 94503, 'Napa County'], // American Canyon
  [94510, 94510, 'Solano County'], // Benicia
  [94512, 94512, 'Solano County'], // Birds Landing
  [94533, 94535, 'Solano County'], // Fairfield / Travis AFB
  [94571, 94571, 'Solano County'], // Rio Vista
  [94585, 94585, 'Solano County'], // Suisun City
  [94589, 94592, 'Solano County'], // Vallejo
  [94501, 94599, 'Alameda County', 1.21], // Alameda / Fremont / Hayward / Livermore / Pleasanton / Dublin / Union City / Castro Valley
  [94601, 94699, 'Alameda County', 1.25], // Oakland
  [94701, 94720, 'Alameda County', 1.25], // Berkeley
  [94801, 94850, 'Contra Costa County', 1.18], // Richmond / El Cerrito / San Pablo
  [94922, 94923, 'Sonoma County'], // Bodega
  [94926, 94928, 'Sonoma County'], // Rohnert Park / Cotati
  [94931, 94931, 'Sonoma County'], // Cotati
  [94951, 94955, 'Sonoma County'], // Petaluma / Penngrove
  [94972, 94972, 'Sonoma County'], // Valley Ford
  [94901, 94999, 'Marin County'],

  // Santa Cruz, San Benito & Santa Clara (950xx - 951xx)
  [95001, 95001, 'Santa Cruz County'],
  [95003, 95007, 'Santa Cruz County'], // Aptos / Ben Lomond / Boulder Creek
  [95010, 95010, 'Santa Cruz County'], // Capitola
  [95017, 95019, 'Santa Cruz County'], // Felton / Freedom
  [95033, 95033, 'Santa Clara County', 1.18], // Los Gatos
  [95041, 95041, 'Santa Cruz County'],
  [95043, 95043, 'San Benito County'],
  [95045, 95045, 'San Benito County'], // San Juan Bautista
  [95023, 95024, 'San Benito County'], // Hollister
  [95060, 95067, 'Santa Cruz County'], // Santa Cruz / Scotts Valley
  [95073, 95073, 'Santa Cruz County'], // Soquel
  [95076, 95077, 'Santa Cruz County'], // Watsonville
  [95002, 95099, 'Santa Clara County', 1.19], // Cupertino / Campbell / Gilroy / Los Gatos / Milpitas / Morgan Hill / Santa Clara / Saratoga
  [95101, 95199, 'Santa Clara County', 1.20], // San Jose

  // Central Valley North & Foothills: San Joaquin, Stanislaus, Merced, Calaveras, Tuolumne, Mariposa (952xx - 953xx)
  [95221, 95226, 'Calaveras County'],
  [95228, 95229, 'Calaveras County'],
  [95232, 95233, 'Calaveras County'],
  [95245, 95252, 'Calaveras County'],
  [95254, 95257, 'Calaveras County'],
  [95201, 95299, 'San Joaquin County'],
  [95301, 95301, 'Merced County'], // Atwater
  [95312, 95312, 'Merced County'],
  [95315, 95315, 'Merced County'], // Delhi
  [95322, 95322, 'Merced County'], // Gustine
  [95324, 95324, 'Merced County'], // Hilmar
  [95333, 95334, 'Merced County'], // Livingston
  [95340, 95348, 'Merced County'], // Merced
  [95365, 95365, 'Merced County'], // Planada
  [95369, 95369, 'Merced County'], // Snelling
  [95388, 95388, 'Merced County'], // Winton
  [95305, 95305, 'Tuolumne County'],
  [95310, 95310, 'Tuolumne County'],
  [95321, 95321, 'Tuolumne County'], // Groveland
  [95327, 95327, 'Tuolumne County'], // Jamestown
  [95335, 95335, 'Tuolumne County'],
  [95346, 95347, 'Tuolumne County'],
  [95364, 95364, 'Tuolumne County'],
  [95370, 95373, 'Tuolumne County'], // Sonora
  [95379, 95379, 'Tuolumne County'],
  [95383, 95383, 'Tuolumne County'], // Twain Harte
  [95306, 95306, 'Mariposa County'],
  [95311, 95311, 'Mariposa County'],
  [95318, 95318, 'Mariposa County'],
  [95325, 95325, 'Mariposa County'],
  [95338, 95338, 'Mariposa County'], // Mariposa
  [95345, 95345, 'Mariposa County'],
  [95389, 95389, 'Mariposa County'], // Yosemite
  [95304, 95304, 'San Joaquin County'], // Tracy
  [95320, 95320, 'San Joaquin County'], // Escalon
  [95330, 95330, 'San Joaquin County'], // Lathrop
  [95336, 95337, 'San Joaquin County'], // Manteca
  [95366, 95366, 'San Joaquin County'], // Ripon
  [95376, 95378, 'San Joaquin County'], // Tracy
  [95391, 95391, 'San Joaquin County'], // Mountain House
  [95307, 95399, 'Stanislaus County'], // Modesto / Turlock / Ceres / Oakdale / Riverbank

  // North Coast: Sonoma, Mendocino, Lake, Humboldt, Del Norte (954xx - 955xx)
  [95410, 95410, 'Mendocino County'],
  [95415, 95420, 'Mendocino County'],
  [95422, 95424, 'Lake County'], // Clearlake
  [95426, 95426, 'Lake County'],
  [95435, 95435, 'Lake County'],
  [95443, 95443, 'Lake County'],
  [95451, 95451, 'Lake County'], // Lakeport
  [95453, 95453, 'Lake County'], // Lakeport
  [95457, 95458, 'Lake County'],
  [95461, 95461, 'Lake County'], // Middletown
  [95464, 95464, 'Lake County'],
  [95485, 95485, 'Lake County'],
  [95493, 95493, 'Lake County'],
  [95427, 95429, 'Mendocino County'],
  [95437, 95437, 'Mendocino County'], // Fort Bragg
  [95445, 95445, 'Mendocino County'],
  [95449, 95449, 'Mendocino County'],
  [95454, 95456, 'Mendocino County'],
  [95459, 95460, 'Mendocino County'], // Mendocino
  [95466, 95470, 'Mendocino County'],
  [95481, 95482, 'Mendocino County'], // Ukiah
  [95488, 95490, 'Mendocino County'], // Willits
  [95401, 95499, 'Sonoma County'], // Santa Rosa / Sebastopol / Healdsburg / Sonoma / Windsor
  [95531, 95538, 'Del Norte County'], // Crescent City
  [95543, 95543, 'Del Norte County'],
  [95548, 95548, 'Del Norte County'],
  [95567, 95567, 'Del Norte County'],
  [95501, 95599, 'Humboldt County'], // Eureka / Arcata

  // Greater Sacramento: Sacramento, Placer, El Dorado, Yolo, Solano, Amador (956xx - 958xx)
  [95602, 95604, 'Placer County'], // Auburn
  [95631, 95631, 'Placer County'], // Foresthill
  [95648, 95648, 'Placer County'], // Lincoln
  [95650, 95650, 'Placer County'], // Loomis
  [95658, 95658, 'Placer County'], // Newcastle
  [95661, 95661, 'Placer County'], // Roseville
  [95663, 95663, 'Placer County'], // Penryn
  [95677, 95678, 'Placer County'], // Rocklin / Roseville
  [95681, 95681, 'Placer County'], // Sheridan
  [95746, 95747, 'Placer County'], // Granite Bay / Roseville
  [95765, 95765, 'Placer County'], // Rocklin
  [95614, 95614, 'El Dorado County'], // Cool
  [95619, 95619, 'El Dorado County'], // Diamond Springs
  [95623, 95623, 'El Dorado County'], // El Dorado
  [95633, 95636, 'El Dorado County'], // Garden Valley / Georgetown / Greenwood
  [95651, 95651, 'El Dorado County'], // Lotus
  [95664, 95664, 'El Dorado County'], // Pilot Hill
  [95667, 95667, 'El Dorado County'], // Placerville
  [95672, 95672, 'El Dorado County'], // Rescue
  [95682, 95682, 'El Dorado County'], // Cameron Park / Shingle Springs
  [95684, 95684, 'El Dorado County'], // Somerset
  [95762, 95762, 'El Dorado County'], // El Dorado Hills
  [95605, 95607, 'Yolo County'], // West Sacramento / Capay
  [95616, 95618, 'Yolo County'], // Davis
  [95627, 95627, 'Yolo County'], // Esparto
  [95645, 95645, 'Yolo County'], // Knights Landing
  [95653, 95653, 'Yolo County'], // Madison
  [95691, 95691, 'Yolo County'], // West Sacramento
  [95694, 95695, 'Yolo County'], // Winters / Woodland
  [95697, 95698, 'Yolo County'],
  [95776, 95776, 'Yolo County'], // Woodland
  [95620, 95620, 'Solano County'], // Dixon
  [95687, 95688, 'Solano County'], // Vacaville
  [95696, 95696, 'Solano County'], // Vacaville
  [95601, 95601, 'Amador County'],
  [95640, 95640, 'Amador County'], // Ione
  [95642, 95642, 'Amador County'], // Jackson
  [95665, 95666, 'Amador County'], // Pine Grove / Pioneer
  [95669, 95669, 'Amador County'], // Plymouth
  [95675, 95675, 'Amador County'], // River Pines
  [95685, 95685, 'Amador County'], // Sutter Creek
  [95689, 95689, 'Amador County'], // Volcano
  [95608, 95899, 'Sacramento County'],

  // Northern California: Butte, Yuba, Sutter, Nevada, Colusa, Glenn, Shasta, Tehama, Siskiyou, etc. (959xx - 961xx)
  [95901, 95903, 'Yuba County'], // Marysville
  [95918, 95919, 'Yuba County'],
  [95922, 95922, 'Yuba County'],
  [95935, 95935, 'Yuba County'],
  [95961, 95962, 'Yuba County'], // Olivehurst / Oregon House
  [95972, 95972, 'Yuba County'],
  [95977, 95977, 'Yuba County'],
  [95981, 95981, 'Yuba County'],
  [95953, 95953, 'Sutter County'], // Live Oak
  [95957, 95957, 'Sutter County'],
  [95982, 95982, 'Sutter County'], // Sutter
  [95991, 95993, 'Sutter County'], // Yuba City
  [95945, 95946, 'Nevada County'], // Grass Valley / Penn Valley
  [95949, 95949, 'Nevada County'], // Grass Valley
  [95959, 95960, 'Nevada County'], // Nevada City
  [95975, 95975, 'Nevada County'], // Rough and Ready
  [95912, 95912, 'Colusa County'], // Arbuckle
  [95932, 95932, 'Colusa County'], // Colusa
  [95955, 95955, 'Colusa County'], // Maxwell
  [95970, 95970, 'Colusa County'],
  [95979, 95979, 'Colusa County'],
  [95987, 95987, 'Colusa County'], // Williams
  [95913, 95913, 'Glenn County'],
  [95920, 95920, 'Glenn County'],
  [95939, 95939, 'Glenn County'],
  [95943, 95943, 'Glenn County'],
  [95951, 95951, 'Glenn County'],
  [95963, 95963, 'Glenn County'], // Orland
  [95988, 95988, 'Glenn County'], // Willows
  [95915, 95915, 'Plumas County'],
  [95934, 95934, 'Plumas County'],
  [95947, 95947, 'Plumas County'],
  [95956, 95956, 'Plumas County'],
  [95971, 95971, 'Plumas County'], // Quincy
  [95983, 95984, 'Plumas County'],
  [95904, 95999, 'Butte County'], // Chico / Oroville / Paradise
  [96021, 96021, 'Tehama County'], // Corning
  [96035, 96035, 'Tehama County'],
  [96055, 96055, 'Tehama County'], // Los Molinos
  [96080, 96080, 'Tehama County'], // Red Bluff
  [96090, 96090, 'Tehama County'],
  [96092, 96092, 'Tehama County'],
  [96027, 96027, 'Siskiyou County'],
  [96032, 96032, 'Siskiyou County'],
  [96038, 96039, 'Siskiyou County'],
  [96057, 96058, 'Siskiyou County'],
  [96064, 96064, 'Siskiyou County'],
  [96067, 96067, 'Siskiyou County'], // Mount Shasta
  [96094, 96094, 'Siskiyou County'], // Weed
  [96097, 96097, 'Siskiyou County'], // Yreka
  [96093, 96093, 'Trinity County'], // Weaverville
  [96041, 96041, 'Trinity County'],
  [96048, 96048, 'Trinity County'],
  [96052, 96052, 'Trinity County'],
  [96001, 96099, 'Shasta County'], // Redding / Anderson
  [96101, 96101, 'Modoc County'], // Alturas
  [96104, 96104, 'Modoc County'],
  [96108, 96108, 'Modoc County'],
  [96110, 96110, 'Modoc County'],
  [96112, 96112, 'Modoc County'],
  [96115, 96116, 'Modoc County'],
  [96134, 96134, 'Siskiyou County'],
  [96120, 96120, 'Alpine County'], // Markleeville
  [96103, 96103, 'Plumas County'], // Blairsden-Graeagle
  [96105, 96106, 'Plumas County'],
  [96122, 96122, 'Plumas County'], // Portola
  [96137, 96137, 'Plumas County'], // Westwood / Lake Almanor
  [96118, 96118, 'Sierra County'], // Loyalton
  [96124, 96126, 'Sierra County'],
  [96130, 96130, 'Lassen County'], // Susanville
  [96109, 96109, 'Lassen County'],
  [96113, 96114, 'Lassen County'],
  [96117, 96117, 'Lassen County'],
  [96119, 96119, 'Lassen County'],
  [96121, 96121, 'Lassen County'],
  [96123, 96123, 'Lassen County'],
  [96127, 96128, 'Lassen County'],
  [96132, 96132, 'Lassen County'],
  [96136, 96136, 'Lassen County'],
  [96150, 96158, 'El Dorado County'], // South Lake Tahoe
  [96160, 96162, 'Nevada County'], // Truckee
  [96140, 96148, 'Placer County'], // Tahoe City / Kings Beach / Olympic Valley
  [96107, 96107, 'Mono County'], // Coleville
  [96133, 96133, 'Mono County']  // Topaz
];

/**
 * Looks up an estimated California ad valorem property tax rate for a 5-digit CA ZIP code.
 * @param {string} zipInput
 * @returns {{ zip: string, county: string, rate: number, rateString: string } | null}
 */
export function lookupCAZipTaxRate(zipInput) {
  const digits = String(zipInput || '').replace(/\D/g, '');
  if (digits.length !== 5) return null;

  const zipNum = parseInt(digits, 10);
  if (zipNum < 90001 || zipNum > 96162) return null;

  for (let i = 0; i < CA_ZIP_RANGES.length; i++) {
    const [start, end, county, overrideRate] = CA_ZIP_RANGES[i];
    if (zipNum >= start && zipNum <= end) {
      const rate = overrideRate ?? CA_COUNTY_TAX_RATES[county] ?? 1.15;
      return {
        zip: digits,
        county,
        rate,
        rateString: rate.toFixed(2)
      };
    }
  }

  return null;
}
