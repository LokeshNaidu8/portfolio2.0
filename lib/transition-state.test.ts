import test from "node:test";
import assert from "node:assert/strict";
import {
  INITIAL_TRANSITION_STATE,
  beginPopstateTransition,
  beginTransition,
  completeCover,
  completeReveal,
  handlePathnameCommitted,
  isPhaseTransitioning,
  normalizeRoutePath,
} from "./transition-state";

test("normalizeRoutePath strips query, hash, and trailing slashes", () => {
  assert.equal(normalizeRoutePath("/work/?tab=ai#top"), "/work");
  assert.equal(normalizeRoutePath("/"), "/");
  assert.equal(normalizeRoutePath("/about/"), "/about");
});

test("beginTransition ignores same-route clicks and busy transitions", () => {
  assert.equal(beginTransition(INITIAL_TRANSITION_STATE, "/work", "/work"), null);
  assert.equal(beginTransition(INITIAL_TRANSITION_STATE, "/work", "/work#top"), null);

  const covering = beginTransition(INITIAL_TRANSITION_STATE, "/", "/work");
  assert.ok(covering);
  assert.equal(covering.phase, "covering");
  assert.equal(beginTransition(covering, "/", "/about"), null);
});

test("curtain waits for new pathname commit before revealing (never opens on old page)", () => {
  assert.equal(isPhaseTransitioning(INITIAL_TRANSITION_STATE.phase), false);

  const s1 = beginTransition(INITIAL_TRANSITION_STATE, "/", "/work");
  assert.ok(s1);
  assert.equal(isPhaseTransitioning(s1.phase), true);

  // Curtain finishes covering while pathname is still "/" -> must push & wait
  const afterCover = completeCover(s1, "/");
  assert.equal(afterCover.action, "push");
  assert.equal(afterCover.state.phase, "waiting-for-route");
  assert.equal(isPhaseTransitioning(afterCover.state.phase), true);

  // Same pathname firing again while route is still compiling -> must stay closed!
  const stillOld = handlePathnameCommitted(afterCover.state, "/");
  assert.equal(stillOld.action, "none");
  assert.equal(stillOld.state.phase, "waiting-for-route");

  // Next.js commits "/work" -> now reveal!
  const onNewRoute = handlePathnameCommitted(afterCover.state, "/work");
  assert.equal(onNewRoute.action, "reveal");
  assert.equal(onNewRoute.state.phase, "revealing");
  assert.equal(isPhaseTransitioning(onNewRoute.state.phase), true);

  // Double pathname trigger during reveal -> ignored
  const duplicate = handlePathnameCommitted(onNewRoute.state, "/work");
  assert.equal(duplicate.action, "none");

  // Reveal completes -> back to idle
  const idle = completeReveal();
  assert.equal(idle.phase, "idle");
  assert.equal(isPhaseTransitioning(idle.phase), false);
});

test("handles redirects like /contact -> /connect cleanly", () => {
  const s1 = beginTransition(INITIAL_TRANSITION_STATE, "/", "/contact");
  assert.ok(s1);
  const waiting = completeCover(s1, "/");
  assert.equal(waiting.action, "push");

  const redirected = handlePathnameCommitted(waiting.state, "/connect");
  assert.equal(redirected.action, "reveal");
  assert.equal(redirected.state.phase, "revealing");
});

test("if pathname already changed during cover, reveals immediately after cover finishes", () => {
  const s1 = beginTransition(INITIAL_TRANSITION_STATE, "/", "/about");
  assert.ok(s1);

  // Pathname changes mid-cover -> must NOT interrupt cover
  const midCover = handlePathnameCommitted(s1, "/about");
  assert.equal(midCover.action, "none");
  assert.equal(midCover.state.phase, "covering");

  // Once cover completes, immediately reveals without pushing again
  const afterCover = completeCover(s1, "/about");
  assert.equal(afterCover.action, "reveal");
  assert.equal(afterCover.state.phase, "revealing");
});

test("browser back/forward (popstate) marks isTransitioning until destination route commits", () => {
  // Same-page hash back/forward does not enter popstate transition
  assert.equal(beginPopstateTransition(INITIAL_TRANSITION_STATE, "/work", "/work#top"), null);

  const pop = beginPopstateTransition(INITIAL_TRANSITION_STATE, "/work", "/");
  assert.ok(pop);
  assert.equal(pop.phase, "popstate");
  assert.equal(isPhaseTransitioning(pop.phase), true);

  // Already-in-flight curtain transition cannot be hijacked by popstate
  const covering = beginTransition(INITIAL_TRANSITION_STATE, "/", "/work");
  assert.ok(covering);
  assert.equal(beginPopstateTransition(covering, "/", "/about"), null);

  // Stale pathname commit is ignored, new pathname triggers finish-popstate
  const stale = handlePathnameCommitted(pop, "/work");
  assert.equal(stale.action, "none");

  const committed = handlePathnameCommitted(pop, "/");
  assert.equal(committed.action, "finish-popstate");

  const idle = completeReveal();
  assert.equal(idle.phase, "idle");
  assert.equal(isPhaseTransitioning(idle.phase), false);
});
