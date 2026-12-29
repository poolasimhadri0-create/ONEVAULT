(function (root) {
  const BLOCKED_DOMAINS = [
    'hdfcbank.com',
    'icicibank.com',
    'onlinesbi.sbi',
    'sbi.co.in',
    'axisbank.com',
    'kotak.com',
    'kotakbank.com',
    'bankofbaroda.in',
    'pnbindia.in',
    'netpnb.com',
    'canarabank.com',
    'yesbank.in',
    'indusind.com',
    'idfcfirstbank.com',
    'unionbankofindia.co.in',
    'federalbank.co.in',
    'rblbank.com',
    'bandhanbank.com',
    'indianbank.in',
    'iobnet.co.in',
    'hsbc.co.in',
    'hsbc.com',
    'citibank.co.in',
    'citi.com',
    'sc.com',
    'standardchartered.com',
    'chase.com',
    'bankofamerica.com',
    'wellsfargo.com',
    'barclays.co.uk',
    'americanexpress.com',
    'capitalone.com',
    'paytm.com',
    'phonepe.com',
    'paypal.com',
    'razorpay.com',
    'cashfree.com',
    'stripe.com',
    'billdesk.com',
    'pay.google.com',
    'yono.sbi'
  ];

  const BANKING_HOST_RE =
    /(^|[.-])(netbanking|internetbanking|ibanking|ebanking|mobilebanking|onlinebanking|hdfcbank|icicibank|onlinesbi|axisbank|kotakbank|yesbank|indusind|idfcfirstbank|canarabank|bankofbaroda|pnbindia|paytm|phonepe|razorpay|paypal|upigateway|yonosbi)([.-]|$)|\.(bank|finance)$|\bbank\b/i;

  function isBankingSite(hostname, href, title) {
    const host = String(hostname || '').toLowerCase().trim();
    const url = String(href || '').toLowerCase();
    const pageTitle = String(title || '').toLowerCase();

    if (!host) return false;

    for (const d of BLOCKED_DOMAINS) {
      if (host === d || host.endsWith('.' + d)) {
        return true;
      }
    }

    if (BANKING_HOST_RE.test(host)) {
      return true;
    }

    if (/(\/netbanking|\/internetbanking|\/ibanking|\/retail-login|\/corporate-banking)/i.test(url)) {
      return true;
    }

    if (/\b(net\s*banking|internet\s*banking|online\s*sbi|hdfc\s*bank|icici\s*bank|axis\s*bank|kotak\s*mahindra\s*bank|sbi\s*yono)\b/i.test(pageTitle)) {
      return true;
    }

    return false;
  }

  function isBankingAccount(category, appName, notes, url) {
    const cat = String(category || '').trim().toLowerCase();
    if (cat === 'banking') return true;
    const name = String(appName || '').toLowerCase();
    if (/\b(hdfc|icici|sbi|axis\s*bank|axisbank|kotak|bank|netbanking|phonepe|paytm|gpay|google\s*pay|paypal|yono|imobile|upi|barclays|citibank|hsbc|chase)\b/i.test(name)) {
      return true;
    }
    if (url) {
      try {
        const u = new URL(url);
        if (isBankingSite(u.hostname, url, '')) return true;
      } catch {
        // ignore invalid url
      }
    }
    if (notes && /\b(netbanking|bank|ifsc|upi)\b/i.test(String(notes))) {
      return true;
    }
    return false;
  }

  root.OneVaultBankingGuard = {
    isBankingSite,
    isBankingAccount
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
