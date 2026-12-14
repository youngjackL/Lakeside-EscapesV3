export const INITIAL_PROPERTIES: any[] = [
  {
    id: 'naivasha-01',
    title: 'Acacia Shore Glass Villa',
    subtitle: 'Architectural lakefront villa with private jetty & heated infinity pool',
    zone: 'Moi South Lake Rd',
    exactLocation: 'Moi South Lake Rd, 4km past Kongoni',
    distanceInfo: 'Direct Lake Naivasha frontage',
    category: 'Lakefront',
    tags: ['Lakefront', 'Heated Pools', 'Direct Host', 'Group Villas'],
    priceKES: 28500,
    comparePlatformPriceKES: 33400,
    rating: 4.96,
    reviewsCount: 84,
    isGuestFavorite: true,
    isDirectHost: true,
    bestValue: false,
    priceDrop: true,
    maxGuests: 8,
    bedrooms: 4,
    beds: 4,
    baths: 4.5,
    coords: { x: 34, y: 66 }, // Percentage coordinates on custom Lake Naivasha SVG map
    host: {
      name: 'Wanjiku & David',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
      isSuperhost: true,
      yearsHosting: 6,
      responseTime: 'Within 15 mins',
      phone: '+254 712 345 678',
      bio: 'Nairobi architects who fell in love with yellow-barked acacias and hippo sunsets on South Lake Road.'
    },
    images: [
      'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1576013551627-0cc20b96c2a7?auto=format&fit=crop&w=1200&q=80'
    ],
    description:
      'Set amidst ancient fever trees along the tranquil shores of Lake Naivasha, Acacia Shore Glass Villa blends floor-to-ceiling frameless glass with warm Kenyan cedar. Watch zebras graze on the lawn at dawn and enjoy private sunset sundowners by the heated rim-flow pool.',
    amenities: [
      { name: 'Starlink High-Speed Wi-Fi (180 Mbps)', icon: 'wifi', category: 'Connectivity' },
      { name: 'Heated Rim-Flow Pool', icon: 'waves', category: 'Outdoors' },
      { name: 'Solar + Automatic Backup Generator', icon: 'zap', category: 'Essentials' },
      { name: 'Electric Hippo Perimeter Fence & 24/7 Askari', icon: 'shield', category: 'Safety' },
      { name: 'Private Chef Kitchen & Pizza Oven', icon: 'utensils', category: 'Dining' },
      { name: 'Lakeside Sunken Firepit', icon: 'flame', category: 'Outdoors' }
    ],
    reviews: [
      {
        author: 'Njeri M.',
        location: 'Nairobi, Kenya',
        date: 'October 2026',
        rating: 5,
        text: 'Hands down the best weekend stay in Vasha! Booking direct saved us over KES 9,000 in platform fees, and Chef Kamau made incredible grilled tilapia.'
      },
      {
        author: 'Liam O.',
        location: 'London, UK',
        date: 'September 2026',
        rating: 5,
        text: 'Waking up to giraffes right outside the glass bedroom wall was surreal. Starlink worked flawlessly for remote calls.'
      }
    ]
  },
  {
    id: 'naivasha-02',
    title: 'Oloidien Sunset A-Frame',
    subtitle: 'Nordic-inspired timber cabin overlooking Little Lake Oloidien',
    zone: 'Oloidien',
    exactLocation: 'Oloidien Bay Ridge, South Lake',
    distanceInfo: '400m from Oloidien Flamingo Bay',
    category: 'A-Frames',
    tags: ['A-Frames', 'Lakefront', 'Direct Host', 'Pet Friendly'],
    priceKES: 14500,
    comparePlatformPriceKES: 17200,
    rating: 4.92,
    reviewsCount: 112,
    isGuestFavorite: true,
    isDirectHost: true,
    bestValue: true,
    priceDrop: false,
    maxGuests: 4,
    bedrooms: 2,
    beds: 2,
    baths: 2,
    coords: { x: 22, y: 74 },
    host: {
      name: 'Tariq Hassan',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80',
      isSuperhost: true,
      yearsHosting: 4,
      responseTime: 'Within 10 mins',
      phone: '+254 722 987 654',
      bio: 'Outdoor enthusiast & coffee roaster hosting travelers exploring Hell’s Gate and Oloidien.'
    },
    images: [
      'https://images.unsplash.com/photo-1587061949409-02df41d5e562?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1542718610-a1d656d1884c?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1510798831971-661eb04b3739?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1449158743715-0a90ebb6d2d8?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1505691938895-1758d7feb511?auto=format&fit=crop&w=1200&q=80'
    ],
    description:
      'Tucked quietly away from the busy main road near Oloidien Bay, this handcrafted cypress A-Frame offers panoramic views of flamingos gathering on the soda bay below and dramatic sunsets behind the Mau Escarpment.',
    amenities: [
      { name: 'Starlink Wi-Fi & Loft Workspace', icon: 'wifi', category: 'Connectivity' },
      { name: 'Outdoor Cedar Hot Tub', icon: 'waves', category: 'Outdoors' },
      { name: 'Pet-Friendly Fenced Garden', icon: 'dog', category: 'Features' },
      { name: 'Full Solar Power Backup', icon: 'zap', category: 'Essentials' },
      { name: 'Stargazing Deck & Firepit', icon: 'flame', category: 'Outdoors' }
    ],
    reviews: [
      {
        author: 'Amina K.',
        location: 'Westlands, Nairobi',
        date: 'November 2026',
        rating: 5,
        text: 'Cozy, spotless, and super private. We brought our golden retriever and loved the quiet walks near Oloidien.'
      }
    ]
  },
  {
    id: 'naivasha-03',
    title: 'Sanctuary Farm Bush Cottage',
    subtitle: 'Stone & thatch heritage cottage inside private wildlife conservancy',
    zone: 'Crescent Island',
    exactLocation: 'Sanctuary Farm, Moi South Lake Rd',
    distanceInfo: 'Walking distance to Crescent Island jetty',
    category: 'Bush & Safari',
    tags: ['Bush & Safari', 'Pet Friendly', 'Direct Host'],
    priceKES: 18000,
    comparePlatformPriceKES: 21500,
    rating: 4.89,
    reviewsCount: 67,
    isGuestFavorite: true,
    isDirectHost: true,
    bestValue: false,
    priceDrop: true,
    maxGuests: 5,
    bedrooms: 2,
    beds: 3,
    baths: 2,
    coords: { x: 64, y: 54 },
    host: {
      name: 'Claire & Mwangi',
      avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=200&q=80',
      isSuperhost: true,
      yearsHosting: 8,
      responseTime: 'Within 30 mins',
      phone: '+254 733 111 222',
      bio: 'Conservation hosts offering horse riding, walking safaris, and peaceful farm stays.'
    },
    images: [
      'https://images.unsplash.com/photo-1499793983690-e29da59ef1c2?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1518780664697-55e3ad937233?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1200&q=80'
    ],
    description:
      'Experience classic Rift Valley charm in a restored volcanic-stone cottage surrounded by free-roaming giraffe, waterbuck, and impala. Includes complimentary guided morning nature walks and discounted Crescent Island boat transfers.',
    amenities: [
      { name: 'Direct Boat Access to Crescent Island', icon: 'waves', category: 'Activities' },
      { name: 'Wood-Burning Indoor Fireplace', icon: 'flame', category: 'Comfort' },
      { name: 'High-Speed Fiber/Starlink Wi-Fi', icon: 'wifi', category: 'Connectivity' },
      { name: '24/7 Conservancy Ranger Patrol', icon: 'shield', category: 'Safety' },
      { name: 'Private Veranda BBQ & Boma', icon: 'utensils', category: 'Dining' }
    ],
    reviews: [
      {
        author: 'Brian T.',
        location: 'Karen, Nairobi',
        date: 'October 2026',
        rating: 4.9,
        text: 'Kids couldn’t believe giraffes walked 10 meters from the breakfast table. Super cozy fireplace at night.'
      }
    ]
  },
  {
    id: 'naivasha-04',
    title: 'Longonot Crater View Manor',
    subtitle: 'Expansive 5-bedroom group estate facing Mt. Longonot caldera',
    zone: 'Mount Longonot',
    exactLocation: 'Kedong-Longonot Ridge, Maai Mahiu Rd',
    distanceInfo: '8 mins to Mt. Longonot Gate',
    category: 'Group Villas',
    tags: ['Group Villas', 'Longonot View', 'Heated Pools', 'Direct Host'],
    priceKES: 36000,
    comparePlatformPriceKES: 42800,
    rating: 4.95,
    reviewsCount: 53,
    isGuestFavorite: true,
    isDirectHost: true,
    bestValue: false,
    priceDrop: false,
    maxGuests: 12,
    bedrooms: 5,
    beds: 7,
    baths: 5,
    coords: { x: 76, y: 78 },
    host: {
      name: 'Kamau Estates',
      avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=80',
      isSuperhost: true,
      yearsHosting: 5,
      responseTime: 'Within 20 mins',
      phone: '+254 711 444 888',
      bio: 'Dedicated family retreat hosts specializing in large group getaways and corporate offsites.'
    },
    images: [
      'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1583608205776-bfd35f0d9f83?auto=format&fit=crop&w=1200&q=80'
    ],
    description:
      'Designed for unforgettable family reunions, chamas, and executive retreats. Enjoy uninterrupted sunrise views over Mount Longonot, a solar-heated lap pool, outdoor nyama choma pavilion, and 2 acres of manicured fever-tree gardens.',
    amenities: [
      { name: 'Solar Heated Pool & Sun Loungers', icon: 'waves', category: 'Outdoors' },
      { name: 'Nyama Choma Boma & Outdoor Bar', icon: 'utensils', category: 'Dining' },
      { name: 'Enterprise Starlink Mesh Wi-Fi', icon: 'wifi', category: 'Connectivity' },
      { name: 'Full Solar + Silent Diesel Backup', icon: 'zap', category: 'Essentials' },
      { name: 'Secure Parking for 6 Vehicles', icon: 'car', category: 'Parking' }
    ],
    reviews: [
      {
        author: 'Grace W.',
        location: 'Kilimani, Nairobi',
        date: 'November 2026',
        rating: 5,
        text: 'Hosted 10 friends for a 30th birthday weekend. Huge bedrooms, warm pool even at night, and zero extra booking charges!'
      }
    ]
  },
  {
    id: 'naivasha-05',
    title: 'Kedong Gorge Luxury Glamping Dome',
    subtitle: 'Stargazing geodesic tent with private plunge tub & cliff views',
    zone: 'Mount Longonot',
    exactLocation: 'Kedong Ranch Escarpment',
    distanceInfo: '12 mins from Hell’s Gate Olkaria',
    category: 'Glamping',
    tags: ['Glamping', 'Longonot View', 'Bush & Safari'],
    priceKES: 16500,
    comparePlatformPriceKES: 19200,
    rating: 4.91,
    reviewsCount: 41,
    isGuestFavorite: false,
    isDirectHost: false,
    bestValue: true,
    priceDrop: true,
    maxGuests: 2,
    bedrooms: 1,
    beds: 1,
    baths: 1,
    coords: { x: 46, y: 84 },
    host: {
      name: 'Rift Eco-Camps',
      avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=200&q=80',
      isSuperhost: false,
      yearsHosting: 3,
      responseTime: 'Within 1 hr',
      phone: '+254 700 555 333',
      bio: 'Low-impact off-grid glamping pioneers across the Great Rift Valley.'
    },
    images: [
      'https://images.unsplash.com/photo-1523987355523-c7b5b0dd90a7?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1478131143081-80f7f84ca84d?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1537905569824-f89f14cceb68?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1517824806704-9040b037703b?auto=format&fit=crop&w=1200&q=80'
    ],
    description:
      'Fall asleep under the Milky Way inside a climate-controlled geodesic dome perched above Kedong Valley. Features a king canopy bed, private outdoor copper soaking tub, and complimentary mountain bikes for Hell’s Gate trails.',
    amenities: [
      { name: 'Panoramic Stargazing Roof Window', icon: 'sun', category: 'Experience' },
      { name: 'Private Wood-Fired Plunge Tub', icon: 'waves', category: 'Outdoors' },
      { name: '100% Off-Grid Solar & Rainwater', icon: 'zap', category: 'Eco' },
      { name: 'Starlink Mini Wi-Fi', icon: 'wifi', category: 'Connectivity' }
    ],
    reviews: [
      {
        author: 'Kevin N.',
        location: 'Nairobi, Kenya',
        date: 'September 2026',
        rating: 4.9,
        text: 'Incredible anniversary surprise. Watching the mist lift off Longonot from the deck was magical.'
      }
    ]
  },
  {
    id: 'naivasha-06',
    title: 'Crescent Cove Boathouse',
    subtitle: 'Private lagoon waterfront retreat with kayaks & sunset deck',
    zone: 'Crescent Island',
    exactLocation: 'Crescent Peninsula, North-East Shore',
    distanceInfo: 'Private lagoon access',
    category: 'Lakefront',
    tags: ['Lakefront', 'Direct Host', 'Bush & Safari'],
    priceKES: 22000,
    comparePlatformPriceKES: 25800,
    rating: 4.94,
    reviewsCount: 78,
    isGuestFavorite: true,
    isDirectHost: true,
    bestValue: false,
    priceDrop: false,
    maxGuests: 6,
    bedrooms: 3,
    beds: 3,
    baths: 3,
    coords: { x: 58, y: 44 },
    host: {
      name: 'Capt. Peter & Sarah',
      avatar: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=200&q=80',
      isSuperhost: true,
      yearsHosting: 7,
      responseTime: 'Within 15 mins',
      phone: '+254 720 888 999',
      bio: 'Lake Naivasha boat captains & birdwatching guides.'
    },
    images: [
      'https://images.unsplash.com/photo-1499696010180-025ef6e1a8f9?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1512915922686-57c11dde9b6b?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1507089947368-19c1da9775ae?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1600047509807-ba8f99d2cdde?auto=format&fit=crop&w=1200&q=80'
    ],
    description:
      'Built directly over a sheltered papyrus lagoon frequented by fish eagles and kingfishers. Includes 2 tandem kayaks, a sunset birdwatching tower, and fresh organic produce from our lakeside kitchen garden.',
    amenities: [
      { name: 'Complimentary Kayaks & Life Jackets', icon: 'waves', category: 'Activities' },
      { name: 'Starlink Wi-Fi & Smart TV', icon: 'wifi', category: 'Connectivity' },
      { name: 'Hippo-Safe Elevated Deck & Fence', icon: 'shield', category: 'Safety' },
      { name: 'Solar Inverter Power Backup', icon: 'zap', category: 'Essentials' }
    ],
    reviews: [
      {
        author: 'Sophie L.',
        location: 'Amsterdam, NL',
        date: 'October 2026',
        rating: 5,
        text: 'Birdwatchers paradise! Saw 40+ species right from the veranda coffee table.'
      }
    ]
  },
  {
    id: 'naivasha-07',
    title: 'Kihoto Modern Lakeview Penthouse',
    subtitle: 'Sleek 2-bedroom apartment 5 mins from Naivasha Town & Buffalo Mall',
    zone: 'Kihoto/Town',
    exactLocation: 'Kihoto Lakeview Ridge, Naivasha Town',
    distanceInfo: '5 mins to Buffalo Mall & SGR',
    category: 'Direct Host',
    tags: ['Direct Host', 'Longonot View'],
    priceKES: 7800,
    comparePlatformPriceKES: 9500,
    rating: 4.82,
    reviewsCount: 95,
    isGuestFavorite: false,
    isDirectHost: true,
    bestValue: true,
    priceDrop: true,
    maxGuests: 4,
    bedrooms: 2,
    beds: 2,
    baths: 2,
    coords: { x: 67, y: 27 },
    host: {
      name: 'Faith Muthoni',
      avatar: 'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=200&q=80',
      isSuperhost: true,
      yearsHosting: 4,
      responseTime: 'Within 5 mins',
      phone: '+254 790 123 456',
      bio: 'Naivasha local entrepreneur offering spotless, high-value workcation stays.'
    },
    images: [
      'https://images.unsplash.com/photo-1502672023488-70e25813eb80?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1560185007-cde436f6a4d0?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1484154218962-a197022b5858?auto=format&fit=crop&w=1200&q=80'
    ],
    description:
      'Ideal for quick weekend stops, WRC Safari Rally fans, or remote workers. Features a private rooftop balcony with sweeping views across Lake Naivasha to Mount Longonot, fast fiber internet, and 24/7 guarded basement parking.',
    amenities: [
      { name: '100 Mbps Fiber + Backup Router', icon: 'wifi', category: 'Connectivity' },
      { name: '24/7 Guarded Compound & CCTV', icon: 'shield', category: 'Safety' },
      { name: 'Dedicated Ergonomic Desk', icon: 'sun', category: 'Work' },
      { name: 'Automatic Inverter Backup', icon: 'zap', category: 'Essentials' }
    ],
    reviews: [
      {
        author: 'Dennis O.',
        location: 'Nakuru, Kenya',
        date: 'November 2026',
        rating: 4.8,
        text: 'Unbeatable price for the cleanliness and view. Easy M-Pesa checkout and instant check-in.'
      }
    ]
  },
  {
    id: 'naivasha-08',
    title: 'Hippo Point Heritage Homestead',
    subtitle: 'Iconic yellow-acacia estate with heated pool & private chef staff',
    zone: 'Moi South Lake Rd',
    exactLocation: 'Hippo Point Corridor, Moi South Lake Rd',
    distanceInfo: 'Private Lake & Oloidien access',
    category: 'Group Villas',
    tags: ['Group Villas', 'Lakefront', 'Heated Pools', 'Bush & Safari', 'Pet Friendly'],
    priceKES: 45000,
    comparePlatformPriceKES: 53500,
    rating: 4.98,
    reviewsCount: 39,
    isGuestFavorite: true,
    isDirectHost: true,
    bestValue: false,
    priceDrop: false,
    maxGuests: 10,
    bedrooms: 5,
    beds: 6,
    baths: 5,
    coords: { x: 28, y: 69 },
    host: {
      name: 'Njoroge & Elena',
      avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=200&q=80',
      isSuperhost: true,
      yearsHosting: 9,
      responseTime: 'Within 15 mins',
      phone: '+254 715 777 000',
      bio: 'Hospitality curators preserving classic Rift Valley architecture.'
    },
    images: [
      'https://images.unsplash.com/photo-1600585154363-67eb9e2e2099?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1600607687644-c7171b42498f?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1600566752355-35792bedcfea?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1598928506311-c55ded91a20c?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1575517111478-7f6afd0973db?auto=format&fit=crop&w=1200&q=80'
    ],
    description:
      'Set on 5 private acres between Lake Naivasha and Oloidien Bay, Hippo Point Heritage Homestead offers timeless luxury: wrap-around verandas, a 20-meter heated lap pool, resident colobus monkeys, and full housekeeping staff included.',
    amenities: [
      { name: '20m Heated Lap Pool', icon: 'waves', category: 'Outdoors' },
      { name: 'Daily Housekeeping Included', icon: 'sparkles', category: 'Service' },
      { name: 'Starlink Wi-Fi Throughout Estate', icon: 'wifi', category: 'Connectivity' },
      { name: 'Full Solar + Generator Grid', icon: 'zap', category: 'Essentials' },
      { name: 'Pet-Friendly 5-Acre Grounds', icon: 'dog', category: 'Features' }
    ],
    reviews: [
      {
        author: 'Dr. Muthoni K.',
        location: 'Muthaiga, Nairobi',
        date: 'October 2026',
        rating: 5,
        text: 'Pure magic. Colobus monkeys in the fever trees, heated pool for the kids, and seamless direct booking.'
      }
    ]
  }
];
