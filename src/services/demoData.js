// Demo venues and events for seedService. All names are made up.

// Front rows are Premium, back rows are Regular. 8 rows of 12 seats. Prices in paise.
const tiers = (premiumPaise, regularPaise) => [
  { category: 'Premium', pricePaise: premiumPaise, rows: ['A', 'B', 'C'], seatsPerRow: 12 },
  { category: 'Regular', pricePaise: regularPaise, rows: ['D', 'E', 'F', 'G', 'H'], seatsPerRow: 12 },
];

const VENUES = {
  harbour: { name: 'Harbour Hall', city: 'Mumbai', sections: tiers(250000, 80000) },
  laughLane: { name: 'Laugh Lane Club', city: 'Mumbai', sections: tiers(99900, 49900) },
  seaside: { name: 'Seaside Arena', city: 'Mumbai', sections: tiers(350000, 120000) },
  garden: { name: 'Garden Theatre', city: 'Delhi', sections: tiers(250000, 80000) },
  capital: { name: 'Capital Convention Centre', city: 'Delhi', sections: tiers(149900, 59900) },
  fort: { name: 'Fort View Stadium', city: 'Delhi', sections: tiers(300000, 90000) },
  techPark: { name: 'Lakeside Tech Park Auditorium', city: 'Bengaluru', sections: tiers(129900, 49900) },
  banyan: { name: 'Banyan Tree Amphitheatre', city: 'Bengaluru', sections: tiers(220000, 75000) },
  silkRoute: { name: 'Silk Route Studio', city: 'Bengaluru', sections: tiers(79900, 39900) },
  hillside: { name: 'Hillside Open Air', city: 'Pune', sections: tiers(180000, 70000) },
  oldTown: { name: 'Old Town Playhouse', city: 'Pune', sections: tiers(89900, 34900) },
  pearl: { name: 'Pearl City Hall', city: 'Hyderabad', sections: tiers(200000, 75000) },
  deccan: { name: 'Deccan Sports Dome', city: 'Hyderabad', sections: tiers(280000, 85000) },
};

// inDays: days after the server start that creates the event. time: Indian time
const EVENTS = [
  { venue: VENUES.laughLane, category: 'comedy', name: 'Local Train Tales: Stand-up Special', inDays: 5, time: '20:00' },
  { venue: VENUES.techPark, category: 'tech', name: 'Scaling Node.js in Production', inDays: 8, time: '10:30' },
  { venue: VENUES.garden, category: 'theatre', name: 'The Last Haveli', inDays: 11, time: '19:00' },
  { venue: VENUES.hillside, category: 'music', name: 'Monsoon Folk Collective', inDays: 14, time: '18:30' },
  { venue: VENUES.deccan, category: 'sports', name: 'City Badminton Finals', inDays: 17, time: '16:00' },
  { venue: VENUES.seaside, category: 'sports', name: 'Kabaddi Night: Mumbai vs Pune', inDays: 20, time: '19:30' },
  { venue: VENUES.silkRoute, category: 'comedy', name: 'Traffic Jam: Improv Comedy', inDays: 23, time: '20:30' },
  { venue: VENUES.capital, category: 'tech', name: 'Practical AI for Developers', inDays: 26, time: '11:00' },
  { venue: VENUES.harbour, category: 'music', name: 'Indie Music Night', inDays: 30, time: '19:30' },
  { venue: VENUES.pearl, category: 'music', name: 'Sufi Evening by the Lake', inDays: 33, time: '19:00' },
  { venue: VENUES.oldTown, category: 'theatre', name: 'Tea for Two Strangers', inDays: 36, time: '18:00' },
  { venue: VENUES.banyan, category: 'music', name: 'Garden City Jazz Festival', inDays: 40, time: '17:30' },
  { venue: VENUES.fort, category: 'sports', name: 'Capital Boxing Championship', inDays: 44, time: '18:30' },
  { venue: VENUES.pearl, category: 'comedy', name: 'Biryani and Bad Jokes', inDays: 48, time: '20:00' },
  { venue: VENUES.harbour, category: 'theatre', name: 'Letters from Platform 9', inDays: 52, time: '19:00' },
  { venue: VENUES.oldTown, category: 'comedy', name: 'Engineering Dropouts Live', inDays: 56, time: '20:00' },
  { venue: VENUES.garden, category: 'comedy', name: 'Stand-up Comedy Evening', inDays: 60, time: '20:00' },
  { venue: VENUES.techPark, category: 'tech', name: 'Databases Under Pressure: MySQL Deep Dive', inDays: 65, time: '10:00' },
  { venue: VENUES.deccan, category: 'sports', name: 'Deccan Table Tennis Open', inDays: 70, time: '15:00' },
  { venue: VENUES.fort, category: 'music', name: 'Winter Rock Fest', inDays: 75, time: '18:00' },
  { venue: VENUES.hillside, category: 'tech', name: 'Pune Cloud and DevOps Meetup', inDays: 80, time: '11:00' },
  { venue: VENUES.banyan, category: 'theatre', name: 'A Midsummer Night in Malleshwaram', inDays: 85, time: '19:00' },
  { venue: VENUES.harbour, category: 'music', name: 'Classical Concert', inDays: 90, time: '19:00' },
  { venue: VENUES.pearl, category: 'theatre', name: 'The Clockmaker of Charminar', inDays: 95, time: '18:30' },
  { venue: VENUES.capital, category: 'tech', name: 'Women in Engineering Summit', inDays: 100, time: '09:30' },
];

module.exports = { EVENTS };
