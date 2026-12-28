/** a thing's name with its article: "an Iron Bar", "a Halberd" */
export const aName = (name: string): string => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;

/** a thing's name where there is one of it: "the Defense Catapult", but "Richard's Cannon" */
export const theName = (name: string): string => (/'s /.test(name) ? name : `the ${name}`);

/** "the Reed Wolves" at the head of a sentence */
export const capital = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

/** so many of something: "1 second", "24 seconds", "3 other wolves" (`more`, where that is no plain s) */
export const counted = (many: number, one: string, more = `${one}s`): string => `${many} ${many === 1 ? one : more}`;

/** a place's name within a sentence: "Claim the King's Approach" */
export const inSentence = (name: string): string => name.replace(/^The /, 'the ');
