/** a thing's name with its article: "an Iron Bar", "a Halberd" */
export const aName = (name: string): string => `${/^([aeiou]|herb)/i.test(name) ? 'an' : 'a'} ${name}`; // (an herb, in American)

/** a thing's name where there is one of it: "the Defense Catapult", but "Richard's Cannon" */
export const theName = (name: string): string => (/'s /.test(name) ? name : `the ${name}`);

/** ...and as one speaks of it, without which of its kind it is: "the Castle Wall" for the "Castle Wall (Plain)" */
export const spokenName = (name: string): string => theName(name.replace(/ \(.*\)$/, ''));

/** "the Reed Wolves" at the head of a sentence */
export const capital = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

/** so many of something: "1 second", "24 seconds", "3 other wolves" (`more`, where that is no plain s) */
export const counted = (many: number, one: string, more = `${one}s`): string => `${many} ${many === 1 ? one : more}`;

/** more of the same: "Flawed Rubies", "Iron Bars" */
export const several = (one: string): string => `${one.replace(/y$/, 'ie')}s`;

/** names after one another: "Anna", "Anna and Bram", "Anna, Bram and Cole" */
export const listed = (names: string[]): string => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? '');

/** a place's name within a sentence: "Claim the King's Approach" */
export const inSentence = (name: string): string => name.replace(/^The /, 'the ');

/** A line of a plate over the world holds so many letters of a name: more would not fit beside what else stands there in a small
 *  window. */
export const ONE_LINE = 11;
/** A long name in two lines, cut where they come out as nearly alike as its words allow: "The King's" and "Approach". */
export function inLines(name: string): string[] {
  const words = name.split(' '), longer = (lines: string[]) => Math.max(...lines.map((line) => line.length));
  if (name.length <= ONE_LINE || words.length < 2) return [name];
  return words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]).reduce((best, cut) => (longer(cut) < longer(best) ? cut : best));
}

/** how long a notice stands, in milliseconds: long enough to be read, about 60 ms a letter */
export const noticeTime = (text: string): number => Math.min(9000, Math.max(4200, text.length * 60));
