const CATEGORIES = {
  marriage: "Marriage", birthday: "Birthday", mangala: "Mangala Snanam",
  engagement: "Engagement", entrance_gate: "Entrance Gate",
};

// Old uploads may still have an automatically generated title from another category.
function photoTitle(category, previous = "") {
  if (!Object.hasOwn(CATEGORIES, category)) return previous;
  const match = /^(.*?) decoration( [0-9]+)?$/.exec(previous);
  if (previous && (!match || !Object.values(CATEGORIES).includes(match[1]))) return previous;
  return CATEGORIES[category] + " decoration" + (match?.[2] || "");
}

module.exports = { CATEGORIES, photoTitle };
