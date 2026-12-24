import { emitMonthSql } from '../lib/month_builder.mjs';

emitMonthSql({
  year: 2026,
  month: 8,
  startDay: 1,
  endDay: 31,
  seed: 20260808,
  closeB2BStatements: true,

  // Tháng 08/2026 TP. Huế: cuối hè, mưa dông chuyển mùa (chuyển từ nắng nóng sang mưa rào
  // chiều tối) và chuẩn bị năm học mới. Từ 22–31 sinh viên bắt đầu trở lại phòng trọ & KTX
  // dọn phòng giặt chăn ga, mền, gối nên đơn tăng rõ rệt; xen 2 đợt mưa dông cuối hè.
  theme: 'TP. Huế cuối hè chuyển mùa mưa dông, sinh viên trở lại phòng trọ & KTX từ 22–31 dọn phòng giặt chăn ga chuẩn bị năm học mới, có 2 đợt mưa dông cuối hè ngày 9–11 và 25–27',
  rainyDays: [9, 10, 11, 25, 26, 27],
  peakDays: [24, 25, 26, 27, 28, 29, 30],

  // Lượng đơn tháng 08: ngày thường 10–16 đơn, cuối tuần 16–21 đơn; ngày mưa dông và
  // cao điểm sinh viên dọn phòng tăng thêm ~20–40%, chạm ngưỡng 20–24 đơn/ngày.
  volume: {
    tueWed: [12, 16],
    midWeek: [15, 20],
    weekend: [20, 26],
  },

  // Cuối hè mưa dông + chuẩn bị năm học mới: sấy áo quần và chăn ga tăng mạnh, chăn ga
  // dày/mỏng của sinh viên quay lại KTX được giặt sấy gói nhiều; là hơi đồng phục/áo sơ mi
  // chuẩn bị khai giảng cũng nhích lên.
  serviceBias: {
    DV_AQ_GIAT: 1.15,
    DV_AQ_SAY: 1.75,
    DV_AQ_GS: 1.25,
    DV_AQ_NHANH: 1.1,
    DV_CG_GIAT: 1.2,
    DV_CG_SAY: 1.45,
    DV_CG_GS_MONG: 1.65,
    DV_CG_GS_DAY: 1.45,
    DV_CG_NHANH: 1.15,
    DV_LH_SOMI: 1.3,
    DV_LH_QUAN: 1.2,
    DV_LH_VEST: 1.05,
    DV_LH_PHONG: 1.15,
    DV_LH_SHORT: 1.2,
  },

  // Cuối hè: khách sạn/spa ở Huế vẫn đều đơn lô nhưng giảm nhẹ so với đỉnh du lịch tháng 7.
  b2bMultiplier: 1.1,

  // 10 nhận xét tiếng Việt tự nhiên của khách Huế đúng bối cảnh cuối hè/mưa dông/năm học mới tháng 08/2026.
  reviewTemplates: [
    'Mấy bữa mưa dông cuối hè ở đường Nguyễn Huệ, áo quần phơi không khô nổi, gửi tiệm giặt sấy chiều nay nhận lại thơm ráo trong buổi.',
    'Sinh viên trọ khu KTX Trường Bia mới lên sớm ngày 23/8, mang cả mền cũ và ga giường ra giặt, sạch hẳn vết ố mùa mưa rất hài lòng.',
    'Con gái vào lớp 10 ở đường Đống Đa cần là hơi bộ áo dài trắng khai giảng, tiệm ủi phẳng đẹp, mũi chỉ thẳng tắp.',
    'Chăn ga dày phòng trọ An Cựu City gửi giặt sấy gói, mùi nắng thơm dịu chứ không bị hôi ẩm như phơi trong nhà mấy ngày mưa.',
    'Đợt mưa dông 25–27/8 dồn đơn đông nhưng shipper vẫn gọi trước và giao chăn mền đúng hẹn chiều, nhân viên còn nhắc kiểm tra túi.',
    'Hai vợ chồng mới dọn về phòng trọ đường Bà Triệu gửi 4kg rèm cửa và chăn mỏng, giặt xong trắng sáng hẳn, giá lại dễ chịu.',
    'Áo sơ mi đi phỏng vấn xin việc dạy học ở trung tâm thành phố gửi là hơi sáng gửi trưa lấy, cổ áo phẳng, thơm mùi nước xả nhẹ.',
    'Chăn bông sinh viên nhét trong túi buộc kín đầy bụi mùa hè được giặt kỹ, phơi sấy khô tơi, đắp vào êm ái không ngứa da.',
    'Khách ghé quầy lúc chiều mưa to không kịp ghi đủ thông tin, nhân viên cấp mã tra cứu in phiếu K80 nhỏ gọn, tối ghé lấy đồ dễ dàng.',
    'Đặt lịch lấy đồ tận nơi cho cả nhà ở đường Hùng Vương sáng 29/8, shipper tới sớm 5 phút, thu gọn từng túi và ghi rõ đồ trẻ em riêng.',
  ],

  // 3 góp ý 3 sao thực tế trong tháng 08/2026.
  threeStarComments: [
    'Đồ giặt sạch thơm nhưng sáng 26/8 sinh viên gửi chăn ga dọn phòng đông nên chờ lấy phiếu hơi lâu, mong quầy mở thêm lượt tiếp nhận.',
    'Chất lượng ổn, chỉ tiếc chiều mưa dông 10/8 shipper giao trễ hẹn 20 phút vì kẹt đoạn đường Lê Lợi ngập nước mưa rào.',
    'Chăn sấy khô ráo thơm tho nhưng mong tiệm báo thời gian xong sớm hơn để kịp sắp lại phòng trọ trước ngày nhập học.',
  ],

  reviewTags: [
    'Mưa dông cuối hè khô ráo',
    'Sinh viên dọn phòng sạch thơm',
    'Chăn ga KTX khô tơi',
    'Là hơi khai giảng phẳng đẹp',
    'Shipper mưa đúng hẹn',
    'Đặt lịch Portal cuối hè',
  ],

  // 10 ghi chú đơn hàng B2C tháng 08: mưa dông cuối hè, sinh viên trở lại trọ/KTX, chuẩn bị năm học mới.
  orderNotes: [
    'Chăn bông và ga giường sinh viên KTX Trường Bia mới mang lên phòng, có vết ố mốc nhẹ cần giặt kỹ và sấy khô tơi',
    'Mền lông cừu phòng trọ An Cựu City để cả mùa hè trong túi, có mùi ẩm cần giặt sấy thơm dịu và khử bụi mịn',
    'Bộ áo dài trắng khai giảng lớp 10 của con gái đường Đống Đa, nhờ là hơi nhiệt vừa để giữ nếp ly tinh tế',
    'Rèm cửa phòng trọ đường Bà Triệu dính bụi và nấm mốc nhẹ mùa mưa, nhờ giặt sấy kỹ trước khi treo lại',
    'Đồng phục thể dục và sơ mi trắng chuẩn bị năm học mới cho hai anh em, nhờ tách túi riêng và ghi tên từng bộ',
    'Áo khoác gió đi học dính bùn đỏ sau trận mưa dông 10/8 đoạn đường Phan Chu Trinh, nhờ chà vết bùn trước khi giặt',
    'Chăn mỏng và gối ôm homestay phố Tây cần trả gấp trước 16 giờ đón đoàn khách cuối hè từ Hà Nội vào Huế',
    'Khách vãng lai ghé trú mưa ở quán cà phê đường Hùng Vương để lại túi áo mưa ướt và áo phông, nhờ giặt sấy nhanh buổi chiều',
    'Túi ngủ và đệm lưng học sinh ở KTX chuẩn bị lên trường, dặn dùng nước xả dịu nhẹ để không gây ngứa cho da nhạy cảm',
    'Complet vest nâu đi làm ngày khai giảng ngành giáo dục ở đường Lê Lợi, nhờ giặt khô và là hơi tỉ mỉ ve áo',
  ],

  // 6 ghi chú đặt lịch online qua Cổng Khách hàng /portal tháng 08.
  bookingNotes: [
    'Đặt lấy chăn ga sinh viên mới lên KTX Trường Bia chiều 24/8, nhờ gọi trước 15 phút vì khu nhà có cổng khóa ngoài giờ',
    'Hẹn lấy mền cũ phòng trọ khu An Cựu City lúc 9 giờ sáng 26/8, nhờ mang túi kéo quá khổ vì chăn bông dày',
    'Đặt giao trả đồ sạch cho gia đình đường Nguyễn Huệ trước 11 giờ ngày 23/8 để kịp dọn nhà đưa con đi nhập học',
    'Khách hẹn lấy rèm cửa và ga giường phòng trọ đường Phan Chu Trinh tối 27/8, nhờ shipper mang túi buộc kín vì dự báo mưa dông',
    'Đặt lấy bộ áo dài khai giảng và đồng phục trẻ em ở đường Đống Đa sáng 30/8, nhờ shipper liên hệ trước khi vào hẻm nhỏ',
    'Khách ở đường Bà Triệu đặt lịch lấy mẻ chăn mỏng cuối hè chiều 31/8, ghi chú cổng nhà có hai chó nhỏ nên gọi điện trước',
  ],

  // 5 lý do giao thất bại thực tế ở Huế tháng 08 (mưa dông chiều tối, đường ngập cục bộ, sinh viên về quê chơi).
  failReasons: [
    'Mưa dông cuối hè đổ ào chiều tối, đường Lê Lợi ngập nước cục bộ nên shipper dừng chờ tạnh, hẹn giao lại sau 30 phút',
    'Sinh viên ở KTX Trường Bia đi chơi với bạn chưa về phòng, nhờ bạn cùng phòng nhận thay nhưng gọi không bắt máy',
    'Cổng nhà trọ đường Bà Triệu khóa ngoài giờ học thêm, chủ nhà hẹn giao lại sau 18 giờ 30',
    'Khách đưa con đi mua sắm sách vở chuẩn bị năm học mới ở khu chợ Đông Ba chưa về, hẹn giao lại ca tối',
    'Cổng homestay phố Tây khóa ngoài giờ dọn phòng, lễ tân nhắn tin hẹn giao lại đầu giờ chiều sau khi có khách nhận phòng',
  ],

  // Vật tư tiêu hao tháng 08: mưa dông cuối hè + sinh viên trở lại trọ/KTX giặt chăn ga dọn phòng
  // chuẩn bị năm học mới nên lượng bột giặt, nước xả và túi lớn tăng nhẹ so với tháng 7.
  inventoryImports: {
    VT001: 38,
    VT002: 30,
    VT003: 9,
    VT004: 34,
    VT005: 9,
    VT006: 18,
    VT007: 27,
  },

  // 1 sự cố nhỏ đã bồi thường trong tháng 08: chăn ga sinh viên bị lem màu đỏ nhạt do lẫn áo màu
  // trong mẻ giặt chung ca chiều ngày 26/8 (cao điểm dọn phòng trọ).
  incidents: [
    {
      hangMuc: 'Mềm ga giường màu kem của sinh viên bị lem vệt hồng nhạt do lẫn áo đỏ trong mẻ giặt chung',
      nguyenNhan: 'Ca chiều 26/8 quá tải đơn dọn phòng KTX, trợ lý quầy gom nhầm một áo màu đỏ đậm vào lô chăn ga sáng màu',
      soTien: 90000,
      trangThai: 'Đã bồi thường',
    },
  ],

  // Chi phí vận hành tháng 08/2026: mặt bằng 8.5tr, điện ~4.2tr (máy sấy chạy nhiều ngày mưa dông
  // 9–11 và 25–27/8 cộng đợt giặt chăn ga sinh viên cuối tháng), nước ~1.5tr, bảo trì máy 950k,
  // marketing chuẩn bị năm học mới 700k, internet/phần mềm 600k.
  expenses: [
    {
      ngay: 5,
      nhom: 'Mặt bằng',
      ten: 'Thuê mặt bằng cửa hàng số 28 Lê Lợi, TP. Huế tháng 08/2026',
      soTien: 8500000,
      pttt: 'Chuyển khoản',
      chungTu: 'MB-202608',
      ghiChu: 'Thanh toán đầu tháng theo hợp đồng thuê mặt bằng kỳ 08/2026',
    },
    {
      ngay: 20,
      nhom: 'Điện',
      ten: 'Tiền điện 3 pha tháng 08/2026 — máy sấy chạy cao điểm 2 đợt mưa dông và đợt giặt chăn ga sinh viên cuối tháng',
      soTien: 4200000,
      pttt: 'Chuyển khoản',
      chungTu: 'EVN-202608',
      ghiChu: 'Tăng so với tháng 7 do các ngày mưa dông 9–11, 25–27/8 và sinh viên dọn phòng trọ giặt chăn ga từ 22–31/8',
    },
    {
      ngay: 20,
      nhom: 'Nước',
      ten: 'Tiền nước tháng 08/2026',
      soTien: 1500000,
      pttt: 'Chuyển khoản',
      chungTu: 'NCT-202608',
      ghiChu: 'Sản lượng giặt chăn ga, mền bông sinh viên trở lại trọ/KTX tăng nhẹ so với tháng 7',
    },
    {
      ngay: 12,
      nhom: 'Bảo trì máy',
      ten: 'Bảo trì định kỳ máy giặt công nghiệp và máy sấy tháng 08/2026',
      soTien: 950000,
      pttt: 'Chuyển khoản',
      chungTu: 'BT-202608',
      ghiChu: 'Vệ sinh lọc xơ vải, kiểm tra cảm biến nhiệt máy sấy trước mùa mưa dông và đợt chăn ga cuối tháng',
    },
    {
      ngay: 18,
      nhom: 'Marketing',
      ten: 'Chiến dịch chào năm học mới cho sinh viên trọ và KTX tại TP. Huế',
      soTien: 700000,
      pttt: 'Chuyển khoản',
      chungTu: 'MKT-202608',
      ghiChu: 'Tờ rơi tại KTX Trường Bia, khu trọ An Cựu City và ưu đãi giặt chăn ga trên Cổng Khách hàng /portal',
    },
    {
      ngay: 22,
      nhom: 'Khác',
      ten: 'Cước Internet và phần mềm quản lý EVO Laundry tháng 08/2026',
      soTien: 600000,
      pttt: 'Chuyển khoản',
      chungTu: 'WEBPOS-202608',
      ghiChu: 'Duy trì POS quầy, Cổng Khách hàng /portal và kết nối đối soát bảng kê B2B',
    },
  ],
});
