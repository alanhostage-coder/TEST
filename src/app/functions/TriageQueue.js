// GENERATED from functions-src/TriageQueue.js by scripts-bundle.sh. Edit the source, not this file.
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
    function idOrThrow(id) {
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
      const safe = idOrThrow(id);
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
    module2.exports = { api: api2, idOrThrow, loadDeal, DEAL_PROPS };
  }
});

// src/app/functions/lib/scoring.cjs
var require_scoring = __commonJS({
  "src/app/functions/lib/scoring.cjs"(exports2, module2) {
    "use strict";
    var DEFAULT_RULES = Object.freeze({ missingFutureActivity: 25, inactivity14d: 20, overdueCloseDate: 30, missingContacts: 15, missingNextStep: 10, staleStage30d: 15 });
    var DAY = 864e5;
    var parseDate = (value) => {
      if (!value) return null;
      const d = new Date(value);
      return Number.isFinite(d.getTime()) ? d : null;
    };
    var daysBetween = (a, b) => Math.floor((b - a) / DAY);
    var isTrue = (v) => v === true || String(v || "").toLowerCase() === "true";
    function scoreDeal(deal, opts = {}) {
      if (!deal || typeof deal !== "object") throw new TypeError("Deal required");
      const p = deal.properties || deal, now = parseDate(opts.now) || /* @__PURE__ */ new Date(), rules = { ...DEFAULT_RULES, ...opts.rules || {} }, flags = [], quality = [];
      if (isTrue(p.hs_is_closed) || isTrue(deal.isClosed))
        return { score: 0, level: "closed", flags: [], recommendation: "Closed deal. No assessment required.", assessedAt: now.toISOString(), status: "excluded", dataQuality: [], ruleVersion: "0.3.0" };
      const add = (id, points, detail, recommendation) => flags.push({ id, points, detail, recommendation });
      const next = parseDate(p.notes_next_activity_date);
      if (!next || next.getTime() < now.getTime()) add("missing_future_activity", rules.missingFutureActivity, "No future CRM activity recorded", "Agree and schedule the next client-facing activity.");
      const contacted = parseDate(p.notes_last_contacted), created = parseDate(p.createdate || deal.createdAt);
      if (contacted && daysBetween(contacted, now) >= 14) add("inactivity_14d", rules.inactivity14d, "Sales contact was " + daysBetween(contacted, now) + " days ago", "Re-establish contact and log the discussion.");
      else if (!contacted && created && daysBetween(created, now) >= 14) add("inactivity_14d", rules.inactivity14d, "No logged sales contact since creation", "Confirm progress and log a call, meeting or sales email.");
      else if (!contacted && !created) quality.push("Contact activity freshness unknown.");
      const close = parseDate(p.closedate);
      const utcDay = (d) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
      if (close && utcDay(close) < utcDay(now)) add("overdue_close_date", rules.overdueCloseDate, "Close date is in the past", "Confirm the buying timeline and update the close date.");
      else if (!close) quality.push("Close date missing.");
      if (deal.contactCount === 0) add("missing_contacts", rules.missingContacts, "No associated contacts", "Associate the relevant buying contacts.");
      else if (deal.contactCount == null) quality.push("Contact count unavailable; no contact penalty applied.");
      if (!String(p.hs_next_step || "").trim()) add("missing_next_step", rules.missingNextStep, "Next step is blank", "Record a clear next step, owner and date.");
      const stage = parseDate(p.hs_v2_date_entered_current_stage);
      if (stage && daysBetween(stage, now) >= 30) add("stale_stage_30d", rules.staleStage30d, "Deal in current stage for " + daysBetween(stage, now) + " days", "Review stage criteria and agree a progression milestone.");
      else if (!stage) quality.push("Stage age unavailable.");
      flags.sort((a, b) => b.points - a.points || a.id.localeCompare(b.id));
      const score = Math.min(100, flags.reduce((sum, item) => sum + item.points, 0));
      return { score, level: score >= 60 ? "high" : score >= 30 ? "medium" : "low", flags, recommendation: flags[0]?.recommendation || "Keep the next agreed activity on track.", assessedAt: now.toISOString(), status: "assessed", dataQuality: quality, ruleVersion: "0.3.0" };
    }
    module2.exports = { scoreDeal, DEFAULT_RULES, parseDate, daysBetween };
  }
});

