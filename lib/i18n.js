export const LANG_STORAGE_KEY = "tabletap_lang";

export function normalizeLang(value) {
  return value === "hi" ? "hi" : "en";
}

export function getStoredLang() {
  if (typeof window === "undefined") return "en";
  try {
    return normalizeLang(window.localStorage.getItem(LANG_STORAGE_KEY));
  } catch {
    return "en";
  }
}

export function setStoredLang(lang) {
  const safe = normalizeLang(lang);
  if (typeof window === "undefined") return safe;
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, safe);
  } catch {
    // Ignore storage quota or private-browsing errors.
  }
  return safe;
}

export function getDishName(item, lang = "en") {
  if (!item) return "";
  const en = item.name ?? item.item_name ?? item.itemName ?? "";
  if (normalizeLang(lang) === "hi") {
    const hi = item.name_hi ?? item.nameHi ?? item.menu_items?.name_hi ?? "";
    if (typeof hi === "string" && hi.trim().length > 0) return hi.trim();
  }
  return String(en || "");
}

export function getDishCategory(item, lang = "en") {
  if (!item) return "";
  const en = item.category ?? item.cat ?? "";
  if (normalizeLang(lang) === "hi") {
    const hi = item.category_hi ?? item.categoryHi ?? "";
    if (typeof hi === "string" && hi.trim().length > 0) return hi.trim();
  }
  return String(en || "");
}

export function getDishDescription(item, lang = "en") {
  if (!item) return "";
  const en = item.description ?? item.desc ?? "";
  if (normalizeLang(lang) === "hi") {
    const hi = item.description_hi ?? item.descriptionHi ?? "";
    if (typeof hi === "string" && hi.trim().length > 0) return hi.trim();
  }
  return String(en || "");
}

export function matchesDishQuery(item, rawQuery) {
  const q = String(rawQuery || "").trim().toLowerCase();
  if (!q) return true;
  const haystacks = [
    item?.name,
    item?.name_hi,
    item?.nameHi,
    item?.desc,
    item?.description,
    item?.description_hi,
    item?.descriptionHi,
    item?.cat,
    item?.category,
    item?.category_hi,
    item?.categoryHi,
  ];
  return haystacks.some((val) => typeof val === "string" && val.toLowerCase().includes(q));
}

