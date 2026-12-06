export type BankCategory =
  | 'Private Sector'
  | 'Public Sector'
  | 'Small Finance'
  | 'Payments Bank'
  | 'Foreign Bank'
  | 'Co-operative / Neo-Bank';

export interface BankDefinition {
  name: string;
  shortName: string;
  category: BankCategory;
  senderKeywords: string[];
  matchPattern: RegExp;
}

export const INDIAN_BANKS: BankDefinition[] = [
  // Major Private Sector Banks
  {
    name: 'HDFC Bank',
    shortName: 'HDFC',
    category: 'Private Sector',
    senderKeywords: ['hdfcbank', 'hdfcbank.bank.in'],
    matchPattern: /hdfcbank|hdfcbk|\bhdfc\b/i,
  },
  {
    name: 'ICICI Bank',
    shortName: 'ICICI',
    category: 'Private Sector',
    senderKeywords: ['icicibank', 'icicibank.bank.in'],
    matchPattern: /icicibank|icicib|\bicici\b/i,
  },
  {
    name: 'Axis Bank',
    shortName: 'Axis',
    category: 'Private Sector',
    senderKeywords: ['axisbank', 'axisbank.bank.in'],
    matchPattern: /axisbank|axisbk|\baxis\s*bank\b/i,
  },
  {
    name: 'Kotak Mahindra Bank',
    shortName: 'Kotak',
    category: 'Private Sector',
    senderKeywords: ['kotak', 'kotak.bank.in'],
    matchPattern: /kotak/i,
  },
  {
    name: 'IndusInd Bank',
    shortName: 'IndusInd',
    category: 'Private Sector',
    senderKeywords: ['indusind'],
    matchPattern: /indusind|indusb/i,
  },
  {
    name: 'Yes Bank',
    shortName: 'Yes Bank',
    category: 'Private Sector',
    senderKeywords: ['yesbank'],
    matchPattern: /yesbank|yesbnk|\byes\s*bank\b/i,
  },
  {
    name: 'IDFC First Bank',
    shortName: 'IDFC First',
    category: 'Private Sector',
    senderKeywords: ['idfcfirstbank', 'idfc'],
    matchPattern: /idfcfirstbank|idfcfb|\bidfc\b/i,
  },
  {
    name: 'Federal Bank',
    shortName: 'Federal',
    category: 'Private Sector',
    senderKeywords: ['federalbank'],
    matchPattern: /federalbank|fedbnk|\bfederal\s*bank\b/i,
  },
  {
    name: 'RBL Bank',
    shortName: 'RBL',
    category: 'Private Sector',
    senderKeywords: ['rblbank'],
    matchPattern: /rblbank|\brbl\b/i,
  },
  {
    name: 'Bandhan Bank',
    shortName: 'Bandhan',
    category: 'Private Sector',
    senderKeywords: ['bandhanbank'],
    matchPattern: /bandhanbank|\bbandhan\s*bank\b/i,
  },
  {
    name: 'South Indian Bank',
    shortName: 'SIB',
    category: 'Private Sector',
    senderKeywords: ['southindianbank', 'sib.co.in'],
    matchPattern: /southindianbank|\bsouth\s*indian\s*bank\b/i,
  },
  {
    name: 'Karur Vysya Bank',
    shortName: 'KVB',
    category: 'Private Sector',
    senderKeywords: ['kvbmail', 'kvb.co.in'],
    matchPattern: /kvbmail|\bkvb\b|\bkarur\s*vysya\b/i,
  },
  {
    name: 'Karnataka Bank',
    shortName: 'Karnataka Bank',
    category: 'Private Sector',
    senderKeywords: ['ktkbank'],
    matchPattern: /ktkbank|\bkarnataka\s*bank\b/i,
  },
  {
    name: 'City Union Bank',
    shortName: 'CUB',
    category: 'Private Sector',
    senderKeywords: ['cityunionbank'],
    matchPattern: /cityunionbank|\bcity\s*union\s*bank\b/i,
  },
  {
    name: 'Tamilnad Mercantile Bank',
    shortName: 'TMB',
    category: 'Private Sector',
    senderKeywords: ['tmbank'],
    matchPattern: /tmbank|\btamilnad\s*mercantile\b/i,
  },
  {
    name: 'CSB Bank',
    shortName: 'CSB',
    category: 'Private Sector',
    senderKeywords: ['csb.co.in'],
    matchPattern: /csb\.co\.in|\bcsb\s*bank\b/i,
  },
  {
    name: 'DCB Bank',
    shortName: 'DCB',
    category: 'Private Sector',
    senderKeywords: ['dcbbank'],
    matchPattern: /dcbbank|\bdcb\s*bank\b/i,
  },
  {
    name: 'Jammu & Kashmir Bank',
    shortName: 'J&K Bank',
    category: 'Private Sector',
    senderKeywords: ['jkbmail', 'jkbank'],
    matchPattern: /jkbank|jkbmail|\bj&k\s*bank\b/i,
  },
  {
    name: 'Dhanlaxmi Bank',
    shortName: 'Dhanlaxmi',
    category: 'Private Sector',
    senderKeywords: ['dhanbank'],
    matchPattern: /dhanbank|\bdhanlaxmi\b/i,
  },
  {
    name: 'Nainital Bank',
    shortName: 'Nainital Bank',
    category: 'Private Sector',
    senderKeywords: ['nainitalbank'],
    matchPattern: /nainitalbank|\bnainital\s*bank\b/i,
  },
  {
    name: 'IDBI Bank',
    shortName: 'IDBI',
    category: 'Private Sector',
    senderKeywords: ['idbi'],
    matchPattern: /\bidbi\b/i,
  },

  // Public Sector Banks
  {
    name: 'SBI',
    shortName: 'State Bank of India',
    category: 'Public Sector',
    senderKeywords: ['sbi.co.in', 'onlinesbi', 'sbicard'],
    matchPattern: /(?:sbi\.co\.in|onlinesbi|sbicard|sbiinb|sbiupi|\bsbi\b|state\s*bank\s*of\s*india)/i,
  },
  {
    name: 'Bank of Baroda',
    shortName: 'BOB',
    category: 'Public Sector',
    senderKeywords: ['bankofbaroda', 'bobibanking'],
    matchPattern: /bankofbaroda|bobibanking|bobsms|bobupi|\bbank\s*of\s*baroda\b/i,
  },
  {
    name: 'Punjab National Bank',
    shortName: 'PNB',
    category: 'Public Sector',
    senderKeywords: ['pnb.co.in', 'pnbindia'],
    matchPattern: /pnb\.co\.in|pnbindia|pnbsms|\bpunjab\s*national\s*bank\b|\bpnb\b/i,
  },
  {
    name: 'Canara Bank',
    shortName: 'Canara',
    category: 'Public Sector',
    senderKeywords: ['canarabank'],
    matchPattern: /canarabank|\bcanara\s*bank\b/i,
  },
  {
    name: 'Union Bank of India',
    shortName: 'Union Bank',
    category: 'Public Sector',
    senderKeywords: ['unionbankofindia'],
    matchPattern: /unionbankofindia|\bunion\s*bank\b/i,
  },
  {
    name: 'Bank of India',
    shortName: 'BOI',
    category: 'Public Sector',
    senderKeywords: ['bankofindia'],
    matchPattern: /bankofindia|\bbank\s*of\s*india\b/i,
  },
  {
    name: 'Indian Bank',
    shortName: 'Indian Bank',
    category: 'Public Sector',
    senderKeywords: ['indianbank'],
    matchPattern: /indianbank|\bindian\s*bank\b/i,
  },
  {
    name: 'Central Bank of India',
    shortName: 'CBI',
    category: 'Public Sector',
    senderKeywords: ['centralbankofindia'],
    matchPattern: /centralbankofindia|\bcentral\s*bank\s*of\s*india\b/i,
  },
  {
    name: 'Indian Overseas Bank',
    shortName: 'IOB',
    category: 'Public Sector',
    senderKeywords: ['iobnet', 'iob.in'],
    matchPattern: /iobnet|iob\.in|\bindian\s*overseas\s*bank\b|\biob\b/i,
  },
  {
    name: 'UCO Bank',
    shortName: 'UCO',
    category: 'Public Sector',
    senderKeywords: ['ucobank'],
    matchPattern: /ucobank|\buco\s*bank\b/i,
  },
  {
    name: 'Bank of Maharashtra',
    shortName: 'BOM',
    category: 'Public Sector',
    senderKeywords: ['mahabank', 'bankofmaharashtra'],
    matchPattern: /mahabank|bankofmaharashtra|\bbank\s*of\s*maharashtra\b/i,
  },
  {
    name: 'Punjab & Sind Bank',
    shortName: 'PSB',
    category: 'Public Sector',
    senderKeywords: ['psbindia'],
    matchPattern: /psbindia|\bpunjab\s*(?:&|and)\s*sind\s*bank\b/i,
  },

  // Small Finance Banks
  {
    name: 'AU Small Finance Bank',
    shortName: 'AU SFB',
    category: 'Small Finance',
    senderKeywords: ['aubank'],
    matchPattern: /aubank|\bau\s*small\s*finance\b|\bau\s*bank\b/i,
  },
  {
    name: 'Equitas Small Finance Bank',
    shortName: 'Equitas',
    category: 'Small Finance',
    senderKeywords: ['equitasbank'],
    matchPattern: /equitasbank|\bequitas\b/i,
  },
  {
    name: 'Ujjivan Small Finance Bank',
    shortName: 'Ujjivan',
    category: 'Small Finance',
    senderKeywords: ['ujjivansfb'],
    matchPattern: /ujjivansfb|\bujjivan\b/i,
  },
  {
    name: 'Jana Small Finance Bank',
    shortName: 'Jana SFB',
    category: 'Small Finance',
    senderKeywords: ['janabank'],
    matchPattern: /janabank|\bjana\s*small\s*finance\b/i,
  },
  {
    name: 'Suryoday Small Finance Bank',
    shortName: 'Suryoday',
    category: 'Small Finance',
    senderKeywords: ['suryodaybank'],
    matchPattern: /suryodaybank|\bsuryoday\b/i,
  },
  {
    name: 'Utkarsh Small Finance Bank',
    shortName: 'Utkarsh',
    category: 'Small Finance',
    senderKeywords: ['utkarsh.bank'],
    matchPattern: /utkarsh\.bank|\butkarsh\s*small\s*finance\b/i,
  },
  {
    name: 'ESAF Small Finance Bank',
    shortName: 'ESAF',
    category: 'Small Finance',
    senderKeywords: ['esafbank'],
    matchPattern: /esafbank|\besaf\b/i,
  },
  {
    name: 'Unity Small Finance Bank',
    shortName: 'Unity SFB',
    category: 'Small Finance',
    senderKeywords: ['theunitybank'],
    matchPattern: /theunitybank|\bunity\s*small\s*finance\b/i,
  },
  {
    name: 'North East Small Finance Bank',
    shortName: 'NESFB',
    category: 'Small Finance',
    senderKeywords: ['nesfb'],
    matchPattern: /\bnesfb\b|\bnorth\s*east\s*small\s*finance\b/i,
  },
  {
    name: 'Shivalik Small Finance Bank',
    shortName: 'Shivalik SFB',
    category: 'Small Finance',
    senderKeywords: ['shivalikbank'],
    matchPattern: /shivalikbank|\bshivalik\b/i,
  },
  {
    name: 'Capital Small Finance Bank',
    shortName: 'Capital SFB',
    category: 'Small Finance',
    senderKeywords: ['capitalbank'],
    matchPattern: /capitalbank|\bcapital\s*small\s*finance\b/i,
  },

  // Payments Banks
  {
    name: 'Airtel Payments Bank',
    shortName: 'Airtel Bank',
    category: 'Payments Bank',
    senderKeywords: ['airtelbank'],
    matchPattern: /airtelbank|\bairtel\s*payments\s*bank\b/i,
  },
  {
    name: 'India Post Payments Bank',
    shortName: 'IPPB',
    category: 'Payments Bank',
    senderKeywords: ['ippbonline'],
    matchPattern: /ippbonline|\bindia\s*post\s*payments\b|\bippb\b/i,
  },
  {
    name: 'Paytm Payments Bank',
    shortName: 'Paytm Bank',
    category: 'Payments Bank',
    senderKeywords: ['paytmbank'],
    matchPattern: /paytmbank|\bpaytm\s*payments\s*bank\b/i,
  },
  {
    name: 'Fino Payments Bank',
    shortName: 'Fino Bank',
    category: 'Payments Bank',
    senderKeywords: ['finobank'],
    matchPattern: /finobank|\bfino\s*payments\s*bank\b/i,
  },
  {
    name: 'Jio Payments Bank',
    shortName: 'Jio Bank',
    category: 'Payments Bank',
    senderKeywords: ['jiopaymentsbank'],
    matchPattern: /jiopaymentsbank|\bjio\s*payments\s*bank\b/i,
  },
  {
    name: 'NSDL Payments Bank',
    shortName: 'NSDL Bank',
    category: 'Payments Bank',
    senderKeywords: ['nsdlbank'],
    matchPattern: /nsdlbank|\bnsdl\s*payments\s*bank\b/i,
  },

  // Foreign Banks Operating in India
  {
    name: 'HSBC India',
    shortName: 'HSBC',
    category: 'Foreign Bank',
    senderKeywords: ['hsbc.bank.in', 'hsbc.co.in', 'hsbc.com', 'hsbcin'],
    matchPattern: /hsbcin|\bhsbc\b/i,
  },
  {
    name: 'Standard Chartered Bank',
    shortName: 'Standard Chartered',
    category: 'Foreign Bank',
    senderKeywords: ['sc.com', 'standardchartered'],
    matchPattern: /standardchartered|scbank|\bstandard\s*chartered\b|@sc\.com/i,
  },
  {
    name: 'DBS Bank India',
    shortName: 'DBS',
    category: 'Foreign Bank',
    senderKeywords: ['dbs.com'],
    matchPattern: /dbsbank|dbsin|\bdbs\b/i,
  },
  {
    name: 'Citibank India',
    shortName: 'Citibank',
    category: 'Foreign Bank',
    senderKeywords: ['citibank', 'citi.com'],
    matchPattern: /citibank|citibk|citi\.com|\bciti\b/i,
  },
  {
    name: 'Deutsche Bank',
    shortName: 'Deutsche Bank',
    category: 'Foreign Bank',
    senderKeywords: ['db.com'],
    matchPattern: /deutsche\s*bank|@db\.com/i,
  },
  {
    name: 'Barclays Bank',
    shortName: 'Barclays',
    category: 'Foreign Bank',
    senderKeywords: ['barclays'],
    matchPattern: /barclays/i,
  },
  {
    name: 'American Express',
    shortName: 'Amex',
    category: 'Foreign Bank',
    senderKeywords: ['americanexpress', 'aexp.com'],
    matchPattern: /americanexpress|amexin|aexp\.com|\bamerican\s*express\b|\bamex\b/i,
  },

  // Co-operative & Neo-Banks
  {
    name: 'Saraswat Bank',
    shortName: 'Saraswat',
    category: 'Co-operative / Neo-Bank',
    senderKeywords: ['saraswatbank'],
    matchPattern: /saraswatbank|\bsaraswat\s*bank\b/i,
  },
  {
    name: 'Cosmos Bank',
    shortName: 'Cosmos',
    category: 'Co-operative / Neo-Bank',
    senderKeywords: ['cosmosbank'],
    matchPattern: /cosmosbank|\bcosmos\s*bank\b/i,
  },
  {
    name: 'SVC Co-operative Bank',
    shortName: 'SVC Bank',
    category: 'Co-operative / Neo-Bank',
    senderKeywords: ['svcbank'],
    matchPattern: /svcbank|\bsvc\s*bank\b/i,
  },
  {
    name: 'Jupiter',
    shortName: 'Jupiter',
    category: 'Co-operative / Neo-Bank',
    senderKeywords: ['jupiter.money'],
    matchPattern: /jupiter\.money|\bjupiter\b/i,
  },
  {
    name: 'Fi Money',
    shortName: 'Fi Money',
    category: 'Co-operative / Neo-Bank',
    senderKeywords: ['fi.money', 'epifi'],
    matchPattern: /fi\.money|epifi|\bfi\s*money\b/i,
  },
  {
    name: 'OneCard',
    shortName: 'OneCard',
    category: 'Co-operative / Neo-Bank',
    senderKeywords: ['getonecard'],
    matchPattern: /getonecard|\bonecard\b/i,
  },
  {
    name: 'Slice',
    shortName: 'Slice',
    category: 'Co-operative / Neo-Bank',
    senderKeywords: ['sliceit.com'],
    matchPattern: /sliceit\.com|\bslice\b/i,
  },
];

export function buildBankGmailQueries(batchSize = 25): string[] {
  const allKeywords = Array.from(
    new Set(INDIAN_BANKS.flatMap((bank) => bank.senderKeywords))
  );

  const queries: string[] = [];
  for (let i = 0; i < allKeywords.length; i += batchSize) {
    const slice = allKeywords.slice(i, i + batchSize);
    queries.push(
      `from:(${slice.join(' OR ')}) (debited OR deducted OR "UPI" OR "spent" OR "withdrawn")`
    );
  }
  return queries;
}
