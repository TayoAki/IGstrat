// Email rules differ by country. In the US, saying so at sign-up is enough. Elsewhere, such as the EU, UK and Canada, people must tick a box themselves.
const US = /^(America\/(New_York|Detroit|Chicago|Denver|Boise|Phoenix|Los_Angeles|Anchorage|Juneau|Sitka|Metlakatla|Yakutat|Nome|Adak|Menominee|Puerto_Rico|Indianapolis|Louisville|(Indiana|Kentucky|North_Dakota)\/\w+)|Pacific\/Honolulu|US\/\w+)$/;
export const optsInBySigningUp = (tz) => US.test(tz || '');
export const WORDS = { us: 'By continuing you make a free Rematch account, agree to get our emails, and accept the terms and privacy policy. You can turn emails off any time.', other: 'By continuing you make a free Rematch account and accept the terms and privacy policy.', box: 'Email me race news and tips' };
