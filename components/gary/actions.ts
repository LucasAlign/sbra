/**
 * Bridge between the Ask Gary panel and the mounted app. The panel dispatches
 * a synchronous window event; the app's listener (in SBRAApp) performs the
 * action and writes a short result string back onto the event detail.
 */
export const GARY_ACTION_EVENT = "gary:action";

export type GaryActionDetail = {
  name: string;
  input: Record<string, unknown>;
  result?: string;
};

/** Runs an action in the app. Returns undefined when no app is mounted to handle it. */
export function dispatchGaryAction(name: string, input: Record<string, unknown>): string | undefined {
  const detail: GaryActionDetail = { name, input };
  window.dispatchEvent(new CustomEvent(GARY_ACTION_EVENT, { detail }));
  return detail.result;
}
