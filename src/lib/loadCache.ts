// Things that take a load, and are wanted again and again: a model, an animation.

/** Loads each thing once, and keeps it; `keyOf` tells one from another where they are asked for by more than a name. One
 *  that would not load is tried again when it is next asked for: a connection lost for a second must not leave a whole game
 *  without a sword. */
export function loadedOnce<T, Asked = string>(load: (asked: Asked) => Promise<T>, keyOf: (asked: Asked) => string = String): (asked: Asked) => Promise<T> {
  const loaded = new Map<string, Promise<T>>();
  return (asked) => {
    const key = keyOf(asked);
    let thing = loaded.get(key);
    if (!thing) {
      thing = load(asked);
      thing.catch(() => { if (loaded.get(key) === thing) loaded.delete(key); });
      loaded.set(key, thing);
    }
    return thing;
  };
}
