// Emergency number by region, for the call button and the on-device safety replies.
// Browser: window.SGRegions. Node: require("../public/regions") (tests).
// Only Punjab, Pakistan is listed for the MVP. Add a region by adding one entry here,
// and have its number checked before it ships. No number is guessed for other places.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SGRegions = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const REGIONS = [
    { id: "pk-punjab", label: "Pakistan (Punjab)", service: "Rescue 1122", number: "1122", place: "Punjab, Pakistan" },
  ];
  const DEFAULT_ID = "pk-punjab";
  const KEY = "sg.region";

  function stored() {
    try {
      return root.localStorage ? root.localStorage.getItem(KEY) : null;
    } catch (_) {
      return null;
    }
  }

  // The selected region, or the default. Never throws.
  function current() {
    const id = stored();
    return REGIONS.find((r) => r.id === id) || REGIONS.find((r) => r.id === DEFAULT_ID);
  }

  function set(id) {
    if (!REGIONS.some((r) => r.id === id)) return false;
    try {
      root.localStorage.setItem(KEY, id);
      return true;
    } catch (_) {
      return false;
    }
  }

  const callLabel = () => "Call " + current().service + " (" + current().number + ")";
  const telHref = () => "tel:" + current().number;
  // e.g. "Rescue 1122, Punjab, Pakistan", used in the safety instructions.
  const contactText = () => current().service + ", " + current().place;

  return { REGIONS, current, set, callLabel, telHref, contactText };
});
