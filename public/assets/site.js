(() => {
  "use strict";
  const config = window.BOTHAS_CONFIG || {};
  const locale = document.documentElement.dataset.locale || "en-za";
  const copy = {
    "en-za": { eyebrow:"A family fundraiser",headline:"A helping hand. A little hope. A stronger tomorrow.",intro:"We are asking for a helping hand as our family works through a difficult time. Every donation, message and share means more than words can say.",storyLink:"Read our story",progressLabel:"Our shared goal",unavailable:"Live total not connected yet",live:"Live total",storyEyebrow:"Our story",storyTitle:"Family means showing up for one another.",storyBody:"Our family is facing a difficult season, and we are reaching out for support while we work towards a more stable future. Every contribution, no matter the size, helps us take the next step together.",storyThanks:"Thank you for your kindness, encouragement and support. Sharing this page is also a meaningful way to help.",donateEyebrow:"Every contribution matters",donateTitle:"Support the Bothas family",donateCopy:"Choose a PayPal option below. PayPal will securely handle your payment.",optionOne:"Donate securely with PayPal",optionTwo:"PayPal option 2",optionThree:"PayPal option 3",secure:"Payments are handled by PayPal. Your payment details are not stored on this website.",footer:"Thank you for being part of our story." },
    af: { eyebrow:"’n Fondsinsameling vir ons gesin",headline:"’n Helpende hand. ’n Bietjie hoop. ’n Beter môre.",intro:"Ons vra vir ’n helpende hand terwyl ons gesin deur ’n moeilike tyd gaan. Elke skenking, boodskap en deel beteken vir ons baie.",storyLink:"Lees ons storie",progressLabel:"Ons gesamentlike doelwit",unavailable:"Regstreekse totaal is nog nie gekoppel nie",live:"Regstreekse totaal",storyEyebrow:"Ons storie",storyTitle:"’n Gesin staan saam.",storyBody:"Ons gesin gaan deur ’n moeilike tyd en ons vra vir ondersteuning terwyl ons aan ’n meer stabiele toekoms werk. Elke bydrae, groot of klein, help ons om die volgende tree saam te gee.",storyThanks:"Dankie vir julle omgee, bemoediging en ondersteuning. Om hierdie blad te deel, help ook baie.",donateEyebrow:"Elke bydrae maak saak",donateTitle:"Ondersteun die Bothas-gesin",donateCopy:"Kies een van die PayPal-opsies hieronder. PayPal hanteer jou betaling veilig.",optionOne:"Skenk veilig met PayPal",optionTwo:"PayPal-opsie 2",optionThree:"PayPal-opsie 3",secure:"PayPal hanteer die betaling. Jou betalingsbesonderhede word nie op hierdie webwerf gestoor nie.",footer:"Dankie dat julle deel van ons storie is." },
    "en-us": { eyebrow:"A family fundraiser",headline:"A helping hand. A little hope. A stronger tomorrow.",intro:"We are asking for a helping hand as our family works through a difficult time. Every donation, message and share means more than words can say.",storyLink:"Read our story",progressLabel:"Our shared goal",unavailable:"Live total not connected yet",live:"Shared total",storyEyebrow:"Our story",storyTitle:"Family means showing up for one another.",storyBody:"Our family is facing a difficult season, and we are reaching out for support while we work towards a more stable future. Every contribution, no matter the size, helps us take the next step together.",storyThanks:"Thank you for your kindness, encouragement and support. Sharing this page is also a meaningful way to help.",donateEyebrow:"Every contribution matters",donateTitle:"Support the Bothas family",donateCopy:"Choose a PayPal option below. PayPal will securely handle your payment.",optionOne:"Donate securely with PayPal",optionTwo:"$56.39 USD",optionThree:"$28.20 USD",secure:"Payments are handled by PayPal. Your payment details are not stored on this website.",footer:"Thank you for being part of our story." }
  };
  const text = copy[locale] || copy["en-za"];
  Object.entries({eyebrow:text.eyebrow,headline:text.headline,intro:text.intro,"story-link":text.storyLink,"progress-label":text.progressLabel,"story-eyebrow":text.storyEyebrow,"story-title":text.storyTitle,"story-body":text.storyBody,"story-thanks":text.storyThanks,"donate-eyebrow":text.donateEyebrow,"donate-title":text.donateTitle,"donate-copy":text.donateCopy,"option-one":text.optionOne,"option-two":text.optionTwo,"option-three":text.optionThree,"secure-note":text.secure,"footer-copy":text.footer}).forEach(([id,value]) => { const el=document.getElementById(id); if(el) el.textContent=value; });
  document.querySelectorAll("[data-paypal]").forEach(link => {
    const url = config.donationLinks && config.donationLinks[link.dataset.paypal];
    if (url) link.href = url;
    else { link.removeAttribute("href"); link.setAttribute("aria-disabled","true"); }
  });
  const isUsd = locale === "en-us";
  const money = value => new Intl.NumberFormat(isUsd ? "en-US" : "en-ZA",{style:"currency",currency:isUsd?"USD":"ZAR",maximumFractionDigits:0}).format(value);
  const fail = () => {
    const raised=document.getElementById("raised"); const updated=document.getElementById("updated");
    if(raised) raised.textContent=text.unavailable;
    if(updated) updated.textContent=text.unavailable;
    const percent=document.getElementById("percent"); if(percent) percent.textContent="—";
  };
  async function refreshProgress() {
    const base=(config.supabaseUrl||"").replace(/\/$/,"");
    const key=config.supabasePublishableKey||"";
    if(!base||!key){fail();return;}
    try {
      const response=await fetch(base+"/rest/v1/fundraising_progress?select=total_zar,target_zar&id=eq.true",{headers:{apikey:key,Accept:"application/json"},cache:"no-store"});
      if(!response.ok) throw new Error("Progress unavailable");
      const rows=await response.json();
      if(!Array.isArray(rows)||!rows.length) throw new Error("Progress row missing");
      const total=Number(rows[0].total_zar); const target=Number(rows[0].target_zar);
      if(!Number.isFinite(total)||!Number.isFinite(target)||target<=0) throw new Error("Invalid progress");
      const percentage=Math.max(0,Math.min(100,total/target*100));
      const rate=Number(config.displayUsdToZarRate)||18;
      const raised=isUsd?total/rate:total; const goal=isUsd?target/rate:target;
      document.getElementById("raised").textContent=money(raised)+" raised";
      document.getElementById("target").textContent="of "+money(goal)+(isUsd?" USD equivalent goal":" goal");
      document.getElementById("percent").textContent=Math.round(percentage)+"%";
      document.getElementById("updated").textContent=text.live+" · "+new Date().toLocaleTimeString();
      document.getElementById("progress-fill").style.width=percentage.toFixed(1)+"%";
      document.getElementById("progress-track").setAttribute("aria-valuenow",String(Math.round(percentage)));
    } catch { fail(); }
  }
  refreshProgress();
  window.setInterval(refreshProgress,30000);
})();