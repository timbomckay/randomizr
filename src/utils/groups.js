/** Kids are people under this age on the day of the draw. */
export const KID_AGE = 12;

/**
 * Age in whole years on a day, or undefined without a birthday.
 * @param {string | undefined} birthday YYYY-MM-DD, as a date input gives it
 * @param {Date} [day]
 */
export function ageOn(birthday, day = new Date()) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthday ?? "");
  if (!match) return undefined;
  const [year, month, date] = match.slice(1).map(Number);
  const hadBirthday =
    day.getMonth() + 1 > month || (day.getMonth() + 1 === month && day.getDate() >= date);
  return day.getFullYear() - year - (hadBirthday ? 0 : 1);
}

/**
 * Under 12 today. Someone with no birthday counts as a grown-up.
 * @param {import("./storage.js").Person} person
 * @param {Date} [day]
 */
export function isKid(person, day) {
  const age = ageOn(person.birthday, day);
  return age !== undefined && age < KID_AGE;
}

/**
 * The groups that draw one after another: kids, then everyone else. With
 * kids first off, or no kids, everyone is one group. Empty groups are left
 * out.
 * @param {import("./storage.js").Person[]} people
 * @param {boolean} kidsFirst
 * @param {Date} [day]
 * @returns {import("./storage.js").Person[][]}
 */
export function groupsOf(people, kidsFirst, day) {
  if (!kidsFirst) return [people];
  const kids = people.filter((p) => isKid(p, day));
  const rest = people.filter((p) => !isKid(p, day));
  return [kids, rest].filter((group) => group.length > 0);
}

/**
 * Oldest first, then anyone without a birthday, by name.
 * @param {import("./storage.js").Person[]} people
 */
export function byBirth(people) {
  return [...people].sort((a, b) => {
    if (a.birthday && b.birthday) return a.birthday.localeCompare(b.birthday);
    if (a.birthday || b.birthday) return a.birthday ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}
