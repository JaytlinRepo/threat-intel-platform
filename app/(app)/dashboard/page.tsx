// Hydration safety lives at the (app) layout level — see
// components/util/client-only.tsx. Scoring functions read Date.now(), so the
// layout defers all (app) children to the client.
export { default } from "./dashboard-view";
