/** Category -> words. Every word is unique across the whole list. */
export const WORDS: Record<string, string[]> = {
  Christmas: ["Santa Claus", "Reindeer", "Mistletoe", "Snowman", "Candy Cane", "Stocking", "Sleigh", "Elf", "Gingerbread House", "Ornament", "Eggnog", "Wreath", "Carol Singers", "Secret Santa"],
  Food: ["Pancake", "Pizza", "Sushi", "Biryani", "Samosa", "Burger", "Tacos", "Butter Chicken", "Ice Cream", "Popcorn", "Noodles", "Paratha", "Poutine", "Gulab Jamun"],
  Bollywood: ["Shah Rukh Khan", "Sholay", "3 Idiots", "Deepika Padukone", "Amitabh Bachchan", "Dilwale Dulhania Le Jayenge", "Lagaan", "Salman Khan", "Kabhi Khushi Kabhie Gham", "Dangal", "Priyanka Chopra", "Item Song", "Zindagi Na Milegi Dobara", "Hera Pheri"],
  Animals: ["Elephant", "Penguin", "Giraffe", "Kangaroo", "Octopus", "Peacock", "Squirrel", "Crocodile", "Dolphin", "Owl", "Camel", "Hedgehog"],
  Places: ["Airport", "Beach", "Hospital", "Library", "Cinema", "Gym", "Temple", "Casino", "Zoo", "Supermarket", "Museum", "Gas Station"],
  Sports: ["Cricket", "Ice Hockey", "Badminton", "Swimming", "Basketball", "Boxing", "Golf", "Kabaddi", "Skiing", "Tennis", "Bowling", "Surfing"],
  "Around the house": ["Pressure Cooker", "Vacuum Cleaner", "Pillow", "Toothbrush", "Mirror", "Fridge", "Umbrella", "Candle", "Remote Control", "Ladder", "Alarm Clock", "Washing Machine"],
  Jobs: ["Dentist", "Pilot", "Chef", "Firefighter", "Teacher", "Astronaut", "Barber", "Magician", "Plumber", "Lifeguard", "Detective", "Wedding Planner"],
  Travel: ["Paris", "Taj Mahal", "Dubai", "Niagara Falls", "Passport", "Road Trip", "Hawaii", "Suitcase", "Goa", "New York", "Cruise Ship", "Camping"],
  "Parties and music": ["Karaoke", "Bhangra", "DJ", "Guitar", "Birthday Cake", "Fireworks", "Balloon", "Tabla", "Disco Ball", "Champagne", "Selfie", "Dance Floor"],
};

export const WORD_ROWS = Object.entries(WORDS).flatMap(([category, list]) =>
  list.map((word) => ({ word, category })),
);