export const LABELS = {
  en: {
    // Shared
    menu: "Menu",
    all: "All",
    pureVegOnly: "Pure Veg Only",
    allMenu: "All Menu",
    veg: "Veg",
    nonVeg: "Non-Veg",
    bestseller: "Bestseller",
    searchDishes: "Search dishes",
    add: "Add",
    half: "Half",
    full: "Full",
    soldOut: "Sold Out",
    customize: "Customize",
    onlyLeft: (n) => `Only ${n} left`,
    items: (n) => `${n} ${n === 1 ? "item" : "items"}`,
    total: "Total",
    subtotal: "Subtotal",
    gst: "GST",
    discount: "Discount",
    grandTotal: "Grand Total",
    open: "Open",
    closed: "Closed",
    table: "Table",
    close: "Close",
    back: "Back",
    clear: "Clear",
    noMatchingDishes: "No dishes match your search.",
    // Check-in
    enterTablePin: "Enter 4-Digit Table PIN",
    askStaffForPin: "Ask your server or check the table tent card for today's PIN.",
    yourNameOptional: "Your Name (Optional)",
    phoneOptional: "Mobile Number (Optional)",
    verifyAndOrder: "Verify & Start Ordering",
    verifying: "Verifying...",
    browseMenuOnly: "Browse Menu Only",
    joinExistingBill: "View Active Table Bill",
    storeClosedTitle: "Kitchen is currently closed",
    storeClosedBody: "You can still browse our menu. Ordering resumes when the restaurant opens.",
    // OrderApp
    myBillAndOrders: "My Bill & Orders",
    viewCart: "View Cart",
    sendToKitchen: "Send to Kitchen",
    sending: "Sending...",
    kitchenNote: "Kitchen note (optional)",
    kitchenNotePlaceholder: "e.g., Less spicy, serve together...",
    requestBill: "Request Bill",
    billRequested: "Bill Requested",
    payOnline: "Pay Online",
    downloadGstReceipt: "Download GST Receipt",
    browseModeBanner: "Ready to order? Enter Table PIN",
    browseModeHint: "Viewing menu in read-only mode.",
    enterPinCta: "Enter PIN",
    sessionClosedTitle: "Session Closed",
    sessionClosedBody: "This table bill has already been settled or closed. Re-scan the table QR or start fresh to order again.",
    startFresh: "Start Fresh / Re-scan Table",
    viewLastReceipt: "View Last Receipt",
    yourCart: "Your Order Cart",
    emptyCart: "Your cart is empty.",
    orderRounds: "Placed Rounds",
    noRoundsYet: "No orders placed yet for this table.",
    paidReceipt: "Paid Receipt",
    thankYou: "Thank you for dining with us!",
    round: "Round",
    // KDS
    kdsTitle: "Kitchen Display",
    newStatus: "New",
    preparingStatus: "Preparing",
    readyStatus: "Ready",
    serveAction: "Serve",
    startCooking: "Start Cooking",
    markReady: "Mark Ready",
    markServed: "Mark Served",
    allDaySummary: "All-Day Dish Summary",
    kitchenNotes: "Kitchen Notes",
    noActiveTickets: "All caught up! No active kitchen tickets.",
    soundOn: "Sound On",
    soundOff: "Muted",
    testSound: "Test",
    tapToEnableAudio: "Tap to enable audio",
    dineIn: "Dine-In",
    parcel: "Parcel",
    carDineIn: "Car",
    pendingPlates: "pending",
    noPendingDishes: "No pending dishes right now.",
    // Waiter
    waiterTitle: "Waiter Order Pad",
    tables: "Tables",
    activeQuickOrders: "Active Parcel / Car",
    newParcel: "New Parcel",
    newCarOrder: "New Car Dine-In",
    vehicleNo: "Vehicle Number (Optional)",
    free: "Free",
    occupied: "Occupied",
    billReqShort: "Bill Req.",
    changeTable: "Change",
    reviewOrder: "Review Order",
    punchOrder: "Send to Kitchen",
    selectDestination: "Select a table or quick order",
  },
  hi: {
    // Shared
    menu: "मेनू",
    all: "सभी",
    pureVegOnly: "केवल शाकाहारी",
    allMenu: "पूरा मेनू",
    veg: "शाकाहारी",
    nonVeg: "मांसाहारी",
    bestseller: "बेस्टसेलर",
    searchDishes: "डिश खोजें",
    add: "जोड़ें",
    half: "हाफ़",
    full: "फ़ुल",
    soldOut: "समाप्त",
    customize: "विकल्प चुनें",
    onlyLeft: (n) => `सिर्फ़ ${n} बचे हैं`,
    items: (n) => `${n} आइटम`,
    total: "कुल",
    subtotal: "उप-योग",
    gst: "जीएसटी",
    discount: "छूट",
    grandTotal: "कुल राशि",
    open: "खुला",
    closed: "बंद",
    table: "टेबल",
    close: "बंद करें",
    back: "वापस",
    clear: "हटाएँ",
    noMatchingDishes: "आपकी खोज से कोई डिश नहीं मिली।",
    // Check-in
    enterTablePin: "4-अंकीय टेबल पिन डालें",
    askStaffForPin: "आज के पिन के लिए वेटर से पूछें या टेबल कार्ड देखें।",
    yourNameOptional: "आपका नाम (वैकल्पिक)",
    phoneOptional: "मोबाइल नंबर (वैकल्पिक)",
    verifyAndOrder: "सत्यापित करें और ऑर्डर करें",
    verifying: "जाँच हो रही है...",
    browseMenuOnly: "सिर्फ़ मेनू देखें",
    joinExistingBill: "चालू टेबल बिल देखें",
    storeClosedTitle: "किचन अभी बंद है",
    storeClosedBody: "आप अभी भी हमारा मेनू देख सकते हैं। रेस्टोरेंट खुलने पर ऑर्डर शुरू होंगे।",
    // OrderApp
    myBillAndOrders: "मेरा बिल और ऑर्डर",
    viewCart: "कार्ट देखें",
    sendToKitchen: "किचन में भेजें",
    sending: "भेजा जा रहा है...",
    kitchenNote: "किचन के लिए निर्देश (वैकल्पिक)",
    kitchenNotePlaceholder: "जैसे: कम तीखा, एक साथ परोसें...",
    requestBill: "बिल मंगाएँ",
    billRequested: "बिल मांगा गया",
    payOnline: "ऑनलाइन भुगतान करें",
    downloadGstReceipt: "जीएसटी रसीद डाउनलोड करें",
    browseModeBanner: "ऑर्डर करने के लिए टेबल पिन डालें",
    browseModeHint: "मेनू केवल देखने के लिए खुला है।",
    enterPinCta: "पिन डालें",
    sessionClosedTitle: "सेशन बंद हो गया",
    sessionClosedBody: "इस टेबल का बिल पहले ही बंद या सेटल हो चुका है। नया ऑर्डर करने के लिए QR दोबारा स्कैन करें।",
    startFresh: "नया ऑर्डर / QR स्कैन करें",
    viewLastReceipt: "पिछली रसीद देखें",
    yourCart: "आपका ऑर्डर कार्ट",
    emptyCart: "आपका कार्ट खाली है।",
    orderRounds: "भेजे गए राउंड",
    noRoundsYet: "इस टेबल से अभी कोई ऑर्डर नहीं भेजा गया।",
    paidReceipt: "भुगतान रसीद",
    thankYou: "हमारे यहाँ पधारने के लिए धन्यवाद!",
    round: "राउंड",
    // KDS
    kdsTitle: "किचन डिस्प्ले",
    newStatus: "नया",
    preparingStatus: "बन रहा है",
    readyStatus: "तैयार",
    serveAction: "परोसें",
    startCooking: "बनाना शुरू करें",
    markReady: "तैयार मार्क करें",
    markServed: "सर्व किया",
    allDaySummary: "कुल पेंडिंग डिश",
    kitchenNotes: "किचन नोट्स",
    noActiveTickets: "सब पूरा हो गया! कोई पेंडिंग टिकट नहीं है।",
    soundOn: "आवाज़ चालू",
    soundOff: "म्यूट",
    testSound: "टेस्ट",
    tapToEnableAudio: "आवाज़ चालू करने के लिए टैप करें",
    dineIn: "डाइन-इन",
    parcel: "पार्सल",
    carDineIn: "कार",
    pendingPlates: "बाकी",
    noPendingDishes: "अभी कोई पेंडिंग डिश नहीं है।",
    // Waiter
    waiterTitle: "वेटर ऑर्डर पैड",
    tables: "टेबल",
    activeQuickOrders: "चालू पार्सल / कार",
    newParcel: "नया पार्सल",
    newCarOrder: "नया कार ऑर्डर",
    vehicleNo: "गाड़ी नंबर (वैकल्पिक)",
    free: "खाली",
    occupied: "व्यस्त",
    billReqShort: "बिल माँगा",
    changeTable: "बदलें",
    reviewOrder: "ऑर्डर देखें",
    punchOrder: "किचन में भेजें",
    selectDestination: "टेबल या क्विक ऑर्डर चुनें",
  },
};

export function t(lang, key, ...args) {
  const dict = LABELS[normalizeLang(lang)] || LABELS.en;
  const entry = dict[key] ?? LABELS.en[key];
  if (typeof entry === "function") return entry(...args);
  return entry ?? key;
}
