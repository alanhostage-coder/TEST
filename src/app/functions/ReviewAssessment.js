// GENERATED from functions-src/ReviewAssessment.js by scripts-bundle.sh. Edit the source, not this file.
var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};

// src/app/functions/lib/hubspot.cjs
var require_hubspot = __commonJS({
  "src/app/functions/lib/hubspot.cjs"(exports2, module2) {
    "use strict";
    var ROOT = "https://api.hubapi.com";
    function token() {
      const t = process.env.PRIVATE_APP_ACCESS_TOKEN;
      if (!t) throw new Error("HubSpot app not installed or token unavailable");
      return t;
    }
    function idOrThrow2(id) {
      if (!/^\d{1,20}$/.test(String(id))) throw new Error("Invalid deal ID");
      return String(id);
    }
    async function api2(path, options = {}) {
      const r = await fetch(ROOT + path, { method: options.method || "GET", headers: { Authorization: "Bearer " + token(), "Content-Type": "application/json" }, body: options.body ? JSON.stringify(options.body) : void 0 });
      if (!r.ok) throw new Error("HubSpot API " + r.status + ": " + (await r.text()).slice(0, 250));
      return r.status === 204 ? null : r.json();
    }
    var DEAL_PROPS = ["dealname", "dealstage", "pipeline", "amount", "hs_is_closed", "createdate", "closedate", "notes_last_contacted", "notes_next_activity_date", "hs_next_step", "hs_v2_date_entered_current_stage", "sri_risk_priority", "sri_risk_level", "sri_assessment_status", "sri_last_assessed"];
    async function loadDeal(id) {
      const safe = idOrThrow2(id);
      const result = await api2("/crm/v3/objects/deals/" + safe + "?" + DEAL_PROPS.map((p) => "properties=" + encodeURIComponent(p)).join("&"));
      let contactCount = null;
      try {
        const a = await api2("/crm/v4/objects/deals/" + safe + "/associations/contacts?limit=100");
        contactCount = a.paging?.next ? null : (a.results || []).length;
      } catch (e) {
        console.warn("Contact count unavailable; skipping penalty:", String(e));
      }
      return { ...result, contactCount };
    }
    module2.exports = { api: api2, idOrThrow: idOrThrow2, loadDeal, DEAL_PROPS };
  }
});

// functions-src/ReviewAssessment.js
var { api, idOrThrow } = require_hubspot();
exports.main = async (context) => {
  const dealId = idOrThrow(context?.parameters?.dealId);
  const props = [
    "dealname",
    "hs_is_closed",
    "sri_risk_priority",
    "sri_risk_level",
    "sri_assessment_status",
    "sri_last_assessed"
  ];
  const url = "/crm/v3/objects/deals/" + dealId + "?" + props.map((p2) => "properties=" + encodeURIComponent(p2)).join("&");
  const d = await api(url), p = d.properties || {};
  if (!p.sri_last_assessed || p.sri_risk_priority == null || p.sri_risk_level == null)
    return { reviewed: false, reason: "Save an assessment before marking it reviewed." };
  if (String(p.hs_is_closed) === "true")
    return { reviewed: false, reason: "Closed deals cannot be reviewed." };
  if (!context?.parameters?.expectedLastAssessed || context.parameters.expectedLastAssessed !== p.sri_last_assessed)
    return { reviewed: false, reason: "Assessment has changed or the review token is missing. Refresh before reviewing." };
  if (p.sri_assessment_status === "reviewed") return { reviewed: true, alreadyReviewed: true };
  await api("/crm/v3/objects/deals/" + dealId, { method: "PATCH", body: { properties: { sri_assessment_status: "reviewed" } } });
  return { reviewed: true, dealId, reviewStatus: "reviewed" };
};
