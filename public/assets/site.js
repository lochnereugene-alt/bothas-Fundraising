(() => {
  "use strict";
  const config = window.BOTHAS_CONFIG || {};
  const locale = document.documentElement.dataset.locale || "en-za";
  const isAfrikaans = locale === "af";
  const unavailable = isAfrikaans
    ? "Regstreekse totaal nie beskikbaar nie — geverifieerde betalingsvoer is nog nie gekoppel nie."
    : "Live total unavailable — the verified payment feed is not connected yet.";

  // Page copy is deliberately kept in the HTML so the approved fundraiser wording
  // is never replaced by generic text at runtime.
  document.querySelectorAll("[data-paypal]").forEach(link => {
    const url = config.donationLinks && config.donationLinks[link.dataset.paypal];
    if (url) {
      link.href = url;
    } else {
      link.removeAttribute("href");
      link.setAttribute("aria-disabled", "true");
    }
  });

  const shareButton = document.querySelector("[data-share]");
  if (shareButton) {
    shareButton.addEventListener("click", async () => {
      const shareData = {
        title: document.title,
        text: isAfrikaans
          ? "Ondersteun asseblief die Bothas-gesin se fondsinsameling."
          : "Please support the Bothas family fundraiser.",
        url: window.location.href
      };
      try {
        if (navigator.share) {
          await navigator.share(shareData);
        } else if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(shareData.url);
          shareButton.textContent = isAfrikaans ? "Skakel gekopieer!" : "Link copied!";
        } else {
          window.prompt(isAfrikaans ? "Kopieer hierdie skakel:" : "Copy this link:", shareData.url);
        }
      } catch (error) {
        if (error && error.name !== "AbortError") {
          shareButton.textContent = isAfrikaans ? "Deel tans nie beskikbaar nie" : "Sharing unavailable";
        }
      }
    });
  }

  const money = value => new Intl.NumberFormat(locale === "en-us" ? "en-US" : "en-ZA", {
    style: "currency", currency: "ZAR", maximumFractionDigits: 0
  }).format(value);

  function showUnavailable() {
    const raised = document.getElementById("raised");
    const updated = document.getElementById("updated");
    const percent = document.getElementById("percent");
    const fill = document.getElementById("progress-fill");
    if (raised) raised.textContent = unavailable;
    if (updated) updated.textContent = unavailable;
    if (percent) percent.textContent = "—";
    if (fill) fill.style.width = "0%";
  }

  async function refreshProgress() {
    const base = (config.supabaseUrl || "").replace(/\/$/, "");
    const key = config.supabasePublishableKey || "";
    if (!base || !key) { showUnavailable(); return; }
    try {
      const response = await fetch(
        base + "/rest/v1/fundraising_progress?select=total_zar,target_zar&id=eq.true",
        { headers: { apikey: key, Accept: "application/json" }, cache: "no-store" }
      );
      if (!response.ok) throw new Error("Progress endpoint unavailable");
      const rows = await response.json();
      if (!Array.isArray(rows) || rows.length !== 1) throw new Error("Progress row unavailable");
      const total = Number(rows[0].total_zar);
      const target = Number(rows[0].target_zar);
      if (!Number.isFinite(total) || !Number.isFinite(target) || target <= 0) {
        throw new Error("Invalid progress values");
      }
      const percentage = Math.max(0, Math.min(100, total / target * 100));
      const raised = document.getElementById("raised");
      const targetEl = document.getElementById("target");
      const percent = document.getElementById("percent");
      const updated = document.getElementById("updated");
      const fill = document.getElementById("progress-fill");
      const track = document.getElementById("progress-track");
      if (raised) raised.textContent = money(total) + (isAfrikaans ? " ingesamel" : " raised");
      if (targetEl) targetEl.textContent = (isAfrikaans ? "Doelwit: " : "Goal: ") + money(target);
      if (percent) percent.textContent = Math.round(percentage) + "%";
      if (updated) updated.textContent = isAfrikaans ? "Geverifieerde skenkings" : "Verified donations";
      if (fill) fill.style.width = percentage.toFixed(1) + "%";
      if (track) track.setAttribute("aria-valuenow", String(Math.round(percentage)));
    } catch {
      showUnavailable();
    }
  }

  refreshProgress();
  window.setInterval(refreshProgress, 30000);
})();