// src/app/functions/lib/triage.cjs
var require_triage = __commonJS({
  "src/app/functions/lib/triage.cjs"(exports2, module2) {
    "use strict";
    var { scoreDeal } = require_scoring();
    var MAX_SCAN2 = 100;
    var amountOf = (value) => {
      const v = Number(String(value ?? "").replaceAll(",", ""));
      return Number.isFinite(v) && v > 0 ? v : 0;
    };
    function buildTriage2(results, options = {}) {
      const now = options.now || /* @__PURE__ */ new Date();
      const assessed = results.filter((d) => String(d?.properties?.hs_is_closed || "").toLowerCase() !== "true").map((d) => {
        const assessment = scoreDeal({ ...d, contactCount: null }, { now });
        return {
          id: String(d.id),
          name: String(d.properties?.dealname || "Deal " + d.id),
          amount: amountOf(d.properties?.amount),
          stage: String(d.properties?.dealstage || ""),
          ownerId: String(d.properties?.hubspot_owner_id || ""),
          pipeline: String(d.properties?.pipeline || ""),
          priority: assessment.score,
          level: assessment.level,
          recommendation: assessment.recommendation,
          leadingFactor: assessment.flags[0]?.detail || "No attention flags",
          factors: assessment.flags.map((f) => ({ id: f.id, points: f.points, detail: f.detail })),
          storedPriority: d.properties?.sri_risk_priority ?? null,
          storedStatus: d.properties?.sri_assessment_status || null,
          lastAssessed: d.properties?.sri_last_assessed || null,
          dataQuality: assessment.dataQuality
        };
      });
      assessed.sort((a, b) => b.priority - a.priority || b.amount - a.amount || a.name.localeCompare(b.name));
      const summary = {
        assessed: assessed.length,
        high: assessed.filter((d) => d.level === "high").length,
        medium: assessed.filter((d) => d.level === "medium").length,
        low: assessed.filter((d) => d.level === "low").length,
        attentionValue: Math.round(assessed.filter((d) => d.level === "high").reduce((s, d) => s + d.amount, 0) * 100) / 100
      };
      return { deals: assessed, summary };
    }
    module2.exports = { buildTriage: buildTriage2, MAX_SCAN: MAX_SCAN2, amountOf };
  }
});

// functions-src/TriageQueue.js
var { api } = require_hubspot();
var { buildTriage, MAX_SCAN } = require_triage();
exports.main = async () => {
  const body = {
    limit: MAX_SCAN,
    filterGroups: [{ filters: [{ propertyName: "hs_is_closed", operator: "EQ", value: "false" }] }],
    properties: [
      "dealname",
      "amount",
      "dealstage",
      "pipeline",
      "hubspot_owner_id",
      "hs_is_closed",
      "createdate",
      "closedate",
      "notes_last_contacted",
      "notes_next_activity_date",
      "hs_next_step",
      "hs_v2_date_entered_current_stage",
      "sri_risk_priority",
      "sri_risk_level",
      "sri_assessment_status",
      "sri_last_assessed"
    ],
    sorts: [{ propertyName: "hs_lastmodifieddate", direction: "DESCENDING" }]
  };
  const data = await api("/crm/v3/objects/deals/search", { method: "POST", body });
  const ranked = buildTriage(data.results || []);
  const totalOpen = Number(data.total || 0);
  return {
    ...ranked,
    totalOpen,
    scanned: (data.results || []).length,
    incomplete: !!data.paging?.next || totalOpen > (data.results || []).length,
    scope: "Most recently modified open Deals, at most 100. Ranking is within the scanned set. Contact association penalties are excluded until individual Deal review.",
    assessedAt: (/* @__PURE__ */ new Date()).toISOString(),
    mode: "real"
  };
};
