/** a thing's name with its article: "an Iron Bar", "a Halberd" */
export const aName = (name: string): string => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;
