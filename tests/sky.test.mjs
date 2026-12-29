import test from "node:test";
import assert from "node:assert/strict";
import { haversineKm, describeDistance, localTime, skyPhase, skyColors, starVisibility, sunProgress, sessionIsLive, starPosition, isValidTimezone, validCoords, secondsUntil } from "../lib/sky.ts";

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`);

test("haversine: known distances", () => {
  near(haversineKm({ lat: 19.0760, lng: 72.8777 }, { lat: 28.6139, lng: 77.2090 }), 1148, 15); // Mumbai–Delhi ≈ 1,150 km
  near(haversineKm({ lat: 51.5074, lng: -0.1278 }, { lat: 40.7128, lng: -74.0060 }), 5570, 30); // London–New York ≈ 5,570 km
  assert.equal(haversineKm({ lat: 10, lng: 10 }, { lat: 10, lng: 10 }), 0);
  near(haversineKm({ lat: 0, lng: 0 }, { lat: 0, lng: 180 }), 20015, 10); // half the Earth's circumference
  near(haversineKm({ lat: 90, lng: 0 }, { lat: -90, lng: 0 }), 20015, 10);
});
test("haversine is symmetric and handles the date line", () => {
  const a = { lat: 35.68, lng: 179.9 }, b = { lat: 35.68, lng: -179.9 };
  assert.equal(haversineKm(a, b), haversineKm(b, a));
  assert.ok(haversineKm(a, b) < 30);
});
test("distance is hidden without coordinates and labelled approximate", () => {
  assert.equal(describeDistance(null, { lat: 1, lng: 1 }), null);
  assert.equal(describeDistance({ lat: 1, lng: 1 }, null), null);
  assert.equal(describeDistance({ lat: 19.08, lng: 72.88 }, { lat: 19.08, lng: 72.88 }), "About the same place");
  assert.match(describeDistance({ lat: 19.08, lng: 72.88 }, { lat: 28.61, lng: 77.21 }), /^About 1,150 km apart$/);
  assert.match(describeDistance({ lat: 19.08, lng: 72.88 }, { lat: 18.52, lng: 73.86 }), /^About 120 km apart$/);
});
test("coordinate and time-zone validation", () => {
  assert.equal(validCoords(19, 72), true);
  for (const [a, b] of [[91, 0], [0, 181], [NaN, 0], ["1", 2], [null, 2]]) assert.equal(validCoords(a, b), false);
  assert.equal(isValidTimezone("Asia/Tokyo"), true);
  assert.equal(isValidTimezone("Mars/Olympus"), false);
  assert.equal(isValidTimezone(""), false);
  assert.equal(isValidTimezone(42), false);
});
test("local time differs by zone, including half-hour zones and the date line", () => {
  const now = new Date("2026-12-29T18:30:00Z");
  assert.equal(localTime("Asia/Kolkata", now).hour, 0);
  assert.equal(localTime("Asia/Kolkata", now).minute, 0);
  assert.equal(localTime("Asia/Tokyo", now).hour, 3);
  assert.equal(localTime("America/New_York", now).hour, 13);
  assert.equal(localTime("Asia/Kolkata", now).date, "30 December");
  assert.equal(localTime("America/New_York", now).date, "29 December");
  assert.equal(localTime("Asia/Kolkata", new Date("2026-12-29T10:15:00Z")).hourFraction, 15.75);
});
test("sky phases", () => {
  assert.equal(skyPhase(0), "night"); assert.equal(skyPhase(5.4), "night");
  assert.equal(skyPhase(5.5), "sunrise"); assert.equal(skyPhase(7.49), "sunrise");
  assert.equal(skyPhase(7.5), "day"); assert.equal(skyPhase(12), "day"); assert.equal(skyPhase(17.49), "day");
  assert.equal(skyPhase(17.5), "sunset"); assert.equal(skyPhase(19.49), "sunset");
  assert.equal(skyPhase(19.5), "night"); assert.equal(skyPhase(23.99), "night");
});
test("sky colours are continuous, valid, and wrap at midnight", () => {
  for (let h = 0; h < 24; h += 0.25) {
    const c = skyColors(h);
    assert.match(c.top, /^#[0-9a-f]{6}$/); assert.match(c.bottom, /^#[0-9a-f]{6}$/);
  }
  assert.deepEqual(skyColors(0), skyColors(24));
  assert.deepEqual(skyColors(-1), skyColors(23));
  assert.equal(skyColors(12).top, "#5fb4ee");
  // no big jump between neighbouring minutes
  const d = (x, y) => Math.abs(parseInt(x.slice(1, 3), 16) - parseInt(y.slice(1, 3), 16));
  for (let h = 0; h < 24; h += 1 / 60) assert.ok(d(skyColors(h).top, skyColors(h + 1 / 60).top) < 12, `jump at ${h}`);
});
test("stars: full at night, none by day, fade at the edges", () => {
  assert.equal(starVisibility(23), 1); assert.equal(starVisibility(2), 1);
  assert.equal(starVisibility(12), 0);
  assert.ok(starVisibility(19.75) > 0 && starVisibility(19.75) < 1);
  assert.ok(starVisibility(5) > 0 && starVisibility(5) < 1);
});
test("the sun is only up between 6 and 18", () => {
  assert.equal(sunProgress(5.9), null); assert.equal(sunProgress(18.1), null);
  assert.equal(sunProgress(6), 0); assert.equal(sunProgress(12), 0.5); assert.equal(sunProgress(18), 1);
});
test("a shared session is 'live' only while fresh", () => {
  const now = Date.parse("2026-12-29T20:00:00Z");
  assert.equal(sessionIsLive({ startedAt: "2026-12-29T19:55:00Z", completedAt: null }, now), true);
  assert.equal(sessionIsLive({ startedAt: "2026-12-29T19:45:00Z", completedAt: null }, now), false);
  assert.equal(sessionIsLive({ startedAt: "2026-12-29T19:00:00Z", completedAt: "2026-12-29T19:50:00Z" }, now), true);
  assert.equal(sessionIsLive({ startedAt: "2026-12-29T19:00:00Z", completedAt: "2026-12-29T19:30:00Z" }, now), false);
});
test("a star's position is stable per wish and inside the sky", () => {
  const id = "9f1c1e0a-0000-4000-8000-000000000001";
  assert.deepEqual(starPosition(id), starPosition(id));
  assert.notDeepEqual(starPosition(id), starPosition("9f1c1e0a-0000-4000-8000-000000000002"));
  for (let i = 0; i < 200; i++) { const p = starPosition(`id-${i}`); assert.ok(p.x >= 6 && p.x <= 94 && p.y >= 8 && p.y <= 60); }
});
test("countdown never goes negative", () => {
  assert.equal(secondsUntil("2026-12-29T20:00:30Z", Date.parse("2026-12-29T20:00:00Z")), 30);
  assert.equal(secondsUntil("2026-12-29T19:00:00Z", Date.parse("2026-12-29T20:00:00Z")), 0);
});
