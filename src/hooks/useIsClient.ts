import { useSyncExternalStore } from "react";

function subscribe() {
  return () => {};
}

// False on the server and during hydration, true once the component is running
// in the browser. Components that read browser-only storage (localStorage)
// render nothing until this is true, so their first render matches the
// server's HTML and there's no hydration mismatch.
export default function useIsClient() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
