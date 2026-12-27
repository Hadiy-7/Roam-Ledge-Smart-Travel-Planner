export interface PlaceSuggestion {
  name: string;
  state: string;
  kind: 'City' | 'Coastal' | 'Hill Station' | 'Heritage' | 'Pilgrimage' | 'Nature';
  aliases?: string[];
  highlights?: string;
}

export const PLACE_SUGGESTIONS: PlaceSuggestion[] = [
  { name: 'Bengaluru', state: 'Karnataka', kind: 'City', aliases: ['bangalore', 'blr'], highlights: 'Lalbagh, Cubbon Park, Vidhana Soudha' },
  { name: 'Pondicherry', state: 'Puducherry', kind: 'Coastal', aliases: ['puducherry', 'pondy'], highlights: 'Promenade Beach, Auroville, White Town' },
  { name: 'Mysuru', state: 'Karnataka', kind: 'Heritage', aliases: ['mysore'], highlights: 'Mysore Palace, Chamundi Hills, Brindavan Gardens' },
  { name: 'Chennai', state: 'Tamil Nadu', kind: 'Coastal', aliases: ['madras', 'maa'], highlights: 'Marina Beach, Kapaleeshwarar Temple, Mylapore' },
  { name: 'Hyderabad', state: 'Telangana', kind: 'City', aliases: ['hyd', 'secunderabad'], highlights: 'Charminar, Golconda Fort, Hussain Sagar' },
  { name: 'Kochi', state: 'Kerala', kind: 'Coastal', aliases: ['cochin', 'ernakulam'], highlights: 'Fort Kochi, Chinese Fishing Nets, Mattancherry' },
  { name: 'Goa', state: 'Goa', kind: 'Coastal', aliases: ['panaji', 'margao', 'madgaon', 'baga', 'calangute'], highlights: 'Baga Beach, Old Goa Churches, Chapora Fort' },
  { name: 'Panaji', state: 'Goa', kind: 'Coastal', aliases: ['panjim'], highlights: 'Fontainhas, Miramar Beach, Reis Magos Fort' },
  { name: 'Coorg', state: 'Karnataka', kind: 'Hill Station', aliases: ['madikeri', 'kodagu'], highlights: 'Abbey Falls, Raja Seat, Dubare Elephant Camp' },
  { name: 'Ooty', state: 'Tamil Nadu', kind: 'Hill Station', aliases: ['udhagamandalam', 'nilgiris'], highlights: 'Botanical Gardens, Ooty Lake, Doddabetta Peak' },
  { name: 'Kodaikanal', state: 'Tamil Nadu', kind: 'Hill Station', aliases: ['kodai'], highlights: 'Kodaikanal Lake, Coaker Walk, Pillar Rocks' },
  { name: 'Munnar', state: 'Kerala', kind: 'Hill Station', aliases: ['tea'], highlights: 'Eravikulam Park, Mattupetty Dam, Tea Museum' },
  { name: 'Wayanad', state: 'Kerala', kind: 'Nature', aliases: ['kalpetta'], highlights: 'Edakkal Caves, Banasura Dam, Soochipara Falls' },
  { name: 'Alleppey', state: 'Kerala', kind: 'Coastal', aliases: ['alappuzha', 'backwaters'], highlights: 'Alleppey Backwaters, Marari Beach, Lighthouse' },
  { name: 'Varkala', state: 'Kerala', kind: 'Coastal', aliases: ['cliff'], highlights: 'Varkala Cliff, Papanasam Beach, Kappil Lake' },
  { name: 'Thiruvananthapuram', state: 'Kerala', kind: 'Coastal', aliases: ['trivandrum', 'kovalam'], highlights: 'Kovalam Beach, Padmanabhaswamy Temple, Napier Museum' },
  { name: 'Hampi', state: 'Karnataka', kind: 'Heritage', aliases: ['hospet', 'hosapete'], highlights: 'Virupaksha Temple, Vittala Temple, Matanga Hill' },
  { name: 'Gokarna', state: 'Karnataka', kind: 'Coastal', aliases: ['om beach'], highlights: 'Om Beach, Kudle Beach, Mahabaleshwar Temple' },
  { name: 'Chikmagalur', state: 'Karnataka', kind: 'Hill Station', aliases: ['chikkamagaluru', 'coffee'], highlights: 'Mullayanagiri, Baba Budangiri, Hebbe Falls' },
  { name: 'Mangaluru', state: 'Karnataka', kind: 'Coastal', aliases: ['mangalore'], highlights: 'Panambur Beach, Kadri Temple, Tannirbhavi' },
  { name: 'Udupi', state: 'Karnataka', kind: 'Coastal', aliases: ['manipal', 'malpe'], highlights: 'Malpe Beach, Sri Krishna Temple, St. Mary Island' },
  { name: 'Coimbatore', state: 'Tamil Nadu', kind: 'City', aliases: ['kovai'], highlights: 'Adiyogi Statue, Marudhamalai, Brookefields' },
  { name: 'Madurai', state: 'Tamil Nadu', kind: 'Heritage', aliases: ['temple'], highlights: 'Meenakshi Temple, Thirumalai Nayakkar Mahal, Gandhi Museum' },
  { name: 'Mahabalipuram', state: 'Tamil Nadu', kind: 'Heritage', aliases: ['mamallapuram'], highlights: 'Shore Temple, Five Rathas, Arjuna Penance' },
  { name: 'Rameswaram', state: 'Tamil Nadu', kind: 'Pilgrimage', aliases: ['dhanushkodi'], highlights: 'Ramanathaswamy Temple, Pamban Bridge, Dhanushkodi' },
  { name: 'Kanyakumari', state: 'Tamil Nadu', kind: 'Coastal', aliases: ['cape comorin'], highlights: 'Vivekananda Rock, Sunset Point, Thiruvalluvar Statue' },
  { name: 'Thanjavur', state: 'Tamil Nadu', kind: 'Heritage', aliases: ['tanjore'], highlights: 'Brihadeeswarar Temple, Royal Palace, Saraswathi Mahal' },
  { name: 'Tirupati', state: 'Andhra Pradesh', kind: 'Pilgrimage', aliases: ['tirumala'], highlights: 'Sri Venkateswara Temple, Silathoranam, Kapila Theertham' },
  { name: 'Visakhapatnam', state: 'Andhra Pradesh', kind: 'Coastal', aliases: ['vizag'], highlights: 'RK Beach, Kailasagiri, Submarine Museum' },
  { name: 'Araku Valley', state: 'Andhra Pradesh', kind: 'Hill Station', aliases: ['araku'], highlights: 'Borra Caves, Coffee Museum, Padmapuram Gardens' },
  { name: 'Vijayawada', state: 'Andhra Pradesh', kind: 'City', aliases: ['bezawada'], highlights: 'Kanaka Durga Temple, Undavalli Caves, Prakasam Barrage' },
  { name: 'Mumbai', state: 'Maharashtra', kind: 'Coastal', aliases: ['bombay', 'bom'], highlights: 'Gateway of India, Marine Drive, Colaba' },
  { name: 'Pune', state: 'Maharashtra', kind: 'City', aliases: ['poona'], highlights: 'Shaniwar Wada, Aga Khan Palace, Sinhagad Fort' },
  { name: 'Lonavala', state: 'Maharashtra', kind: 'Hill Station', aliases: ['khandala'], highlights: 'Tiger Point, Bhushi Dam, Karla Caves' },
  { name: 'Mahabaleshwar', state: 'Maharashtra', kind: 'Hill Station', aliases: ['panchgani'], highlights: 'Arthur Seat, Venna Lake, Pratapgad Fort' },
  { name: 'Alibaug', state: 'Maharashtra', kind: 'Coastal', aliases: ['alibag'], highlights: 'Kolaba Fort, Alibaug Beach, Kashid Beach' },
  { name: 'Aurangabad', state: 'Maharashtra', kind: 'Heritage', aliases: ['chhatrapati sambhajinagar', 'ajanta', 'ellora'], highlights: 'Ellora Caves, Bibi Ka Maqbara, Ajanta Caves' },
  { name: 'Nashik', state: 'Maharashtra', kind: 'Pilgrimage', aliases: ['nasik'], highlights: 'Sula Vineyards, Trimbakeshwar, Panchavati' },
  { name: 'New Delhi', state: 'Delhi', kind: 'City', aliases: ['delhi', 'ncr', 'del'], highlights: 'India Gate, Qutub Minar, Humayun Tomb' },
  { name: 'Agra', state: 'Uttar Pradesh', kind: 'Heritage', aliases: ['taj'], highlights: 'Taj Mahal, Agra Fort, Fatehpur Sikri' },
  { name: 'Jaipur', state: 'Rajasthan', kind: 'Heritage', aliases: ['pink city'], highlights: 'Hawa Mahal, Amber Fort, City Palace' },
  { name: 'Udaipur', state: 'Rajasthan', kind: 'Heritage', aliases: ['lakes'], highlights: 'City Palace, Lake Pichola, Sajjangarh' },
  { name: 'Jodhpur', state: 'Rajasthan', kind: 'Heritage', aliases: ['blue city'], highlights: 'Mehrangarh Fort, Umaid Bhawan, Clock Tower' },
  { name: 'Jaisalmer', state: 'Rajasthan', kind: 'Heritage', aliases: ['golden city', 'desert'], highlights: 'Jaisalmer Fort, Sam Sand Dunes, Patwon Ki Haveli' },
  { name: 'Pushkar', state: 'Rajasthan', kind: 'Pilgrimage', aliases: ['ajmer'], highlights: 'Pushkar Lake, Brahma Temple, Savitri Hill' },
  { name: 'Varanasi', state: 'Uttar Pradesh', kind: 'Pilgrimage', aliases: ['banaras', 'kashi'], highlights: 'Dashashwamedh Ghat, Kashi Vishwanath, Sarnath' },
  { name: 'Lucknow', state: 'Uttar Pradesh', kind: 'Heritage', aliases: ['awadh'], highlights: 'Bara Imambara, Rumi Darwaza, Hazratganj' },
  { name: 'Rishikesh', state: 'Uttarakhand', kind: 'Nature', aliases: ['yoga'], highlights: 'Laxman Jhula, Triveni Ghat, River Rafting' },
  { name: 'Haridwar', state: 'Uttarakhand', kind: 'Pilgrimage', aliases: ['ganga'], highlights: 'Har Ki Pauri, Mansa Devi, Chandi Devi' },
  { name: 'Nainital', state: 'Uttarakhand', kind: 'Hill Station', aliases: ['kumaon'], highlights: 'Naini Lake, Snow View Point, Mall Road' },
  { name: 'Mussoorie', state: 'Uttarakhand', kind: 'Hill Station', aliases: ['dehradun'], highlights: 'Kempty Falls, Gun Hill, Camel Back Road' },
  { name: 'Dehradun', state: 'Uttarakhand', kind: 'Hill Station', aliases: ['doon'], highlights: 'Robber Cave, Sahastradhara, FRI' },
  { name: 'Shimla', state: 'Himachal Pradesh', kind: 'Hill Station', aliases: ['kufri'], highlights: 'The Ridge, Mall Road, Jakhoo Temple' },
  { name: 'Manali', state: 'Himachal Pradesh', kind: 'Hill Station', aliases: ['kullu', 'solang'], highlights: 'Solang Valley, Hadimba Temple, Old Manali' },
  { name: 'Dharamshala', state: 'Himachal Pradesh', kind: 'Hill Station', aliases: ['mcleodganj'], highlights: 'McLeod Ganj, Triund Trek, Dalai Lama Temple' },
  { name: 'Kasol', state: 'Himachal Pradesh', kind: 'Nature', aliases: ['parvati'], highlights: 'Parvati River, Chalal Trail, Tosh' },
  { name: 'Amritsar', state: 'Punjab', kind: 'Pilgrimage', aliases: ['golden temple'], highlights: 'Golden Temple, Jallianwala Bagh, Wagah Border' },
  { name: 'Chandigarh', state: 'Chandigarh', kind: 'City', aliases: ['tricity'], highlights: 'Rock Garden, Sukhna Lake, Rose Garden' },
  { name: 'Srinagar', state: 'Jammu & Kashmir', kind: 'Nature', aliases: ['kashmir', 'dal lake'], highlights: 'Dal Lake, Mughal Gardens, Shankaracharya Hill' },
  { name: 'Leh', state: 'Ladakh', kind: 'Nature', aliases: ['ladakh', 'pangong'], highlights: 'Pangong Lake, Shanti Stupa, Magnetic Hill' },
  { name: 'Kolkata', state: 'West Bengal', kind: 'City', aliases: ['calcutta', 'ccu'], highlights: 'Victoria Memorial, Howrah Bridge, Park Street' },
  { name: 'Darjeeling', state: 'West Bengal', kind: 'Hill Station', aliases: ['tea'], highlights: 'Tiger Hill, Batasia Loop, Toy Train' },
  { name: 'Gangtok', state: 'Sikkim', kind: 'Hill Station', aliases: ['sikkim'], highlights: 'MG Marg, Tsomgo Lake, Rumtek Monastery' },
  { name: 'Shillong', state: 'Meghalaya', kind: 'Nature', aliases: ['meghalaya', 'cherrapunji'], highlights: 'Umiam Lake, Elephant Falls, Police Bazar' },
  { name: 'Guwahati', state: 'Assam', kind: 'City', aliases: ['assam'], highlights: 'Kamakhya Temple, Brahmaputra Riverfront, Umananda' },
  { name: 'Ahmedabad', state: 'Gujarat', kind: 'City', aliases: ['amdavad'], highlights: 'Sabarmati Ashram, Adalaj Stepwell, Riverfront' },
  { name: 'Surat', state: 'Gujarat', kind: 'City', aliases: ['diamond city'], highlights: 'Dumas Beach, Surat Castle, Tapi Riverfront' },
  { name: 'Vadodara', state: 'Gujarat', kind: 'Heritage', aliases: ['baroda'], highlights: 'Laxmi Vilas Palace, Sayaji Baug, EME Temple' },
  { name: 'Indore', state: 'Madhya Pradesh', kind: 'City', aliases: ['sarafa'], highlights: 'Rajwada Palace, Sarafa Bazaar, Lal Bagh' },
  { name: 'Bhopal', state: 'Madhya Pradesh', kind: 'City', aliases: ['lakes'], highlights: 'Upper Lake, Van Vihar, Taj-ul-Masajid' },
  { name: 'Khajuraho', state: 'Madhya Pradesh', kind: 'Heritage', aliases: ['temples'], highlights: 'Western Group of Temples, Raneh Falls, Light Show' },
  { name: 'Bhubaneswar', state: 'Odisha', kind: 'Heritage', aliases: ['temple city'], highlights: 'Lingaraj Temple, Udayagiri Caves, Nandankanan' },
  { name: 'Puri', state: 'Odisha', kind: 'Coastal', aliases: ['konark'], highlights: 'Jagannath Temple, Puri Beach, Konark Sun Temple' },
  { name: 'Port Blair', state: 'Andaman & Nicobar', kind: 'Coastal', aliases: ['andaman', 'havelock'], highlights: 'Cellular Jail, Radhanagar Beach, Ross Island' },
  { name: 'Tiruchirappalli', state: 'Tamil Nadu', kind: 'Heritage', aliases: ['trichy'], highlights: 'Rockfort Temple, Srirangam, Kallanai Dam' },
  { name: 'Salem', state: 'Tamil Nadu', kind: 'City', aliases: ['yercaud'], highlights: 'Yercaud Lake, Pagoda Point, Kiliyur Falls' },
  { name: 'Yercaud', state: 'Tamil Nadu', kind: 'Hill Station', aliases: ['shevaroy'], highlights: 'Yercaud Lake, Lady Seat, Emerald Lake' },
  { name: 'Kabini', state: 'Karnataka', kind: 'Nature', aliases: ['nagarhole'], highlights: 'Kabini Safari, Backwaters, Nagarhole Forest' },
  { name: 'Badami', state: 'Karnataka', kind: 'Heritage', aliases: ['pattadakal'], highlights: 'Badami Cave Temples, Agastya Lake, Pattadakal' },
  { name: 'Tiruvannamalai', state: 'Tamil Nadu', kind: 'Pilgrimage', aliases: ['arunachala'], highlights: 'Arunachaleswarar Temple, Girivalam Path, Ramana Ashram' },
  { name: 'Vellore', state: 'Tamil Nadu', kind: 'Heritage', aliases: ['golden temple'], highlights: 'Vellore Fort, Sripuram Golden Temple, Jalakandeswarar' },
  { name: 'Warangal', state: 'Telangana', kind: 'Heritage', aliases: ['kakatiya'], highlights: 'Warangal Fort, Thousand Pillar Temple, Ramappa' },
  { name: 'Thrissur', state: 'Kerala', kind: 'Heritage', aliases: ['athirappilly'], highlights: 'Athirappilly Falls, Vadakkunnathan Temple, Shakthan Palace' },
  { name: 'Thekkady', state: 'Kerala', kind: 'Nature', aliases: ['periyar'], highlights: 'Periyar Lake, Spice Plantations, Wildlife Sanctuary' },
  { name: 'Kovalam', state: 'Kerala', kind: 'Coastal', aliases: ['beach'], highlights: 'Lighthouse Beach, Hawah Beach, Vizhinjam' },
];

export function searchPlaces(query: string, limit = 8): PlaceSuggestion[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return PLACE_SUGGESTIONS.slice(0, limit);
  }

  const scored: { place: PlaceSuggestion; score: number }[] = [];

  for (const place of PLACE_SUGGESTIONS) {
    const nameLower = place.name.toLowerCase();
    const stateLower = place.state.toLowerCase();
    const aliases = place.aliases || [];

    let score = 0;
    if (nameLower === q) score = 100;
    else if (nameLower.startsWith(q)) score = 90;
    else if (aliases.some((a) => a.startsWith(q))) score = 80;
    else if (nameLower.includes(q)) score = 70;
    else if (aliases.some((a) => a.includes(q))) score = 60;
    else if (stateLower.startsWith(q)) score = 50;
    else if (stateLower.includes(q)) score = 40;
    else if (place.kind.toLowerCase().includes(q)) score = 30;
    else if (place.highlights?.toLowerCase().includes(q)) score = 20;

    if (score > 0) {
      scored.push({ place, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || a.place.name.localeCompare(b.place.name))
    .slice(0, limit)
    .map((entry) => entry.place);
}
