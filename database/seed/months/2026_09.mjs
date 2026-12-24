import { emitMonthSql } from '../lib/month_builder.mjs';

emitMonthSql({
  year: 2026,
  month: 9,
  startDay: 1,
  endDay: 30,
  seed: 20260909,
  closeB2BStatements: true,

  // Tháng 09/2026 TP. Huế: mùa tựu trường Đại học Huế (ĐH Y Dược, ĐH Sư phạm, ĐH Ngoại ngữ...)
  // tập trung nhập học 2–8/9, sinh viên mới thuê trọ/KTX giặt chăn ga, đồng phục, áo dài, sơ mi.
  // Xen 2 đợt mưa đầu thu miền Trung 14–17/9 và 24–27/9 làm nhu cầu sấy khô, giặt gấp tăng mạnh;
  // đồng thời khởi động mã ưu đãi mùa mưa Huế MUAMUAHUE10 trên Cổng Khách hàng từ 01/9.
  theme: 'TP. Huế tựu trường Đại học Huế đợt 2–8/9, sinh viên Y Dược/Sư phạm/Ngoại ngữ nhập học đông giặt chăn ga và đồng phục, xen 2 đợt mưa đầu thu 14–17/9 và 24–27/9, khởi đầu mã ưu đãi MUAMUAHUE10',
  rainyDays: [14, 15, 16, 17, 24, 25, 26, 27],
  peakDays: [2, 3, 4, 5, 6, 7, 8],

  // Lượng đơn tháng 09: ngày thường 10–15 đơn, cuối tuần 15–19 đơn; các ngày tựu trường 2–8/9
  // và 2 đợt mưa đầu thu tăng ~20–40%, phổ biến 18–25 đơn/ngày.
  volume: {
    tueWed: [15, 20],
    midWeek: [19, 24],
    weekend: [25, 32],
  },

  // Tựu trường + mưa đầu thu: sấy áo quần/chăn ga tăng rõ, là hơi sơ mi đi học và áo dài dự lễ
  // khai giảng tăng, gói giặt sấy chăn ga dày/mỏng cho tân sinh viên ở KTX và nhà trọ tăng mạnh.
  serviceBias: {
    DV_AQ_GIAT: 1.2,
    DV_AQ_SAY: 1.7,
    DV_AQ_GS: 1.3,
    DV_AQ_NHANH: 1.15,
    DV_CG_GIAT: 1.25,
    DV_CG_SAY: 1.5,
    DV_CG_GS_MONG: 1.75,
    DV_CG_GS_DAY: 1.55,
    DV_CG_NHANH: 1.2,
    DV_LH_SOMI: 1.55,
    DV_LH_QUAN: 1.3,
    DV_LH_VEST: 1.1,
    DV_LH_PHONG: 1.15,
    DV_LH_SHORT: 1.25,
  },

  // Đầu năm học: khối khách sạn/spa và nhà hàng ở Huế vẫn duy trì hợp đồng đều đặn,
  // nhỉnh nhẹ do lượng khách du lịch mùa thu và đối tác đặt lại lịch sau cao điểm hè.
  b2bMultiplier: 1.15,

  // 10 nhận xét tiếng Việt tự nhiên của khách Huế đúng bối cảnh tựu trường & mưa đầu thu tháng 09/2026.
  reviewTemplates: [
    'Ngày 3/9 đưa em gái vào KTX ĐH Sư phạm nhập học, ghé gửi luôn chăn ga mới mua ở chợ An Cựu, giặt sấy gói xong thơm phức, tối lấy về trải phòng ngay.',
    'Mưa đầu thu 15/9 đổ cả buổi chiều ở đường Hùng Vương, áo khoác và quần jeans ướt sũng gửi sấy gấp, hơn hai tiếng đã ráo và thơm dịu.',
    'Tân sinh viên ĐH Ngoại ngữ ở trọ đường Phan Chu Trinh, mang mền cũ trong vali ra giặt sấy, hết hẳn mùi ẩm tủ, đắp êm hơn hẳn.',
    'Dùng mã MUAMUAHUE10 trên Cổng Khách hàng giảm được 10% đơn chăn ga mùa mưa, thanh toán chuyển khoản tiện mà giá còn dễ chịu.',
    'Bộ áo dài trắng ngày khai giảng của con ở trường THPT chuyên, tiệm là hơi giữ nếp rất đẹp, cổ và tay áo phẳng lì không hằn vết.',
    'Đợt mưa 25–26/9 dồn đơn sấy khá đông nhưng quầy ghi hẹn rõ ràng, trả đúng chiều hôm sau, không phải chờ lâu như lo.',
    'Phòng trọ nhóm sinh viên Y Dược trên đường Bà Triệu gửi chung 6kg chăn mỏng và ga giường, chia túi ghi tên từng bạn rất chu đáo.',
    'Sơ mi trắng đi học tuần đầu của con trai mặc bị dính mực bút xanh, tiệm xử lý sạch hẳn, còn xếp gọn từng chiếc trong túi thơm.',
    'Đặt lịch qua /portal lấy đồ tận nơi sáng 8/9 lúc cả nhà đưa con lên KTX, shipper tới sớm đúng hẹn còn phụ mang túi chăn nặng ra xe.',
    'Khách ghé quầy đường Lê Lợi chiều mưa 16/9 quên mang phiếu giấy, nhân viên tra cứu bằng số điện thoại nhanh, in lại mã QR K80 rõ ràng.',
  ],

  // 3 góp ý 3 sao thực tế trong tháng 09/2026.
  threeStarComments: [
    'Chăn ga giặt sấy sạch thơm nhưng ngày 4/9 tân sinh viên nhập học đông nên chờ ghi phiếu hơn 15 phút, mong quầy mở thêm quầy tiếp nhận.',
    'Chất lượng ổn, chỉ hơi tiếc chiều mưa 17/9 shipper giao trả trễ hẹn khoảng 20 phút vì tắc đoạn đường Đống Đa ngập cục bộ.',
    'Đồ sấy khô ráo tốt nhưng mong tiệm nhắn tin báo giờ xong sớm hơn để kịp lấy trước giờ vào lớp buổi tối ở trường.',
  ],

  reviewTags: [
    'Tựu trường ĐH Huế sạch thơm',
    'Mưa đầu thu khô ráo',
    'Chăn ga KTX tân sinh viên',
    'Áo dài khai giảng phẳng đẹp',
    'MUAMUAHUE10 tiết kiệm',
    'Shipper mưa đúng hẹn',
  ],

  // 10 ghi chú đơn hàng B2C tháng 09: tựu trường ĐH Huế, tân sinh viên KTX/nhà trọ, mưa đầu thu.
  orderNotes: [
    'Chăn ga mới mua tại chợ An Cựu cho em gái nhập học KTX ĐH Sư phạm, nhờ giặt sấy gói trước khi trải giường',
    'Mền cũ mang từ quê vào Huế của tân sinh viên ĐH Ngoại ngữ, có mùi ẩm tủ lâu ngày, nhờ giặt sấy kỹ và thơm dịu',
    '2 bộ sơ mi trắng và quần tây ngày khai giảng của sinh viên ĐH Y Dược, nhờ là hơi phẳng và xếp túi riêng từng bộ',
    'Áo dài trắng dự lễ khai giảng bị hằn nếp gấp trong vali, nhờ là hơi hơi nước nhẹ để không cháy vải lụa',
    'Áo khoác gió và quần jeans dính bùn đỏ sau trận mưa đầu thu 15/9 đoạn đường Hùng Vương, nhờ chà vết bùn trước khi giặt sấy',
    'Áo sơ mi trắng của con bị dính mực bút xanh ở tay áo, nhờ xử lý riêng vết mực rồi giặt sấy thơm',
    'Ga giường và gối nằm phòng trọ nhóm sinh viên Y Dược đường Bà Triệu, nhờ chia túi ghi tên từng bạn khi trả',
    'Chăn lông cừu mỏng phòng trọ An Cựu City vẫn còn mùi ẩm mùa mưa năm trước, nhờ giặt sấy nhiệt vừa và khử bụi mịn',
    'Rèm vải phòng trọ đường Phan Chu Trinh bám bụi phấn sau mùa sửa phòng, nhờ giặt sấy khô rồi gấp gọn',
    'Complet vest mỏng đi dự lễ khai giảng ngành Sư phạm, nhờ giặt khô và là hơi tỉ mỉ phần ve áo và túi ngực',
  ],

  // 6 ghi chú đặt lịch online qua Cổng Khách hàng /portal tháng 09.
  bookingNotes: [
    'Đặt lấy chăn ga tân sinh viên tại KTX Trường Bia sáng 2/9, nhờ gọi trước 15 phút vì cổng KTX khóa ngoài giờ nhập học',
    'Hẹn lấy mền cũ và gối phòng trọ đường Phan Chu Trinh chiều 4/9, nhờ mang túi kéo lớn vì chăn bông khá cồng kềnh',
    'Đặt giao trả áo dài khai giảng trước 7 giờ sáng 5/9 cho nhà ở đường Đống Đa để kịp buổi lễ tại trường',
    'Khách hẹn lấy áo khoác ướt mưa và quần jeans tối 15/9 ở đường Hùng Vương, nhờ shipper mang túi buộc kín vì mưa lớn',
    'Đặt lịch lấy rèm cửa phòng trọ khu An Cựu City sáng 24/9 trước khi mưa đầu thu đợt hai về, ghi chú gọi chuông cổng số 3',
    'Hẹn lấy đồng phục và sơ mi đi học của hai anh em ở đường Nguyễn Huệ chiều 27/9, nhờ thu gọn từng túi và ghi rõ tên',
  ],

  // 5 lý do giao thất bại thực tế ở Huế tháng 09 (mưa đầu thu, tân sinh viên nhập học, nhà trọ khóa cổng).
  failReasons: [
    'Mưa đầu thu đổ to chiều 15/9, đường Nguyễn Huệ và Lê Lợi ngập cục bộ nên shipper dừng trú mưa, hẹn giao lại sau 30 phút',
    'Tân sinh viên KTX Trường Bia đang làm thủ tục nhập học, điện thoại để chế độ im lặng, bạn cùng phòng chưa có mặt để nhận thay',
    'Cổng nhà trọ đường Bà Triệu khóa ngoài giờ sinh viên đi học, chủ nhà hẹn giao lại sau 17 giờ 30',
    'Khách đưa con đi mua sách vở và đồ dùng học tập ở khu đường Đống Đa chưa về, hẹn giao lại ca tối',
    'Cổng khu trọ An Cựu City đông xe phụ huynh đưa con nhập học, shipper không vào được, liên hệ khách hẹn giao lại đầu giờ chiều',
  ],

  // Vật tư tiêu hao tháng 09: tựu trường ĐH Huế 2–8/9 và 2 đợt mưa đầu thu sấy nhiều nên bột giặt,
  // nước xả, túi vải lớn và móc treo tăng đều; túi nilon buộc kín cũng tăng do giao nhận ngày mưa.
  inventoryImports: {
    VT001: 36,
    VT002: 29,
    VT003: 9,
    VT004: 33,
    VT005: 9,
    VT006: 17,
    VT007: 26,
  },

  // 1 sự cố nhỏ đã bồi thường trong tháng 09: áo sơ mi trắng khai giảng của tân sinh viên bị lem màu xanh nhạt
  // do chung mẻ với quần áo màu trong ca chiều ngày 4/9 (cao điểm tiếp nhận tựu trường).
  incidents: [
    {
      hangMuc: 'Sơ mi trắng ngày khai giảng của tân sinh viên bị lem màu xanh nhạt ở cổ tay áo',
      nguyenNhan: 'Ca chiều 4/9 quá tải đơn tựu trường, trợ lý quầy gom nhầm một áo phông xanh đậm vào mẻ đồ trắng của khách',
      soTien: 90000,
      trangThai: 'Đã bồi thường',
    },
  ],

  // Chi phí vận hành tháng 09/2026: mặt bằng 8.5tr, điện ~4.6tr (máy sấy chạy nhiều ngày
  // mưa đầu thu 14–17 và 24–27/9 cộng đợt giặt chăn ga tân sinh viên 2–8/9), nước ~1.7tr,
  // marketing tựu trường 1.2tr (bảng biểu, tờ rơi, đẩy mã MUAMUAHUE10), bảo trì máy 900k,
  // internet/phần mềm 600k.
  expenses: [
    {
      ngay: 5,
      nhom: 'Mặt bằng',
      ten: 'Thuê mặt bằng cửa hàng số 28 Lê Lợi, TP. Huế tháng 09/2026',
      soTien: 8500000,
      pttt: 'Chuyển khoản',
      chungTu: 'MB-202609',
      ghiChu: 'Thanh toán đầu tháng theo hợp đồng thuê mặt bằng kỳ 09/2026',
    },
    {
      ngay: 18,
      nhom: 'Điện',
      ten: 'Tiền điện 3 pha tháng 09/2026 — máy sấy tăng ca đợt tựu trường 2–8/9 và 2 đợt mưa đầu thu 14–17, 24–27/9',
      soTien: 4600000,
      pttt: 'Chuyển khoản',
      chungTu: 'EVN-202609',
      ghiChu: 'Cao hơn tháng 8 do máy sấy chạy liên tục ngày mưa và giặt chăn ga tân sinh viên KTX',
    },
    {
      ngay: 18,
      nhom: 'Nước',
      ten: 'Tiền nước tháng 09/2026',
      soTien: 1700000,
      pttt: 'Chuyển khoản',
      chungTu: 'NCT-202609',
      ghiChu: 'Sản lượng giặt chăn ga, mền bông tân sinh viên nhập học và đồ ngày mưa tăng so với tháng 8',
    },
    {
      ngay: 1,
      nhom: 'Bảo trì máy',
      ten: 'Bảo trì định kỳ máy giặt công nghiệp và máy sấy trước mùa mưa đầu thu tháng 09/2026',
      soTien: 900000,
      pttt: 'Chuyển khoản',
      chungTu: 'BT-202609',
      ghiChu: 'Vệ sinh lọc xơ vải, kiểm tra rong nhiệt máy sấy và siết khớp trống trước 2 đợt mưa dự báo',
    },
    {
      ngay: 2,
      nhom: 'Marketing',
      ten: 'Chiến dịch chào tân sinh viên Đại học Huế và ra mắt mã ưu đãi MUAMUAHUE10',
      soTien: 1200000,
      pttt: 'Chuyển khoản',
      chungTu: 'MKT-202609',
      ghiChu: 'Standee tại khu nhập học ĐH Y Dược, Sư phạm, Ngoại ngữ, KTX Trường Bia và truyền thông mã MUAMUAHUE10 trên /portal',
    },
    {
      ngay: 22,
      nhom: 'Khác',
      ten: 'Cước Internet và phần mềm quản lý EVO Laundry tháng 09/2026',
      soTien: 600000,
      pttt: 'Chuyển khoản',
      chungTu: 'WEBPOS-202609',
      ghiChu: 'Duy trì POS quầy, Cổng Khách hàng /portal và kết nối đối soát bảng kê B2B',
    },
  ],
});
