import bcrypt from "bcryptjs";

const DEFAULT_BREAKFAST_PRICE = 150000;

function addDays(days, withTime = false) {
  const date = addDaysFromNow(days);
  if (!withTime) date.setUTCHours(0, 0, 0, 0);
  return date;
}

function addDaysFromNow(days) {
  return new Date(Date.now() + days * 86400000);
}

function isSameUtcDay(a, b) {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

function diffUtcDays(endDate, startDate) {
  const endUtc = Date.UTC(
    endDate.getUTCFullYear(),
    endDate.getUTCMonth(),
    endDate.getUTCDate(),
  );
  const startUtc = Date.UTC(
    startDate.getUTCFullYear(),
    startDate.getUTCMonth(),
    startDate.getUTCDate(),
  );
  return Math.round((endUtc - startUtc) / 86400000);
}

function resolveBookingStatus(startDate, endDate) {
  const today = new Date();
  const startIsToday = isSameUtcDay(startDate, today);
  const endIsToday = isSameUtcDay(endDate, today);

  if (endDate < today && !endIsToday) return "checked-out";
  if (startDate > today || startIsToday) return "unconfirmed";
  if ((endDate > today || endIsToday) && startDate < today && !startIsToday) {
    return "checked-in";
  }
  return "unconfirmed";
}

export const seedCabins = [
  {
    name: "001",
    maxCapacity: 2,
    regularPrice: 1500000,
    discount: 0,
    image: "/uploads/cabins/cabin-001.jpg",
    description:
      "Bungalow Rừng Thông 001 tại Đà Lạt — không gian gỗ thông ấm cúng dành cho cặp đôi, có lò sưởi, bếp nhỏ tiện nghi và ban công riêng ngắm sương sớm giữa đồi thông.",
  },
  {
    name: "002",
    maxCapacity: 2,
    regularPrice: 2100000,
    discount: 200000,
    image: "/uploads/cabins/cabin-002.jpg",
    description:
      "Cabin Săn Mây 002 hướng thung lũng — thiết kế gỗ mộc sang trọng cho 2 người, trang bị giường king-size, bồn tắm gỗ ngâm mình và hiên ngoài trời đón gió núi.",
  },
  {
    name: "003",
    maxCapacity: 4,
    regularPrice: 2400000,
    discount: 0,
    image: "/uploads/cabins/cabin-003.jpg",
    description:
      "Nhà Gỗ Đồi Chè 003 phù hợp gia đình nhỏ tối đa 4 khách. Nội thất gỗ tự nhiên thoáng đãng, phòng khách rộng, khu bếp đầy đủ dụng cụ và sân hiên BBQ riêng.",
  },
  {
    name: "004",
    maxCapacity: 4,
    regularPrice: 3200000,
    discount: 350000,
    image: "/uploads/cabins/cabin-004.jpg",
    description:
      "Villa Hồ Tuyền Lâm 004 dành cho gia đình 4 người — sở hữu tầm nhìn mặt hồ yên bình, 2 phòng ngủ riêng biệt, phòng tắm chuẩn spa và bồn tắm nước nóng ngoài trời.",
  },
  {
    name: "005",
    maxCapacity: 6,
    regularPrice: 3800000,
    discount: 0,
    image: "/uploads/cabins/cabin-005.jpg",
    description:
      "Cabin Suối Mơ 005 sức chứa 6 khách cho nhóm bạn hoặc gia đình. Nằm cạnh dòng suối mát lành, có khu sinh hoạt chung rộng rãi, lò sưởi ấm áp và sân vườn riêng.",
  },
  {
    name: "006",
    maxCapacity: 6,
    regularPrice: 4800000,
    discount: 500000,
    image: "/uploads/cabins/cabin-006.jpg",
    description:
      "Lodge Cao Nguyên 006 cao cấp cho tối đa 6 khách — không gian gỗ thủ công tinh tế, phòng ăn lớn, bếp hiện đại cùng bồn tắm sục ngoài trời ngắm hoàng hôn núi rừng.",
  },
  {
    name: "007",
    maxCapacity: 8,
    regularPrice: 5500000,
    discount: 600000,
    image: "/uploads/cabins/cabin-007.jpg",
    description:
      "Biệt Thự Thông Reo 007 dành cho đại gia đình hoặc nhóm bạn tối đa 8 người. Gồm nhiều phòng ngủ khép kín, hai khu tiếp khách, bếp lớn và sân hiên tiệc tối.",
  },
  {
    name: "008",
    maxCapacity: 10,
    regularPrice: 8500000,
    discount: 0,
    image: "/uploads/cabins/cabin-008.jpg",
    description:
      "Grand Villa Đại Ngàn 008 sang trọng bậc nhất cho đoàn lên tới 10 khách — kiến trúc gỗ nguyên khối đẳng cấp, phòng ăn tiệc gia đình, phòng tắm spa và khu vực bồn sục riêng giữa thiên nhiên.",
  },
];

export const seedGuests = [
  // Khách Việt Nam
  {
    fullName: "Nguyễn Minh Anh",
    email: "minhanh.nguyen@gmail.com",
    nationality: "Vietnam",
    nationalID: "079301004512",
    countryFlag: "https://flagcdn.com/vn.svg",
  },
  {
    fullName: "Trần Quốc Bảo",
    email: "quocbao.tran@gmail.com",
    nationality: "Vietnam",
    nationalID: "001095018234",
    countryFlag: "https://flagcdn.com/vn.svg",
  },
  {
    fullName: "Lê Thảo Vy",
    email: "thaovy.le@gmail.com",
    nationality: "Vietnam",
    nationalID: "079198023491",
    countryFlag: "https://flagcdn.com/vn.svg",
  },
  {
    fullName: "Phạm Hoàng Nam",
    email: "hoangnam.pham@yahoo.com",
    nationality: "Vietnam",
    nationalID: "048092007845",
    countryFlag: "https://flagcdn.com/vn.svg",
  },
  {
    fullName: "Võ Ngọc Hân",
    email: "ngochan.vo@gmail.com",
    nationality: "Vietnam",
    nationalID: "079300015678",
    countryFlag: "https://flagcdn.com/vn.svg",
  },
  {
    fullName: "Đặng Hữu Phước",
    email: "huuphuoc.dang@gmail.com",
    nationality: "Vietnam",
    nationalID: "068094009123",
    countryFlag: "https://flagcdn.com/vn.svg",
  },
  {
    fullName: "Huỳnh Gia Hân",
    email: "giahan.huynh@hotmail.com",
    nationality: "Vietnam",
    nationalID: "092302004819",
    countryFlag: "https://flagcdn.com/vn.svg",
  },
  {
    fullName: "Bùi Đức Thịnh",
    email: "ducthinh.bui@gmail.com",
    nationality: "Vietnam",
    nationalID: "031091011245",
    countryFlag: "https://flagcdn.com/vn.svg",
  },
  {
    fullName: "Đỗ Khánh Linh",
    email: "khanhlinh.do@gmail.com",
    nationality: "Vietnam",
    nationalID: "001301028734",
    countryFlag: "https://flagcdn.com/vn.svg",
  },
  {
    fullName: "Ngô Tấn Phát",
    email: "tanphat.ngo@gmail.com",
    nationality: "Vietnam",
    nationalID: "079096034120",
    countryFlag: "https://flagcdn.com/vn.svg",
  },
  {
    fullName: "Phan Thanh Trúc",
    email: "thanhtruc.phan@gmail.com",
    nationality: "Vietnam",
    nationalID: "077199006543",
    countryFlag: "https://flagcdn.com/vn.svg",
  },
  {
    fullName: "Lý Nhật Minh",
    email: "nhatminh.ly@gmail.com",
    nationality: "Vietnam",
    nationalID: "079093019876",
    countryFlag: "https://flagcdn.com/vn.svg",
  },
  {
    fullName: "Dương Bảo Ngọc",
    email: "baongoc.duong@gmail.com",
    nationality: "Vietnam",
    nationalID: "048303005412",
    countryFlag: "https://flagcdn.com/vn.svg",
  },
  {
    fullName: "Hoàng Tuấn Kiệt",
    email: "tuankiet.hoang@gmail.com",
    nationality: "Vietnam",
    nationalID: "074097008321",
    countryFlag: "https://flagcdn.com/vn.svg",
  },
  {
    fullName: "Mai Phương Thảo",
    email: "phuongthao.mai@gmail.com",
    nationality: "Vietnam",
    nationalID: "001197014567",
    countryFlag: "https://flagcdn.com/vn.svg",
  },
  {
    fullName: "Trịnh Quang Huy",
    email: "quanghuy.trinh@gmail.com",
    nationality: "Vietnam",
    nationalID: "038095022341",
    countryFlag: "https://flagcdn.com/vn.svg",
  },
  {
    fullName: "Vũ Hà My",
    email: "hamy.vu@gmail.com",
    nationality: "Vietnam",
    nationalID: "022300017890",
    countryFlag: "https://flagcdn.com/vn.svg",
  },
  {
    fullName: "Tô Hải Đăng",
    email: "haidang.to@gmail.com",
    nationality: "Vietnam",
    nationalID: "079098041235",
    countryFlag: "https://flagcdn.com/vn.svg",
  },
  {
    fullName: "Cao Lan Anh",
    email: "lananh.cao@gmail.com",
    nationality: "Vietnam",
    nationalID: "056196003219",
    countryFlag: "https://flagcdn.com/vn.svg",
  },
  {
    fullName: "Đoàn Gia Bảo",
    email: "giabao.doan@gmail.com",
    nationality: "Vietnam",
    nationalID: "079099052147",
    countryFlag: "https://flagcdn.com/vn.svg",
  },

  // Khách nước ngoài du lịch tại Việt Nam
  {
    fullName: "Kim Min-jun",
    email: "minjun.kim@naver.com",
    nationality: "South Korea",
    nationalID: "M84920145",
    countryFlag: "https://flagcdn.com/kr.svg",
  },
  {
    fullName: "Park Ji-yeon",
    email: "jiyeon.park@gmail.com",
    nationality: "South Korea",
    nationalID: "M73019284",
    countryFlag: "https://flagcdn.com/kr.svg",
  },
  {
    fullName: "Haruto Takahashi",
    email: "haruto.takahashi@gmail.com",
    nationality: "Japan",
    nationalID: "TK90128475",
    countryFlag: "https://flagcdn.com/jp.svg",
  },
  {
    fullName: "Emily Watson",
    email: "emily.watson@gmail.com",
    nationality: "United Kingdom",
    nationalID: "532910482",
    countryFlag: "https://flagcdn.com/gb.svg",
  },
  {
    fullName: "Lucas Moreau",
    email: "lucas.moreau@orange.fr",
    nationality: "France",
    nationalID: "22FR901842",
    countryFlag: "https://flagcdn.com/fr.svg",
  },
  {
    fullName: "Daniel Carter",
    email: "daniel.carter@gmail.com",
    nationality: "United States",
    nationalID: "648291034",
    countryFlag: "https://flagcdn.com/us.svg",
  },
  {
    fullName: "Liam O'Connor",
    email: "liam.oconnor@gmail.com",
    nationality: "Australia",
    nationalID: "PA8392014",
    countryFlag: "https://flagcdn.com/au.svg",
  },
  {
    fullName: "Wei Ming Tan",
    email: "weiming.tan@gmail.com",
    nationality: "Singapore",
    nationalID: "S9284710E",
    countryFlag: "https://flagcdn.com/sg.svg",
  },
  {
    fullName: "Nattapong Chaiyaporn",
    email: "nattapong.c@gmail.com",
    nationality: "Thailand",
    nationalID: "AC9182736",
    countryFlag: "https://flagcdn.com/th.svg",
  },
  {
    fullName: "Hannah Weber",
    email: "hannah.weber@web.de",
    nationality: "Germany",
    nationalID: "C01X98234",
    countryFlag: "https://flagcdn.com/de.svg",
  },
];

function getSeedBookingsRaw() {
  return [
    { createdOffset: -20, startOffset: 0, endOffset: 3, cabinIdx: 0, guestIdx: 1, hasBreakFast: true, observations: "Khách ăn chay trường, nhờ chuẩn bị bữa sáng không hành tỏi.", isPaid: false, numGuests: 2 },
    { createdOffset: -33, startOffset: -23, endOffset: -19, cabinIdx: 0, guestIdx: 2, hasBreakFast: true, observations: "", isPaid: true, numGuests: 2 },
    { createdOffset: -27, startOffset: 8, endOffset: 11, cabinIdx: 0, guestIdx: 20, hasBreakFast: false, observations: "Need airport shuttle info from Lien Khuong Airport.", isPaid: false, numGuests: 2 },
    { createdOffset: -45, startOffset: -40, endOffset: -36, cabinIdx: 1, guestIdx: 4, hasBreakFast: false, observations: "", isPaid: true, numGuests: 2 },
    { createdOffset: -2, startOffset: 10, endOffset: 13, cabinIdx: 1, guestIdx: 5, hasBreakFast: true, observations: "Kỷ niệm 2 năm ngày cưới, nhờ trang trí hoa tươi giúp.", isPaid: true, numGuests: 2 },
    { createdOffset: -5, startOffset: 20, endOffset: 24, cabinIdx: 1, guestIdx: 22, hasBreakFast: true, observations: "", isPaid: false, numGuests: 2 },
    { createdOffset: -65, startOffset: -25, endOffset: -21, cabinIdx: 2, guestIdx: 7, hasBreakFast: true, observations: "", isPaid: true, numGuests: 4 },
    { createdOffset: -2, startOffset: -2, endOffset: 0, cabinIdx: 2, guestIdx: 8, hasBreakFast: false, observations: "Gia đình có mang theo 1 bé cún nhỏ.", isPaid: true, numGuests: 3 },
    { createdOffset: -14, startOffset: -14, endOffset: -11, cabinIdx: 2, guestIdx: 23, hasBreakFast: true, observations: "", isPaid: true, numGuests: 4 },
    { createdOffset: -30, startOffset: -3, endOffset: 4, cabinIdx: 3, guestIdx: 10, hasBreakFast: true, observations: "", isPaid: true, numGuests: 4 },
    { createdOffset: -1, startOffset: 12, endOffset: 15, cabinIdx: 3, guestIdx: 11, hasBreakFast: true, observations: "Nhờ chuẩn bị thêm 1 nôi em bé trong phòng.", isPaid: false, numGuests: 4 },
    { createdOffset: -3, startOffset: 16, endOffset: 19, cabinIdx: 3, guestIdx: 24, hasBreakFast: false, observations: "", isPaid: true, numGuests: 2 },
    { createdOffset: 0, startOffset: 14, endOffset: 18, cabinIdx: 4, guestIdx: 13, hasBreakFast: true, observations: "", isPaid: false, numGuests: 5 },
    { createdOffset: -6, startOffset: -6, endOffset: -4, cabinIdx: 4, guestIdx: 14, hasBreakFast: true, observations: "", isPaid: true, numGuests: 4 },
    { createdOffset: -4, startOffset: -4, endOffset: -1, cabinIdx: 4, guestIdx: 25, hasBreakFast: false, observations: "", isPaid: true, numGuests: 6 },
    { createdOffset: -3, startOffset: 0, endOffset: 4, cabinIdx: 5, guestIdx: 16, hasBreakFast: false, observations: "Đoàn bay chuyến tối, dự kiến check-in muộn lúc 22h30.", isPaid: true, numGuests: 6 },
    { createdOffset: -16, startOffset: -16, endOffset: -12, cabinIdx: 5, guestIdx: 26, hasBreakFast: true, observations: "Would like an extra blanket and early morning coffee.", isPaid: true, numGuests: 4 },
    { createdOffset: -18, startOffset: -5, endOffset: -1, cabinIdx: 5, guestIdx: 18, hasBreakFast: true, observations: "", isPaid: true, numGuests: 6 },
    { createdOffset: -2, startOffset: 17, endOffset: 21, cabinIdx: 6, guestIdx: 19, hasBreakFast: false, observations: "Đoàn đặt thêm tiệc BBQ sân vườn tối thứ 7.", isPaid: false, numGuests: 8 },
    { createdOffset: -7, startOffset: 25, endOffset: 29, cabinIdx: 6, guestIdx: 27, hasBreakFast: true, observations: "", isPaid: true, numGuests: 7 },
    { createdOffset: -55, startOffset: 30, endOffset: 34, cabinIdx: 6, guestIdx: 21, hasBreakFast: true, observations: "", isPaid: true, numGuests: 6 },
    { createdOffset: -8, startOffset: -4, endOffset: 0, cabinIdx: 7, guestIdx: 0, hasBreakFast: true, observations: "Đoàn có người lớn tuổi, nhờ sắp xếp phòng tầng trệt tiện di chuyển.", isPaid: true, numGuests: 9 },
    { createdOffset: 0, startOffset: 0, endOffset: 3, cabinIdx: 7, guestIdx: 28, hasBreakFast: true, observations: "Celebrating family reunion — please prepare welcome fruit platter.", isPaid: true, numGuests: 10 },
    { createdOffset: -10, startOffset: 9, endOffset: 12, cabinIdx: 7, guestIdx: 29, hasBreakFast: false, observations: "", isPaid: true, numGuests: 7 },
  ];
}

export async function resetAndSeedBookings(prisma) {
  const [cabins, guests, setting] = await Promise.all([
    prisma.cabin.findMany({ orderBy: { id: "asc" } }),
    prisma.guest.findMany({ orderBy: { id: "asc" } }),
    prisma.setting.findFirst({ orderBy: { id: "asc" } }),
  ]);

  if (cabins.length === 0 || guests.length === 0) {
    throw new Error("Cabins and Guests must exist before seeding bookings");
  }

  const breakfastPrice = setting?.breakfastPrice ?? DEFAULT_BREAKFAST_PRICE;
  const depositRate = Number(setting?.depositRate ?? 30);
  await prisma.booking.deleteMany();

  const rows = getSeedBookingsRaw().map((raw, idx) => {
    const cabin = cabins[raw.cabinIdx % cabins.length];
    const guest = guests[raw.guestIdx % guests.length];
    const created_at = addDays(raw.createdOffset, true);
    const startDate = addDays(raw.startOffset, false);
    const endDate = addDays(raw.endOffset, false);
    const numNights = diffUtcDays(endDate, startDate);
    const cabinPrice = numNights * (cabin.regularPrice - cabin.discount);
    const extrasPrice = raw.hasBreakFast
      ? numNights * breakfastPrice * raw.numGuests
      : 0;
    const totalPrice = cabinPrice + extrasPrice;
    const depositAmount = Math.round(totalPrice * (depositRate / 100));

    return {
      bookingCode: `TWO-SEED-${String(idx + 1).padStart(3, "0")}`,
      created_at,
      startDate,
      endDate,
      numNights,
      numGuests: raw.numGuests,
      cabinPrice,
      extrasPrice,
      totalPrice,
      depositAmount,
      paidAmount: raw.isPaid ? totalPrice : 0,
      paidAt: raw.isPaid ? created_at : null,
      status: resolveBookingStatus(startDate, endDate),
      hasBreakFast: raw.hasBreakFast,
      isPaid: raw.isPaid,
      observations: raw.observations,
      cabinID: cabin.id,
      guestID: guest.id,
    };
  });

  await prisma.booking.createMany({ data: rows });
  return rows.length;
}

export async function resetAndSeedAll(prisma, { includeUserAndSettings = true } = {}) {
  await prisma.booking.deleteMany();
  await prisma.guest.deleteMany();
  await prisma.cabin.deleteMany();

  const baseTime = Date.now();
  await prisma.guest.createMany({
    data: seedGuests.map((guest, idx) => ({
      ...guest,
      created_at: new Date(baseTime - (seedGuests.length - idx) * 86400000),
    })),
  });

  await prisma.cabin.createMany({
    data: seedCabins.map((cabin, idx) => ({
      ...cabin,
      created_at: new Date(baseTime - (seedCabins.length - idx) * 86400000),
    })),
  });

  if (includeUserAndSettings) {
    const defaultSettingsData = {
      minBookingLength: 1,
      maxBookingLeng: 30,
      maxGuestPerBooking: 10,
      breakfastPrice: DEFAULT_BREAKFAST_PRICE,
      checkInTime: "14:00",
      checkOutTime: "11:00",
      taxRate: 8,
      depositRate: 30,
      resortName: "The Wild Oasis Đà Lạt",
      contactEmail: "concierge@thewildoasis.vn",
      contactPhone: "+84 263 388 9999",
      resortAddress: "Hồ Tuyền Lâm, Phường 4, TP. Đà Lạt, Lâm Đồng",
    };
    const existingSetting = await prisma.setting.findFirst({ orderBy: { id: "asc" } });
    if (existingSetting) {
      await prisma.setting.update({
        where: { id: existingSetting.id },
        data: defaultSettingsData,
      });
    } else {
      await prisma.setting.create({ data: defaultSettingsData });
    }

    const demoEmail = "thanhtraxva@gmail.com";
    const seedStaff = [
      {
        email: demoEmail,
        password: "281204",
        fullName: "Thanh Trà",
        role: "ADMIN",
        jobTitle: "System Administrator & GM",
        department: "Management",
        isActive: true,
      },
      {
        email: "hoangphuc.tran@thewildoasis.vn",
        password: "staff1234",
        fullName: "Trần Hoàng Phúc",
        role: "MANAGER",
        jobTitle: "Operations Manager",
        department: "Management",
        isActive: true,
      },
      {
        email: "minhthu.le@thewildoasis.vn",
        password: "staff1234",
        fullName: "Lê Minh Thư",
        role: "RECEPTIONIST",
        jobTitle: "Front Desk Lead",
        department: "Reception",
        isActive: true,
      },
      {
        email: "quocdat.nguyen@thewildoasis.vn",
        password: "staff1234",
        fullName: "Nguyễn Quốc Đạt",
        role: "HOUSEKEEPING",
        jobTitle: "Housekeeping Supervisor",
        department: "Housekeeping",
        isActive: true,
      },
    ];

    for (const member of seedStaff) {
      const existingUser = await prisma.user.findUnique({ where: { email: member.email } });
      if (!existingUser) {
        const passwordHash = await bcrypt.hash(member.password, 10);
        await prisma.user.create({
          data: {
            email: member.email,
            passwordHash,
            fullName: member.fullName,
            avatar: "",
            role: member.role,
            jobTitle: member.jobTitle,
            department: member.department,
            isActive: member.isActive,
          },
        });
      } else if (existingUser.role === "authenticated") {
        await prisma.user.update({
          where: { id: existingUser.id },
          data: { role: member.role },
        });
      }
    }
  }

  const bookingCount = await resetAndSeedBookings(prisma);

  return {
    cabins: seedCabins.length,
    guests: seedGuests.length,
    bookings: bookingCount,
  };
}
