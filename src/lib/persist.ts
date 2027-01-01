// A connection can be lost for a moment. What is fetched then is asked for again, before anybody takes it for missing.

/** how long it is waited until a file is asked for once more (milliseconds) */
export const AGAIN_AFTER: readonly number[] = [500, 2000];

/** whether what would not load might come the next time: not if the server says that it has none */
export function mayYetCome(error: unknown): boolean {
  const status = (error as { response?: { status?: number } } | null)?.response?.status;
  return !status || status >= 500 || status === 408 || status === 429;
}

/** What `ask` gives, asked for again for as long as it may yet come, and as AGAIN_AFTER has patience. */
export async function persist<T>(ask: () => Promise<T>): Promise<T> {
  for (let nth = 0; ; nth++) {
    try {
      return await ask();
    } catch (error) {
      if (nth >= AGAIN_AFTER.length || !mayYetCome(error)) throw error;
      await new Promise((again) => { setTimeout(again, AGAIN_AFTER[nth]); });
    }
  }
}
