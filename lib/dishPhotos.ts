const FOOD_IMAGE_MAP: Record<string, string> = {
  dosa: "/images/food/dosa.jpg",
  idli: "/images/food/idli.jpg",
  biryani: "/images/food/biryani.jpg",
  thali: "/images/food/thali.jpg",
  paneer: "/images/food/paneer.jpg",
  samosa: "/images/food/samosa.jpg",
  coffee: "/images/food/coffee.jpg",
  cappuccino: "/images/food/cappuccino.jpg",
  sandwich: "/images/food/sandwich.jpg",
  dalrice: "/images/food/dal-rice.jpg",
  poha: "/images/food/poha.jpg",
  omelette: "/images/food/omelette.jpg",
  chai: "/images/food/chai.jpg",
  lassi: "/images/food/mango-lassi.jpg",
  juice: "/images/food/iced-tea.jpg",
  noodles: "/images/food/maggi.jpg",
  roll: "/images/food/kathi-roll.jpg",
  dessert: "/images/food/brownie.jpg",
  paratha: "/images/food/paratha.jpg",
  croissant: "/images/food/croissant.jpg",
  rajma: "/images/food/rajma-chawal.jpg",
  eggcurry: "/images/food/egg-curry.jpg",
  shake: "/images/food/protein-shake.jpg",
  sprouts: "/images/food/sprouts-bowl.jpg",
  eggtoast: "/images/food/boiled-egg-toast.jpg",
};

const NAME_KEYWORD_RULES: Array<[RegExp, string]> = [
  [/iced\s*tea|lemon.*tea|lime.*cooler|electrolyte|nimbu/i, "/images/food/iced-tea.jpg"],
  [/masala\s*chai|cutting\s*chai|\bchai\b|\btea\b/i, "/images/food/chai.jpg"],
  [/cappuccino|espresso|latte/i, "/images/food/cappuccino.jpg"],
  [/cold\s*coffee|iced\s*coffee|\bcoffee\b/i, "/images/food/coffee.jpg"],
  [/mango\s*lassi|\blassi\b/i, "/images/food/mango-lassi.jpg"],
  [/protein\s*shake|banana.*shake|smoothie|milkshake/i, "/images/food/protein-shake.jpg"],
  [/\bdosa\b/i, "/images/food/dosa.jpg"],
  [/\bidli\b/i, "/images/food/idli.jpg"],
  [/\bpoha\b/i, "/images/food/poha.jpg"],
  [/paratha/i, "/images/food/paratha.jpg"],
  [/boiled\s*egg/i, "/images/food/boiled-egg-toast.jpg"],
  [/egg\s*curry/i, "/images/food/egg-curry.jpg"],
  [/omelette|omelet/i, "/images/food/omelette.jpg"],
  [/biryani/i, "/images/food/biryani.jpg"],
  [/rajma/i, "/images/food/rajma-chawal.jpg"],
  [/dal\s*rice|\bdal\b/i, "/images/food/dal-rice.jpg"],
  [/thali/i, "/images/food/thali.jpg"],
  [/paneer/i, "/images/food/paneer.jpg"],
  [/maggi|noodle/i, "/images/food/maggi.jpg"],
  [/kathi\s*roll|\broll\b|\bwrap\b/i, "/images/food/kathi-roll.jpg"],
  [/samosa/i, "/images/food/samosa.jpg"],
  [/sandwich/i, "/images/food/sandwich.jpg"],
  [/croissant/i, "/images/food/croissant.jpg"],
  [/brownie|chocolate|cake/i, "/images/food/brownie.jpg"],
  [/sprout|corn\s*bowl|salad/i, "/images/food/sprouts-bowl.jpg"],
];

export function resolveDishImage(
  iconKey?: string | null,
  explicitImage?: string | null,
  dishName?: string | null
): string | null {
  if (explicitImage && explicitImage.trim()) {
    return explicitImage;
  }
  if (dishName) {
    for (const [pattern, imgPath] of NAME_KEYWORD_RULES) {
      if (pattern.test(dishName)) {
        return imgPath;
      }
    }
  }
  if (iconKey) {
    const mapped = FOOD_IMAGE_MAP[iconKey.toLowerCase()];
    if (mapped) return mapped;
  }
  return null;
}
