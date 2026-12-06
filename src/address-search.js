// Address interpretation and ranking only; geocoding stays in location.js.
const HOUSE_NUMBER = /^(\d+[a-z]?(?:[-/]\d+[a-z]?)?)\s+/i;
const STREET_AND_CITY = /^(.+\b(?:street|st|avenue|ave|road|rd|boulevard|blvd|drive|dr|lane|ln|court|ct|circle|cir|way|place|pl|parkway|pkwy|terrace|ter|highway|hwy|trail|trl)\.?(?:\s+(?:north|south|east|west|n|s|e|w|ne|nw|se|sw))?)\s+(.+)$/i;
const GRID_AND_CITY = /^((?:(?:north|south|east|west|n|s|e|w)\s+)?\d+\s+(?:north|south|east|west|n|s|e|w))\s+(.+)$/i;
const STATES = 'AL:Alabama|AK:Alaska|AZ:Arizona|AR:Arkansas|CA:California|CO:Colorado|CT:Connecticut|DE:Delaware|DC:District of Columbia|FL:Florida|GA:Georgia|HI:Hawaii|ID:Idaho|IL:Illinois|IN:Indiana|IA:Iowa|KS:Kansas|KY:Kentucky|LA:Louisiana|ME:Maine|MD:Maryland|MA:Massachusetts|MI:Michigan|MN:Minnesota|MS:Mississippi|MO:Missouri|MT:Montana|NE:Nebraska|NV:Nevada|NH:New Hampshire|NJ:New Jersey|NM:New Mexico|NY:New York|NC:North Carolina|ND:North Dakota|OH:Ohio|OK:Oklahoma|OR:Oregon|PA:Pennsylvania|RI:Rhode Island|SC:South Carolina|SD:South Dakota|TN:Tennessee|TX:Texas|UT:Utah|VT:Vermont|VA:Virginia|WA:Washington|WV:West Virginia|WI:Wisconsin|WY:Wyoming|PR:Puerto Rico|GU:Guam|VI:United States Virgin Islands|AS:American Samoa|MP:Northern Mariana Islands';
const stateCodes = new Map(STATES.split('|').flatMap(pair => { const [code, name] = pair.split(':'); return [[code.toLowerCase(), code], [name.toLowerCase(), code]]; }));
const stateEnding = new RegExp(`(?:^|[,\\s]+)(${[...stateCodes.keys()].sort((a, b) => b.length - a.length).join('|')})$`, 'i');
const WORDS = { n: 'north', s: 'south', e: 'east', w: 'west', ne: 'northeast', nw: 'northwest', se: 'southeast', sw: 'southwest', st: 'street', ave: 'avenue', rd: 'road', blvd: 'boulevard', dr: 'drive', ln: 'lane', ct: 'court', cir: 'circle', pl: 'place', pkwy: 'parkway', ter: 'terrace', hwy: 'highway', trl: 'trail' };
const clean = text => text.replace(/^[,\s]+|[,\s]+$/g, '').replace(/\s+/g, ' ');
const cityKey = text => text.toLowerCase().replace(/[.\s]/g, '');
const streetKey = text => text.toLowerCase().replace(/[.,]/g, ' ').trim().split(/\s+/).map(word => WORDS[word] || word).join(' ');
const houseKey = text => String(text ?? '').toLowerCase().replace(/\s+/g, '');
const join = (...parts) => parts.filter(Boolean).join(', ');

