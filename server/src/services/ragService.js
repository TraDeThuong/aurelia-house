import prisma from "../lib/prisma.js";

export function normalizeText(text = "") {
  return String(text)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

function tokenize(text = "") {
  return normalizeText(text)
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

export async function getResortKnowledgeChunks() {
  const settings = await prisma.setting.findFirst({ orderBy: { id: "asc" } });
  const checkInTime = settings?.checkInTime || "14:00";
  const checkOutTime = settings?.checkOutTime || "11:00";
  const breakfastPrice = Number(settings?.breakfastPrice ?? 150000);
  const taxRate = Number(settings?.taxRate ?? 8);
  const depositRate = Number(settings?.depositRate ?? 30);
  const minNights = Number(settings?.minBookingLength ?? 1);
  const maxNights = Number(settings?.maxBookingLeng ?? 30);
  const maxGuests = Number(settings?.maxGuestPerBooking ?? 10);
  const resortName = settings?.resortName || "The Wild Oasis Đà Lạt";
  const contactPhone = settings?.contactPhone || "+84 263 388 9999";
  const contactEmail = settings?.contactEmail || "concierge@thewildoasis.vn";
  const resortAddress =
    settings?.resortAddress || "Hồ Tuyền Lâm, Phường 4, TP. Đà Lạt, Lâm Đồng";

  return [
    {
      id: "checkin-checkout-policy",
      title: "Check-in & Check-out Policy",
      keywords: [
        "check in",
        "check-in",
        "checkin",
        "check out",
        "check-out",
        "checkout",
        "nhan phong",
        "tra phong",
        "gio",
        "early",
        "late",
        "som",
        "muon",
      ],
      content: `${resortName} standard check-in starts at ${checkInTime} and check-out is before ${checkOutTime}. Early check-in or late check-out can be requested in advance through reception depending on cabin turnover availability.`,
    },
    {
      id: "breakfast-dining",
      title: "Breakfast & Dining Services",
      keywords: [
        "breakfast",
        "an sang",
        "bua sang",
        "food",
        "dining",
        "do an",
        "menu",
        "bbq",
      ],
      content: `Daily artisan highland breakfast is served from 07:00 to 10:00 at ${breakfastPrice.toLocaleString("vi-VN")} VND per guest per night. Guests can add breakfast during booking or at check-in. Private BBQ terrace setups are also available for family cabins.`,
    },
    {
      id: "payment-deposit-tax",
      title: "Payment, Deposit, Tax & Hold Expiry",
      keywords: [
        "payment",
        "pay",
        "deposit",
        "tax",
        "vat",
        "vietqr",
        "coc",
        "thue",
        "thanh toan",
        "cancel",
        "huy",
        "expire",
        "15",
      ],
      content: `All guest portal bookings include ${taxRate}% VAT/service tax and require a ${depositRate}% upfront deposit (or 100% full settlement) via VietQR. Unpaid unconfirmed holds are automatically held for 15 minutes before releasing the dates back to inventory.`,
    },
    {
      id: "stay-rules-capacity",
      title: "Stay Duration & Guest Capacity Rules",
      keywords: [
        "nights",
        "dem",
        "toi da",
        "toi thieu",
        "guests",
        "khach",
        "suc chua",
        "capacity",
        "children",
        "pet",
        "rule",
        "noi quy",
      ],
      content: `Minimum stay is ${minNights} night(s) and maximum stay is ${maxNights} nights per booking, with up to ${maxGuests} guests per reservation depending on cabin max capacity. Quiet forest hours apply from 22:00 to 06:00.`,
    },
    {
      id: "location-shuttle-contact",
      title: "Location, Airport Shuttle & Concierge Contact",
      keywords: [
        "address",
        "dia chi",
        "location",
        "shuttle",
        "airport",
        "san bay",
        "xe dua don",
        "lien he",
        "hotline",
        "phone",
        "email",
        "da lat",
      ],
      content: `${resortName} is located at ${resortAddress} (about 30 minutes from Lien Khuong Airport). Private shuttle transfers can be arranged via Concierge at ${contactPhone} or ${contactEmail}.`,
    },
  ];
}

export async function retrieveRelevantKnowledge(query, topK = 3) {
  const chunks = await getResortKnowledgeChunks();
  const normalizedQuery = normalizeText(query);
  const queryTokens = tokenize(query);

  const scored = chunks.map((chunk) => {
    let score = 0;
    for (const kw of chunk.keywords) {
      if (normalizedQuery.includes(kw)) {
        score += kw.includes(" ") ? 3 : 2;
      }
    }
    const contentNorm = normalizeText(`${chunk.title} ${chunk.content}`);
    for (const token of queryTokens) {
      if (contentNorm.includes(token)) {
        score += 0.5;
      }
    }
    return { ...chunk, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const matched = scored.filter((c) => c.score > 0).slice(0, topK);
  return matched.length > 0 ? matched : scored.slice(0, 2);
}
