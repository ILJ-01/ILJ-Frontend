/**
 * Normalization and unification utilities for combining Volunteers and Registrations
 * (Event Registrations & Kiva Registrations) into a clean Admin People Directory.
 */

const PLACEHOLDER_RE = /^(?:-|—|--|na|n\/a|nil|none|null|test|testing|\.+|:?-)$/i;

export function cleanText(value) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/\s+/g, " ").trim();
}

export function isPlaceholderValue(value) {
  const cleaned = cleanText(value);
  return !cleaned || PLACEHOLDER_RE.test(cleaned);
}

export function toTitleCase(str) {
  const cleaned = cleanText(str);
  if (!cleaned) return "";
  const smallWords = new Set(["of", "and", "or", "the", "in", "on", "at", "to", "for", "with"]);
  return cleaned
    .toLowerCase()
    .split(" ")
    .map((word, idx) => {
      if (!word) return "";
      if (idx > 0 && smallWords.has(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

export function normalizePersonName(value) {
  const cleaned = cleanText(value);
  if (isPlaceholderValue(cleaned)) return "";
  return toTitleCase(cleaned);
}

export function normalizePhone(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (!digits || digits.length < 7) return "";
  // Standardize 10-digit Indian numbers when prefixed with 91 / 0
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  if (digits.length > 10 && digits.startsWith("91")) {
    return digits.slice(-10);
  }
  return digits;
}

export function normalizeEmail(value) {
  const cleaned = cleanText(value).toLowerCase();
  if (!cleaned || isPlaceholderValue(cleaned) || !cleaned.includes("@")) {
    return "";
  }
  return cleaned;
}

/**
 * Normalize Sangh names across volunteers & registrations into canonical groups.
 */
export function normalizeSangh(rawSangh) {
  const raw = cleanText(rawSangh);
  if (isPlaceholderValue(raw)) return "Not Mentioned";

  const lower = raw
    .toLowerCase()
    .replace(/[.,()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Ordered canonical matching rules (most specific first)
  const rules = [
    { re: /ridd?h?i\s*sidd?h?i|ridhhi\s*sidhi|ridhi\s*sidhi/, label: "Riddhi Siddhi Jain Sangh" },
    { re: /ruddh?ivardhak\s*parasmani/, label: "Ruddhivardhak Parasmani Jain Sangh" },
    { re: /\bparasmani\b/, label: "Parasmani Jain Sangh" },
    { re: /\brakhi\b|nehru\s*maidan/, label: "Naminath / Rakhi Jain Sangh (Nehru Maidan)" },
    { re: /(naminath|neminath).*dombiv(a|i)?li\s*west/, label: "Naminath Jain Sangh (Dombivli West)" },
    { re: /(naminath|neminath).*dombiv(a|i)?li\s*east/, label: "Naminath Jain Sangh (Dombivli East)" },
    { re: /\bneminath\b.*dombiv(a|i)?li/, label: "Naminath Jain Sangh (Dombivli)" },
    { re: /\b(naminath|neminath)\b/, label: "Naminath Jain Sangh" },
    { re: /chembur.*sthanak|chembur.*stanak/, label: "Chembur Jain Sthanak Sangh" },
    { re: /\bchembur\b/, label: "Chembur Jain Sangh" },
    { re: /zaver\s*road|zaveroad/, label: "Zaver Road Jain Sangh (Mulund West)" },
    { re: /\bnityanand\b/, label: "Nityanand Jain Sangh" },
    { re: /\bsmpt\b|pandurang\s*wadi/, label: "SMPT Jain Sangh (Pandurang Wadi)" },
    { re: /sarvodaya?/, label: "Sarvodaya Jain Sangh" },
    { re: /rajaji\s*(road|path)/, label: "Rajaji Road Jain Sangh" },
    { re: /vile\s*parle\s*east/, label: "Vile Parle East Jain Sangh" },
    { re: /vile\s*parle/, label: "Shree Vile Parle Shwetambar Murtipujak Jain Sangh" },
    { re: /vimal\s*jin|vimaljin/, label: "Shree Vimal Jin Sangh (Palava)" },
    { re: /dinesh\s*bhuvan|dineshbhuvan/, label: "Dinesh Bhuvan Jain Sangh" },
    { re: /achch?algach.*suvidhinath|suvidhinath\s*derasar/, label: "Achalgach Jain Sangh (Suvidhinath Derasar)" },
    { re: /achch?algach/, label: "Achalgach Jain Sangh" },
    { re: /shash?an\s*samrat/, label: "Shasan Samrat Jain Sangh" },
    { re: /vasupujya/, label: "Vasupujya Jain Sangh (Kandivali West)" },
    { re: /fateh\s*baug/, label: "Fateh Baug Jain Sangh" },
    { re: /jambli\s*gully|jambligully|jambli\s*gali/, label: "Jambli Gali Jain Sangh" },
    { re: /mandp?eshwar/, label: "Borivali Mandapeshwar Jain Sangh" },
    { re: /anand\s*kalyan|liberty\s*garden/, label: "Anand Kalyan Jain Sangh (Liberty Garden)" },
    { re: /ashok\s*nagar/, label: "Ashok Nagar Jain Sangh" },
    { re: /daulat\s*nagar/, label: "Daulat Nagar Jain Sangh" },
    { re: /pant\s*nagar/, label: "Pant Nagar Jain Sangh" },
    { re: /narsing\s*lane/, label: "Narsing Lane Jain Sangh" },
    { re: /kalyankari|satyanagar/, label: "Shree Kalyankari Jain Sangh (Satyanagar)" },
    { re: /kalyan\s*kalpataru/, label: "Kalyan Kalpataru Jain Sangh" },
    { re: /kalpataru\s*marudhar/, label: "Shree Kalpataru Marudhar Jain Sangh" },
    { re: /gowalia\s*tank/, label: "Gowalia Tank Jain Sangh" },
    { re: /prathna\s*samaj|prarthana\s*samaj/, label: "Prarthana Samaj Jain Sangh" },
    { re: /devkaran\s*mansion/, label: "Devkaran Mansion Jain Sangh (Marine Lines)" },
    { re: /devkaran\s*murji/, label: "Devkaran Murji Jain Sangh" },
    { re: /dharmanath/, label: "Dharmanath Tapagach Jain Sangh (Mulund)" },
    { re: /haripark/, label: "Shree Haripark Jain Sangh" },
    { re: /mehsana\s*upnagar/, label: "Shree Mehsana Upnagar Jain Sangh" },
    { re: /shantikamal/, label: "Shantikamal Jain Sangh" },
    { re: /chintamani/, label: "Chintamani Parshwanath Jain Sangh" },
    { re: /suparshvanath/, label: "Suparshvanath Jain Sangh" },
    { re: /mirambica/, label: "Mirambica Murtipujak Jain Sangh" },
    { re: /munisuvrat/, label: "Munisuvrat Shwetambar Murtipujak Jain Sangh" },
    { re: /shreyashkar/, label: "Shree Shreyashkar Parshwa Bhakti Jain Sangh" },
    { re: /adinath\s*society/, label: "Adinath Society Jain Sangh (Pune)" },
    { re: /khartargach/, label: "Khartargach Jain Sangh (Bhuj)" },
    { re: /tristutik/, label: "Tristutik Shree Sangh (Teen Thui)" },
    { re: /raj(a)?sthan/, label: "Rajasthan Jain Sangh" },
    { re: /sripal\s*nagar|shripal\s*nagar/, label: "Shripal Nagar Jain Sangh" },
    { re: /\bsangani\b/, label: "Sangani Jain Sangh" },
    { re: /\bsangath\b/, label: "Sangath Jain Sangh" },
  ];

  for (const rule of rules) {
    if (rule.re.test(lower)) return rule.label;
  }

  // Fallback clean formatting
  let formatted = toTitleCase(raw)
    .replace(/\bShangh\b/gi, "Sangh")
    .replace(/\bSangha\b/gi, "Sangh")
    .replace(/\bSang\b/gi, "Sangh")
    .replace(/\bShri\b/gi, "Shree")
    .replace(/\bShru\b/gi, "Shree");
  if (!/sangh/i.test(formatted) && formatted.length <= 28) {
    formatted = `${formatted} Jain Sangh`;
  }
  return formatted;
}

const PINCODE_TO_LOCATION = {
  "400002": "Kalbadevi / Marine Lines",
  "400004": "Girgaon / Prarthana Samaj",
  "400006": "Walkeshwar",
  "400012": "Parel / Lalbaug",
  "400014": "Dadar East",
  "400016": "Mahim",
  "400019": "Matunga",
  "400022": "Sion",
  "400028": "Dadar West",
  "400036": "Gowalia Tank",
  "400037": "Wadala",
  "400050": "Bandra West",
  "400051": "Bandra East",
  "400053": "Andheri West",
  "400054": "Santacruz West",
  "400055": "Santacruz East",
  "400056": "Vile Parle West",
  "400057": "Vile Parle East",
  "400058": "Andheri West",
  "400059": "Andheri East",
  "400060": "Jogeshwari East",
  "400062": "Goregaon West",
  "400063": "Goregaon East",
  "400064": "Malad West",
  "400065": "Goregaon East",
  "400066": "Borivali East",
  "400067": "Kandivali West",
  "400068": "Dahisar East",
  "400069": "Andheri East",
  "400071": "Chembur",
  "400074": "Chembur",
  "400075": "Ghatkopar East",
  "400076": "Powai",
  "400077": "Ghatkopar East",
  "400078": "Bhandup West",
  "400080": "Mulund West",
  "400081": "Mulund East",
  "400086": "Ghatkopar West",
  "400089": "Chembur",
  "400091": "Borivali West",
  "400092": "Borivali West",
  "400093": "Andheri East",
  "400097": "Malad East",
  "400101": "Kandivali East",
  "400102": "Jogeshwari West",
  "400103": "Borivali West",
  "400104": "Goregaon West",
  "400601": "Thane West",
  "400602": "Thane West",
  "400604": "Thane West",
  "401101": "Bhayandar West",
  "401105": "Bhayandar East",
  "401107": "Mira Road",
  "421201": "Dombivli East",
  "421202": "Dombivli West",
  "421204": "Dombivli East (Palava)",
  "421301": "Kalyan West",
  "421302": "Bhiwandi",
  "421306": "Kalyan East",
  "411037": "Pune",
  "380005": "Ahmedabad",
  "380013": "Ahmedabad",
  "380015": "Ahmedabad",
  "382345": "Ahmedabad",
  "384002": "Mehsana",
  "370001": "Bhuj",
  "360007": "Rajkot",
  "306401": "Pali Marwar",
  "457001": "Ratlam",
  "247001": "Saharanpur",
  "122010": "Gurugram",
};

function extractPincode(text) {
  const normalized = String(text || "").replace(/\s+/g, "");
  // Handle typo 7-digit Mumbai pincodes like 4000064 or 4000037
  const sevenDigit = normalized.match(/40000(\d{2})/);
  if (sevenDigit) return `4000${sevenDigit[1]}`;
  // Handle 40064 typo for 400064
  const fiveDigitMumbai = normalized.match(/400(\d{2})(?!\d)/);
  if (fiveDigitMumbai) return `4000${fiveDigitMumbai[1]}`;

  const standard = String(text || "").match(/\b([1-8]\d{2}\s?\d{3})\b/);
  if (standard) return standard[1].replace(/\s+/g, "");

  // Handle shorthand "-64", "Mumbai 64", "pincode 64", "Mumbai-67", "Mumbai 97"
  const shortMatch = String(text || "").match(
    /(?:mumbai|munbai|mumabi|malad|kandivali|borivali|dahisar|chembur|pincode)[\s\-'":]*?(64|66|67|68|71|75|77|78|80|91|92|97|101)\b/i
  );
  if (shortMatch) {
    const suf = shortMatch[1];
    return suf.length === 3 ? `400${suf}` : `4000${suf}`;
  }
  return "";
}

function detectDirectionForSuburb(text, suburbRegex) {
  // Check right after suburb name, e.g. "Malad (West)", "Malad E", "Malad - W", "Malad eest"
  const after = new RegExp(
    `(?:${suburbRegex.source})[\\s,./\\-()']*(east|eest|west|e\\b|w\\b)`,
    "i"
  );
  const mAfter = text.match(after);
  if (mAfter?.[1]) {
    const dir = mAfter[1].toLowerCase();
    return dir.startsWith("e") ? "East" : "West";
  }
  // Check "(E) Malad" or "West Malad"
  const before = new RegExp(
    `(east|west)\\s*[,\\-/]?\\s*(?:${suburbRegex.source})`,
    "i"
  );
  const mBefore = text.match(before);
  if (mBefore?.[1]) {
    return mBefore[1].toLowerCase() === "east" ? "East" : "West";
  }
  return "";
}

/**
 * Clean raw address parts and normalize to canonical Location Group.
 */
/**
 * Label for addresses that were provided but matched none of the location rules.
 * New registrations are normalized on every load, so anything landing here is a signal
 * that a new area/rule should be added below.
 */
export const UNRECOGNISED_LOCATION = "Unrecognised Address (Needs Review)";

/**
 * Base area for a normalized location, so East / West / "Area Not Mentioned" variants can be
 * selected together, e.g. "Borivali West" -> "Borivali", "Borivali (Area Not Mentioned)" -> "Borivali".
 */
export function getLocationArea(normalizedLocation) {
  return (
    cleanText(normalizedLocation)
      .replace(/\s*\((?:area\s+)?not\s+mentioned\)\s*$/i, "")
      .replace(/\s+(?:east|west|\(east\)|\(west\))\s*$/i, "") || normalizedLocation
  );
}

export function normalizeLocation({
  address_line1 = "",
  address_line2 = "",
  address = "",
  city = "",
  district = "",
  state = "",
  pincode = "",
}) {
  const parts = [address_line1, address_line2, address]
    .map(cleanText)
    .filter((v) => v && !PLACEHOLDER_RE.test(v));

  const cityClean = cleanText(city);
  const districtClean = cleanText(district);
  const stateClean = cleanText(state);
  const pincodeClean = cleanText(pincode);

  const rawCombined = [
    ...parts,
    !PLACEHOLDER_RE.test(cityClean) ? cityClean : "",
    !PLACEHOLDER_RE.test(districtClean) ? districtClean : "",
    !PLACEHOLDER_RE.test(stateClean) ? stateClean : "",
    !PLACEHOLDER_RE.test(pincodeClean) ? pincodeClean : "",
  ]
    .filter(Boolean)
    .join(", ");

  const allText = `${parts.join(" ")} ${cityClean} ${districtClean} ${stateClean} ${pincodeClean}`;
  const isOnlyTest =
    !parts.length &&
    (!cityClean || PLACEHOLDER_RE.test(cityClean)) &&
    (!districtClean || PLACEHOLDER_RE.test(districtClean));
  const explicitTest =
    /^test(?:ing)?$/i.test(cleanText(address || address_line1)) ||
    /^test$/i.test(districtClean);

  if (isOnlyTest && !pincodeClean) {
    return {
      normalizedLocation: explicitTest ? "Test / Incomplete" : "Not Mentioned",
      rawAddress: rawCombined || cleanText(address || address_line1),
      pincode: "",
      isTestEntry: explicitTest,
    };
  }

  const detectedPin =
    extractPincode(pincodeClean) || extractPincode(allText);

  const suburbPatterns = [
    { name: "Malad", re: /\b(?:mal[ae]d|mapad)\b/i },
    { name: "Kandivali", re: /\bkandival[iy]?\b/i },
    { name: "Borivali", re: /\bborival[iy]?\b/i },
    { name: "Dahisar", re: /\bdahisar\b/i },
    { name: "Goregaon", re: /\bgoreg[ao]+n\b/i },
    { name: "Jogeshwari", re: /\bjogeshwari\b/i },
    { name: "Andheri", re: /\bandheri\b/i },
    { name: "Vile Parle", re: /\bvile\s*parle\b/i },
    { name: "Santacruz", re: /\bsantacruz\b/i },
    { name: "Bandra", re: /\bbandra\b/i },
    { name: "Ghatkopar", re: /\bghatkopar\b/i },
    { name: "Mulund", re: /\bmulund\b/i },
    { name: "Bhandup", re: /\bbhandup\b/i },
    { name: "Dombivli", re: /\bdombiv(?:a|i|li)+\b/i },
    { name: "Kalyan", re: /\bkalyan\b/i },
    { name: "Thane", re: /\bthane\b/i },
    { name: "Bhayandar", re: /\bbhayand[ae]r\b/i },
  ];

  // 1. Explicit suburb + optional direction in text
  for (const sub of suburbPatterns) {
    if (sub.re.test(allText)) {
      const dir = detectDirectionForSuburb(allText, sub.re);
      if (dir) {
        return {
          normalizedLocation: `${sub.name} ${dir}`,
          rawAddress: rawCombined,
          pincode: detectedPin,
          isTestEntry: explicitTest,
        };
      }
      // If direction wasn't typed, check landmark / pincode for that suburb
      if (
        sub.name === "Malad" &&
        (/marve|adarsh|bhoomi\s*celestia|liberty\s*garden|narsing\s*lane|ramchandra|mamlatdar|mamledar|kanchpada|goraswadi|bhadran|orlem|mindspace|evershine|mitt?al|nl\s*high|n\.?\s*l\.?\s*(?:high|college)|rustomjee|swapnalok|nilanjana/i.test(
          allText
        ) ||
          detectedPin === "400064")
      ) {
        return {
          normalizedLocation: "Malad West",
          rawAddress: rawCombined,
          pincode: detectedPin,
          isTestEntry: explicitTest,
        };
      }
      if (
        sub.name === "Malad" &&
        (/kurar|daftary|manchubhai|bachani|ranisati|dhanjiwadi|tipco/i.test(
          allText
        ) ||
          detectedPin === "400097")
      ) {
        return {
          normalizedLocation: "Malad East",
          rawAddress: rawCombined,
          pincode: detectedPin,
          isTestEntry: explicitTest,
        };
      }
      if (
        sub.name === "Kandivali" &&
        (/shankar|shanker|charkop|mahavir\s*nagar|parekh\s*lane|s\.?\s*v\.?\s*road|ekta\s*bhoomi/i.test(
          allText
        ) ||
          detectedPin === "400067")
      ) {
        return {
          normalizedLocation: "Kandivali West",
          rawAddress: rawCombined,
          pincode: detectedPin,
          isTestEntry: explicitTest,
        };
      }
      if (
        sub.name === "Kandivali" &&
        (/ashok\s*nagar|thakur\s*(?:complex|village)|samata\s*nagar|lokhandwala/i.test(
          allText
        ) ||
          detectedPin === "400101")
      ) {
        return {
          normalizedLocation: "Kandivali East",
          rawAddress: rawCombined,
          pincode: detectedPin,
          isTestEntry: explicitTest,
        };
      }
      if (
        sub.name === "Mulund" &&
        (/sarvodaya|tambe\s*nagar|murar\s*road|v\.?\s*p\.?\s*road|s\.?\s*n\.?\s*road|zaver/i.test(
          allText
        ) ||
          detectedPin === "400080")
      ) {
        return {
          normalizedLocation: "Mulund West",
          rawAddress: rawCombined,
          pincode: detectedPin,
          isTestEntry: explicitTest,
        };
      }
      if (
        sub.name === "Dombivli" &&
        (/palava|gograswadi|pendse\s*nagar|rajaji|sangeeta\s*wadi|cheda\s*road|phadke/i.test(
          allText
        ) ||
          detectedPin === "421201" ||
          detectedPin === "421204")
      ) {
        return {
          normalizedLocation: "Dombivli East",
          rawAddress: rawCombined,
          pincode: detectedPin,
          isTestEntry: explicitTest,
        };
      }
      if (sub.name === "Dombivli" && detectedPin === "421202") {
        return {
          normalizedLocation: "Dombivli West",
          rawAddress: rawCombined,
          pincode: detectedPin,
          isTestEntry: explicitTest,
        };
      }
      if (sub.name === "Thane" && detectedPin && PINCODE_TO_LOCATION[detectedPin]) {
        return {
          normalizedLocation: PINCODE_TO_LOCATION[detectedPin],
          rawAddress: rawCombined,
          pincode: detectedPin,
          isTestEntry: explicitTest,
        };
      }

      // Direction genuinely unknown for suburb (except Thane which is commonly grouped)
      const label =
        sub.name === "Thane" ? "Thane" : `${sub.name} (Area Not Mentioned)`;
      return {
        normalizedLocation: label,
        rawAddress: rawCombined,
        pincode: detectedPin,
        isTestEntry: explicitTest,
      };
    }
  }

  // 2. Landmark-based detection when suburb name was omitted completely
  if (
    /bhoomi\s*celestia|adarsh\s*(?:tower|regal|heritage|excellency|harmony|dugdhalay|dudhalaya|complex|colony|nagar)|marve\s*r(?:oa)?d|ramchandra\s*lane|narsing\s*lane|liberty\s*garden|mamlatdar|kanchpada|bhadran\s*nagar|nl\s*college|swapnalok|rustomjee\s*adarsh/i.test(
      allText
    )
  ) {
    return {
      normalizedLocation: "Malad West",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }
  if (/kurar\s*village|ranisati\s*marg|daftary\s*road/i.test(allText)) {
    return {
      normalizedLocation: "Malad East",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }
  if (/shankar\s*lane|shanker\s*lane|mahavir\s*nagar|charkop/i.test(allText)) {
    return {
      normalizedLocation: "Kandivali West",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }
  if (/anand\s*nagar.*(?:c\.?\s*s\.?\s*road|mayuri|dahisar)/i.test(allText)) {
    return {
      normalizedLocation: "Dahisar East",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }
  if (/\bchembur\b/i.test(allText)) {
    return {
      normalizedLocation: "Chembur",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }
  if (/pant\s*nagar/i.test(allText)) {
    return {
      normalizedLocation: "Ghatkopar East",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }
  if (/palava|gograswadi|pendse\s*nagar|nehru\s*maidan/i.test(allText)) {
    return {
      normalizedLocation: "Dombivli East",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }
  if (/gowalia\s*tank/i.test(allText)) {
    return {
      normalizedLocation: "Gowalia Tank",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }
  if (/princess\s*street|kalbadevi|lohar\s*chawl|marine\s*lines/i.test(allText)) {
    return {
      normalizedLocation: "Kalbadevi / Marine Lines",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }
  if (/walkeshwar/i.test(allText)) {
    return {
      normalizedLocation: "Walkeshwar",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }
  if (/\bvirar\b/i.test(allText)) {
    return {
      normalizedLocation: /east/i.test(allText) ? "Virar East" : "Virar West",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }
  if (/\bpalghar\b/i.test(allText)) {
    return {
      normalizedLocation: "Palghar",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }
  if (/\bmira\s*road\b/i.test(allText)) {
    return {
      normalizedLocation: "Mira Road",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }
  if (/\bbhiwandi\b/i.test(allText)) {
    return {
      normalizedLocation: "Bhiwandi",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }

  // 3. Pincode fallback when text didn't specify a suburb
  if (detectedPin && PINCODE_TO_LOCATION[detectedPin]) {
    return {
      normalizedLocation: PINCODE_TO_LOCATION[detectedPin],
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }

  // 4. Other cities (outside Mumbai)
  if (/ahe?m[ae]?dabad|bhat\s*circle/i.test(allText)) {
    return {
      normalizedLocation: "Ahmedabad",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }
  if (/\bpune\b/i.test(allText)) {
    return {
      normalizedLocation: "Pune",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }
  if (/\bbhuj\b/i.test(allText)) {
    return {
      normalizedLocation: "Bhuj",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }
  if (/\bmehsana\b/i.test(allText)) {
    return {
      normalizedLocation: "Mehsana",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }
  if (/\brajkot\b/i.test(allText)) {
    return {
      normalizedLocation: "Rajkot",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }
  if (/\bratlam\b/i.test(allText)) {
    return {
      normalizedLocation: "Ratlam",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }
  if (/pali\s*marwar/i.test(allText)) {
    return {
      normalizedLocation: "Pali Marwar",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }
  if (/gurugram|gurgaon/i.test(allText)) {
    return {
      normalizedLocation: "Gurugram",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }
  if (/saharanpur/i.test(allText)) {
    return {
      normalizedLocation: "Saharanpur",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }
  if (/\bdubai\b/i.test(allText)) {
    return {
      normalizedLocation: "Dubai",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }
  if (/kitchener|ontario/i.test(allText)) {
    return {
      normalizedLocation: "Kitchener (Canada)",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }

  // 5. Generic Mumbai without suburb/area
  if (/mum?bai|munbai|mumabi|greater\s*mumbai|mumbai\s*suburban/i.test(allText)) {
    return {
      normalizedLocation: "Mumbai (Area Not Mentioned)",
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }

  if (cityClean && !PLACEHOLDER_RE.test(cityClean)) {
    return {
      normalizedLocation: toTitleCase(cityClean),
      rawAddress: rawCombined,
      pincode: detectedPin,
      isTestEntry: explicitTest,
    };
  }

  return {
    normalizedLocation: explicitTest
      ? "Test / Incomplete"
      : rawCombined
        ? UNRECOGNISED_LOCATION
        : "Not Mentioned",
    rawAddress: rawCombined,
    pincode: detectedPin,
    isTestEntry: explicitTest,
  };
}

/**
 * Combine and normalize Volunteers, Event Registrations, and Kiva Registrations.
 * Returns both raw normalized entries (`allRecords`) and deduplicated merged profiles (`uniquePersons`).
 */
export function buildUnifiedPeopleDirectory({
  volunteers = [],
  eventRegistrations = [],
  kivaRegistrations = [],
  projectsMap = {},
}) {
  const allRecords = [];

  volunteers.forEach((v) => {
    const fullName =
      normalizePersonName(
        [v.first_name, v.middle_name, v.last_name].filter(Boolean).join(" ")
      ) || "Unnamed Volunteer";
    const phone = normalizePhone(v.mobile_number);
    const email = normalizeEmail(v.email);
    const loc = normalizeLocation({
      address_line1: v.address_line1,
      address_line2: v.address_line2,
      city: v.city,
      district: v.district,
      state: v.state,
      pincode: v.pincode,
    });
    const normalizedSangh = normalizeSangh(v.sangh_name);
    const isTest =
      loc.isTestEntry ||
      /^test/i.test(fullName) ||
      /^test/i.test(email);

    allRecords.push({
      recordId: `vol-${v.id}`,
      sourceType: "Volunteer",
      sourceLabel: `Volunteer (${v.ilj_id || "ILJ"})`,
      iljId: v.ilj_id || "",
      fullName,
      phone,
      rawPhone: cleanText(v.mobile_number),
      email,
      gender: cleanText(v.gender),
      age: v.age ?? "",
      dob: cleanText(v.dob),
      normalizedLocation: loc.normalizedLocation,
      rawAddress: loc.rawAddress,
      pincode: loc.pincode || cleanText(v.pincode),
      normalizedSangh,
      rawSangh: cleanText(v.sangh_name),
      designation: cleanText(v.designation),
      activityStatus: cleanText(v.activity_status) || "Active",
      createdAt: v.created_at,
      isTestEntry: isTest,
      rawRecord: v,
    });
  });

  eventRegistrations.forEach((er) => {
    const proj = projectsMap[er.project_id];
    const eventName = proj?.title
      ? proj.title.split(":")[0].trim()
      : "Event Registration";
    const fullName = normalizePersonName(er.full_name) || "Unnamed Registrant";
    const phone =
      normalizePhone(er.whatsapp_number) || normalizePhone(er.mobile_number);
    const email = normalizeEmail(er.email);
    const loc = normalizeLocation({ address: er.address });
    const normalizedSangh = normalizeSangh(er.sangh_name);
    const isTest =
      loc.isTestEntry ||
      /^test/i.test(fullName) ||
      /^test/i.test(email) ||
      /^test/i.test(cleanText(er.address));

    allRecords.push({
      recordId: `er-${er.id}`,
      sourceType: "Event Registration",
      sourceLabel: eventName,
      iljId: "",
      fullName,
      phone,
      rawPhone: cleanText(er.whatsapp_number || er.mobile_number),
      email,
      gender: cleanText(er.gender),
      age: er.age ?? "",
      dob: cleanText(er.dob),
      normalizedLocation: loc.normalizedLocation,
      rawAddress: loc.rawAddress,
      pincode: loc.pincode,
      normalizedSangh,
      rawSangh: cleanText(er.sangh_name),
      designation: "",
      activityStatus: "",
      createdAt: er.created_at,
      isTestEntry: isTest,
      rawRecord: er,
    });
  });

  kivaRegistrations.forEach((kr) => {
    const fullName = normalizePersonName(kr.full_name) || "Unnamed Registrant";
    const phone = normalizePhone(kr.mobile_number);
    const isTest = /^test/i.test(fullName);

    allRecords.push({
      recordId: `kiva-${kr.id}`,
      sourceType: "Kiva Registration",
      sourceLabel: "KIVA Session",
      iljId: cleanText(kr.ilj_id),
      fullName,
      phone,
      rawPhone: cleanText(kr.mobile_number),
      email: "",
      gender: "",
      age: "",
      dob: "",
      normalizedLocation: "Not Mentioned",
      rawAddress: "",
      pincode: "",
      normalizedSangh: "Not Mentioned",
      rawSangh: "",
      designation: "",
      activityStatus: cleanText(kr.attendance_status),
      createdAt: kr.created_at,
      isTestEntry: isTest,
      rawRecord: kr,
    });
  });

  // Merge duplicate people by iljId, normalized phone, or normalized email
  const personMap = new Map();
  const keyToPersonKey = new Map();

  const pickBetterLocation = (currLoc, nextLoc) => {
    const isWeak = (l) =>
      !l ||
      l === "Not Mentioned" ||
      l === "Test / Incomplete" ||
      l === UNRECOGNISED_LOCATION ||
      l === "Mumbai (Area Not Mentioned)" ||
      l.includes("(Area Not Mentioned)");
    if (!currLoc || currLoc === "Not Mentioned" || currLoc === "Test / Incomplete" || currLoc === UNRECOGNISED_LOCATION) {
      return nextLoc;
    }
    if (isWeak(currLoc) && !isWeak(nextLoc)) return nextLoc;
    return currLoc;
  };

  const pickBetterSangh = (currSangh, nextSangh) => {
    if (!currSangh || currSangh === "Not Mentioned") return nextSangh;
    return currSangh;
  };

  allRecords.forEach((rec) => {
    const candidateKeys = [];
    if (rec.iljId) candidateKeys.push(`ilj:${rec.iljId.toUpperCase()}`);
    if (rec.phone) candidateKeys.push(`phone:${rec.phone}`);
    if (rec.email) candidateKeys.push(`email:${rec.email}`);

    let matchedKey = null;
    for (const k of candidateKeys) {
      if (keyToPersonKey.has(k)) {
        matchedKey = keyToPersonKey.get(k);
        break;
      }
    }

    if (!matchedKey) {
      matchedKey = candidateKeys[0] || `rec:${rec.recordId}`;
      personMap.set(matchedKey, {
        personKey: matchedKey,
        iljId: rec.iljId,
        fullName: rec.fullName,
        phone: rec.phone,
        rawPhone: rec.rawPhone,
        email: rec.email,
        gender: rec.gender,
        age: rec.age,
        dob: rec.dob,
        normalizedLocation: rec.normalizedLocation,
        rawAddress: rec.rawAddress,
        pincode: rec.pincode,
        normalizedSangh: rec.normalizedSangh,
        rawSangh: rec.rawSangh,
        designation: rec.designation,
        activityStatus: rec.activityStatus,
        sources: [rec.sourceLabel],
        sourceTypes: [rec.sourceType],
        records: [rec],
        isTestEntry: rec.isTestEntry,
      });
    } else {
      const existing = personMap.get(matchedKey);
      if (!existing.iljId && rec.iljId) existing.iljId = rec.iljId;
      if (rec.sourceType === "Volunteer" && existing.sourceTypes[0] !== "Volunteer") {
        existing.fullName = rec.fullName;
        existing.designation = rec.designation;
        existing.activityStatus = rec.activityStatus;
      }
      if (!existing.phone && rec.phone) {
        existing.phone = rec.phone;
        existing.rawPhone = rec.rawPhone;
      }
      if (!existing.email && rec.email) existing.email = rec.email;
      if (!existing.gender && rec.gender) existing.gender = rec.gender;
      if (!existing.age && rec.age) existing.age = rec.age;
      if (!existing.dob && rec.dob) existing.dob = rec.dob;

      const betterLoc = pickBetterLocation(
        existing.normalizedLocation,
        rec.normalizedLocation
      );
      if (betterLoc !== existing.normalizedLocation) {
        existing.normalizedLocation = betterLoc;
        if (rec.rawAddress) existing.rawAddress = rec.rawAddress;
      } else if (!existing.rawAddress && rec.rawAddress) {
        existing.rawAddress = rec.rawAddress;
      }

      if (!existing.pincode && rec.pincode) existing.pincode = rec.pincode;

      const betterSangh = pickBetterSangh(
        existing.normalizedSangh,
        rec.normalizedSangh
      );
      if (betterSangh !== existing.normalizedSangh) {
        existing.normalizedSangh = betterSangh;
        if (rec.rawSangh) existing.rawSangh = rec.rawSangh;
      }

      if (!existing.sources.includes(rec.sourceLabel)) {
        existing.sources.push(rec.sourceLabel);
      }
      if (!existing.sourceTypes.includes(rec.sourceType)) {
        existing.sourceTypes.push(rec.sourceType);
      }
      existing.records.push(rec);
      existing.isTestEntry = existing.isTestEntry && rec.isTestEntry;
    }

    candidateKeys.forEach((k) => keyToPersonKey.set(k, matchedKey));
  });

  const uniquePersons = Array.from(personMap.values()).sort((a, b) =>
    a.fullName.localeCompare(b.fullName)
  );

  return { allRecords, uniquePersons };
}
