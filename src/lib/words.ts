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

/** how long a notice stands, in milliseconds: long enough to be read, about 60 ms a letter */
export const noticeTime = (text: string): number => Math.min(9000, Math.max(4200, text.length * 60));