export function planAddressSearch(query, aliases = {}) {
  const withoutUnit = clean(query.replace(/(?:,?\s+)(?:(?:apt\.?|apartment|suite|ste\.?|unit)\s*#?\s*|#\s*)[\w-]+/gi, ''));
  const houseNumber = withoutUnit.match(HOUSE_NUMBER)?.[1];
  function parseLocality(text) {
    let rest = clean(text);
    const country = rest.match(/(?:,?\s+)(usa|u\.?s\.?a?\.?|united states(?: of america)?)$/i)?.[1] || '';
    if (country) rest = clean(rest.slice(0, -country.length));
    const postalCode = rest.match(/(?:^|[,\s]+)(\d{5}(?:-\d{4})?)$/)?.[1] || '';
    if (postalCode) rest = clean(rest.slice(0, -postalCode.length));
    const stateMatch = rest.match(stateEnding);
    const state = stateMatch ? stateCodes.get(stateMatch[1].toLowerCase()) : '';
    if (stateMatch) rest = clean(rest.slice(0, stateMatch.index));
    const alias = Object.entries(aliases).find(([key]) => cityKey(key) === cityKey(rest));
    return { city: alias ? alias[1] : rest, state, postalCode, country, alias: Boolean(alias) };
  }
  let street = '';
  let locality = '';
  if (houseNumber) {
    const comma = withoutUnit.indexOf(',');
    if (comma >= 0) {
      street = withoutUnit.slice(0, comma);
      locality = clean(withoutUnit.slice(comma + 1));
    } else {
      const named = withoutUnit.match(STREET_AND_CITY);
      const grid = withoutUnit.replace(HOUSE_NUMBER, '').match(GRID_AND_CITY);
      if (named) { street = named[1]; locality = named[2]; }
      else if (grid) { street = `${houseNumber} ${grid[1]}`; locality = grid[2]; }
      else {
        // An alias also disambiguates suffix-free streets such as Utah grids.
        const tokens = withoutUnit.split(' ');
        for (let split = tokens.length - 1; split >= 2; split--) {
          const tail = tokens.slice(split).join(' ');
          if (parseLocality(tail).alias) { street = tokens.slice(0, split).join(' '); locality = tail; break; }
        }
      }
    }
    if (!street) street = withoutUnit;
  }
  const context = parseLocality(locality || (!houseNumber ? withoutUnit : ''));
  const expandedLocality = context.alias ? join(context.city, context.state, context.postalCode, context.country) : locality;
  const fullQuery = context.alias ? (street ? join(street, expandedLocality) : expandedLocality) : query;
  const streetName = street.replace(HOUSE_NUMBER, '');
  // Only relax a city when a recognized U.S. state or ZIP anchors the search.
  // Unparsed foreign qualifiers remain intact rather than becoming U.S. queries.
  const region = (context.state || context.postalCode) && !context.city.includes(',')
    ? join(context.state, context.postalCode, context.country) : '';
  const candidates = [
    fullQuery,
    context.alias ? fullQuery : withoutUnit,
    street && region && context.city ? join(street, region) : '',
    street ? join(streetName, expandedLocality || locality) : withoutUnit.replace(HOUSE_NUMBER, ''),
    street && region && context.city ? join(streetName, region) : '',
    expandedLocality || locality,
  ];
  return { houseNumber, streetName, ...context, queries: [...new Set(candidates)].filter(Boolean) };
}

export function addressMatch(place, plan) {
  const address = place.address;
  const street = address.road || address.pedestrian || address.residential || address.footway || '';
  const house = Boolean(plan.houseNumber) && houseKey(address.house_number) === houseKey(plan.houseNumber);
  const road = Boolean(plan.streetName) && streetKey(street) === streetKey(plan.streetName);
  const city = !plan.city || ['city', 'town', 'village', 'municipality', 'hamlet', 'suburb', 'borough'].some(key => cityKey(String(address[key] || '')) === cityKey(plan.city));
  const state = !plan.state || stateCodes.get(String(address.state || '').toLowerCase()) === plan.state || address['ISO3166-2-lvl4'] === `US-${plan.state}`;
  const postal = !plan.postalCode || String(address.postcode || '').slice(0, 5) === plan.postalCode.slice(0, 5);
  return { complete: house && road, context: city && state && postal, score: [Number(house && road), Number(road), Number(house), Number(city), Number(state), Number(postal)] };
}

export function compareAddressMatches(a, b) {
  for (let index = 0; index < a.score.length; index++) {
    if (a.score[index] !== b.score[index]) return b.score[index] - a.score[index];
  }
  return 0;
}
