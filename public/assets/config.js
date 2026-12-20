/* Browser-safe settings only. Never put Supabase secret/service-role keys here. */
window.BOTHAS_CONFIG = {
  supabaseUrl: "",
  supabasePublishableKey: "",
  // Display conversion only; the shared R100,000 target uses verified PayPal ZAR settlement data.
  displayUsdToZarRate: 18,
  donationLinks: {
    general: "https://www.paypal.com/ncp/payment/H43H2R4Z4TWWG",
    usd56: "https://www.paypal.com/ncp/payment/BTGMF37ERQS38",
    usd28: "https://www.paypal.com/ncp/payment/CAUDNQBAZSQXG"
  }
};