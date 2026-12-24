import { emitMonthSql } from '../lib/month_builder.mjs';

emitMonthSql({
  year: 2026,
  month: 10,
  startDay: 1,
  endDay: 31,
  seed: 20261010,
  closeB2BStatements: true,

  // Tháng 10/2026 TP. Huế: chính vụ mùa mưa bão xứ Huế, mưa dầm dai dẳng qua 3 đợt
  // 4–8/10, 15–19/10 và 25–29/10 khiến quần áo, chăn ga phơi mãi không khô. Nhu cầu
  // sấy áo quần, giặt & sấy, giặt sấy nhanh dưới 4 giờ và chăn ga tăng vọt;
  // đồng thời nhiều khách gửi đồ ẩm mốc sau các ngày mưa kéo dài.
  theme: 'TP. Huế chính vụ mưa bão tháng 10 với 3 đợt mưa dầm kéo dài 4–8, 15–19 và 25–29/10, quần áo phơi không khô nên gói sấy áo quần, giặt & sấy, giặt sấy nhanh dưới 4 giờ và chăn ga tăng vọt',
  rainyDays: [4, 5, 6, 7, 8, 15, 16, 17, 18, 19, 25, 26, 27, 28, 29],
  peakDays: [4, 5, 6, 7, 8, 15, 16, 17, 18, 19, 25, 26, 27, 28, 29],

  // Lượng đơn tháng 10: ngày thường 10–16 đơn, cuối tuần 15–20 đơn; các đợt mưa dầm
  // 4–8, 15–19, 25–29/10 tăng ~20–40%, phổ biến 15–24 đơn/ngày.
  volume: {
    tueWed: [11, 15],
    midWeek: [14, 18],
    weekend: [18, 24],
  },

  // Mưa dầm mùa bão: sấy áo quần, giặt & sấy, giặt sấy nhanh <4H, chăn ga mỏng/dày
  // đều tăng mạnh; giặt khô/là hơi giữ mức bình thường vì đồ công sở ít đi lại ngày mưa.
  serviceBias: {
    DV_AQ_GIAT: 1.15,
    DV_AQ_SAY: 1.9,
    DV_AQ_GS: 1.75,
    DV_AQ_NHANH: 1.85,
    DV_CG_GIAT: 1.2,
    DV_CG_SAY: 1.8,
    DV_CG_GS_MONG: 1.9,
    DV_CG_GS_DAY: 1.85,
    DV_CG_NHANH: 1.7,
    DV_LH_SOMI: 1.1,
    DV_LH_QUAN: 1.05,
    DV_LH_VEST: 1.0,
    DV_LH_PHONG: 1.1,
    DV_LH_SHORT: 0.95,
  },

  // Mùa mưa bão: khách sạn/spa và nhà hàng ở Huế vẫn duy trì đồng đều, nhỉnh nhẹ
  // nhờ đối tác đặt lịch gom đồ ẩm ngày mưa và khách du lịch trú mưa lưu trú dài ngày hơn.
  b2bMultiplier: 1.2,

  // 10 nhận xét tiếng Việt tự nhiên của khách Huế đúng bối cảnh mưa dầm mùa bão tháng 10/2026.
  reviewTemplates: [
    'Mưa dầm từ 4 đến 8/10 phơi mãi không khô, gửi gói Sấy áo quần ở tiệm Lê Lợi, chiều lấy đã khô tơi thơm tho, quá đáng đồng tiền.',
    'Đợt mưa 16/10 đường Hùng Vương ngập nước, cả nhà gom chăn ga gửi Giặt và Sấy chăn ga dày, nhận lại mềm thơm không còn mùi ẩm mốc.',
    'Sáng 25/10 cần bộ sơ mi kịp đi họp ở Sở, chọn Giặt Sấy NHANH < 4H (Áo quần), chưa đầy 3 tiếng đã báo nhận, đồ phẳng phiu như mới là.',
    'Bộ áo quần công sở bị ướt sũng khi chạy xe qua đoạn Nguyễn Huệ mưa lớn tối 17/10, gửi giặt sấy nhanh, hôm sau lấy đi làm ngay, rất hài lòng.',
    'Chăn bông phòng ngủ nhà ở đường Bà Triệu lâu ngày không phơi được vì mưa 26–28/10, giặt sấy gói xong thơm mùi nắng, đắp êm hẳn.',
    'Nhà có em bé nên ngày mưa 6/10 giặt sấy luôn gói áo quần em bé, tiệm dùng nước xả dịu nhẹ, quần áo khô nhanh mà không hôi ẩm.',
    'Đặt lịch lấy đồ tận nơi trên /portal chiều mưa 18/10, shipper mặc áo mưa tới đúng hẹn, túi buộc kín không rỉ nước ra sàn nhà.',
    'Khách sạn bên Đống Đa gửi đơn lô chăn ga mùa mưa, quầy lên bảng kê B2B đầy đủ, duyệt chi chuyển khoản gọn gàng không sai số nào.',
    'Áo khoác gió dính bùn đỏ sau trận lụt cục bộ ngày 27/10 được tiệm chà sạch hẳn vết bùn, sấy khô thơm, trả đồ còn xếp túi giấy cẩn thận.',
    'Gói Giặt & Sấy áo quần cho cả gia đình 4 người trong đợt mưa 19/10, tính tiền theo kg minh bạch, trả đồ gấp gọn từng ngăn rất chu đáo.',
  ],

  // 3 góp ý 3 sao thực tế trong tháng 10/2026.
  threeStarComments: [
    'Đồ sấy khô thơm tốt nhưng tối 5/10 mưa lớn khách gửi sấy dồn đông nên máy chạy quá tải, nhận đồ trễ hơn giờ hẹn khoảng 25 phút.',
    'Gói giặt sấy nhanh hữu ích ngày mưa nhưng mong tiệm nhắn tin Zalo báo sớm khi đồ xong để kịp lấy trước khi đường ngập buổi tối.',
    'Chất lượng ổn, chỉ hơi tiếc chiều 28/10 mưa dầm shipper giao trả chậm 20 phút vì kẹt đoạn đường Phan Chu Trinh ngập nước.',
  ],

  reviewTags: [
    'Mưa dầm tháng 10 khô ráo',
    'Sấy áo quần nhanh khô',
    'Giặt sấy nhanh dưới 4 giờ',
    'Chăn ga mùa bão thơm tho',
    'Shipper mưa đúng hẹn',
    'Khử mùi ẩm mốc tốt',
  ],

  // 10 ghi chú đơn hàng B2C tháng 10: mưa dầm 3 đợt, đồ ẩm mốc, chăn ga mùa bão.
  orderNotes: [
    'Áo khoác gió và quần jeans dính bùn đỏ sau đoạn đường ngập ngày 5/10, nhờ chà vết bùn kỹ trước khi giặt sấy khô',
    'Mền bông phòng ngủ đường Bà Triệu ẩm mốc vì mưa dầm 4–8/10, nhờ giặt sấy kỹ và thêm nước xả hương nhẹ',
    'Bộ sơ mi trắng và quần tây đi họp sáng 26/10, nhờ giặt sấy nhanh dưới 4 giờ và là hơi phẳng ve áo',
    'Chăn ga phòng trọ sinh viên đường Phan Chu Trinh phơi mấy ngày không khô, nhờ sấy khô ráo và gấp gọn từng bộ',
    'Quần áo em bé bị hôi ẩm do phơi trong nhà ngày mưa 16/10, nhờ giặt nước xả dịu nhẹ và sấy khô hoàn toàn',
    'Áo dài lụa đi dự lễ kỷ niệm ngày mưa bị hằn nếp khi gấp ô, nhờ là hơi hơi nước nhẹ để không cháy vải',
    'Ga giường và vỏ gối nhà ở khu An Cựu City bị mưa hắt ướt, nhờ giặt sấy khử mùi ẩm và giao lại trong ca chiều',
    'Chăn lông cừu mỏng lấy ra dùng mùa bão bị mùi tủ, nhờ giặt sấy nhiệt vừa và khử bụi mịn',
    'Rèm vải phòng khách hắt nước mưa từ cửa sổ ngày 27/10, nhờ giặt sấy khô rồi gấp gọn giao tận nơi',
    'Áo vest công sở bị ướt mưa chiều 18/10, nhờ giặt khô và là hơi tỉ mỉ phần vai và túi ngực',
  ],

  // 6 ghi chú đặt lịch online qua Cổng Khách hàng /portal tháng 10.
  bookingNotes: [
    'Đặt lấy chăn ga ẩm tại nhà đường Lê Lợi sáng 4/10 trước đợt mưa dầm đầu tháng, nhờ mang túi kéo lớn vì chăn bông khá nặng',
    'Hẹn lấy áo khoác ướt mưa và quần jeans chiều 7/10 ở đường Hùng Vương, nhờ shipper mang túi buộc kín vì trời mưa lớn',
    'Đặt giao trả sơ mi công sở trước 7 giờ 30 sáng 17/10 cho nhà ở đường Đống Đa để kịp giờ họp cơ quan',
    'Hẹn lấy chăn lông cừu và ga giường phòng trọ đường Bà Triệu sáng 19/10, ghi chú gọi chuông cổng số 2 vì cổng khóa ngoài giờ',
    'Đặt lịch lấy rèm cửa và mền bông khu An Cựu City chiều 25/10 lúc mưa bắt đầu nặng hạt, nhờ gọi trước 15 phút',
    'Hẹn lấy đồng phục và đồ em bé ở đường Nguyễn Huệ sáng 29/10 sau đợt mưa dầm, nhờ chia túi vải riêng và ghi rõ tên',
  ],

  // 5 lý do giao thất bại thực tế ở Huế tháng 10 (mưa bão, ngập cục bộ, đường trơn).
  failReasons: [
    'Mưa lớn chiều 5/10 làm ngập cục bộ đoạn đường Nguyễn Huệ, shipper dừng trú mưa ven đường, hẹn giao lại sau 30 phút',
    'Khách đi làm về muộn ngày mưa 16/10, cổng nhà khóa ngoài giờ và điện thoại để im lặng, hẹn giao lại ca tối',
    'Nước dâng ngập hẻm đường Phan Chu Trinh sáng 27/10, xe shipper không vào được, liên hệ khách hẹn giao lại đầu giờ chiều',
    'Khách đưa con đi học ở trường tránh mưa bão nên chưa về nhà khu Đống Đa, hẹn giao lại sau 17 giờ 30',
    'Cổng khu chung cư An Cựu City đóng vì mưa bão, bảo vệ không cho shipper vào, khách nhờ gửi lại quầy để tự lấy hôm sau',
  ],

  // Vật tư tiêu hao tháng 10: 3 đợt mưa dầm kéo dài sấy liên tục nên bột giặt, nước xả,
  // túi vải lớn, túi nilon buộc kín và móc treo đều tăng; túi giấy và nước tẩy tăng nhẹ
  // do xử lý đồ ẩm mốc, bùn đất mùa bão.
  inventoryImports: {
    VT001: 40,
    VT002: 34,
    VT003: 11,
    VT004: 38,
    VT005: 11,
    VT006: 19,
    VT007: 31,
  },

  // 1 sự cố đã duyệt trong tháng 10: áo len trắng bị lem màu đỏ nhạt do chung mẻ
  // đồ màu trong ngày cao điểm mưa dầm 6/10, đã duyệt bồi thường cho khách.
  incidents: [
    {
      hangMuc: 'Áo len trắng của khách bị lem màu đỏ nhạt ở thân trước và tay áo',
      nguyenNhan: 'Ngày cao điểm mưa dầm 6/10 quầy tiếp nhận quá tải, trợ lý gom nhầm một khăn màu đỏ vào mẻ đồ trắng của khách',
      soTien: 110000,
      trangThai: 'Đã duyệt',
    },
  ],

  // Chi phí vận hành tháng 10/2026: mặt bằng 8.5tr, điện sấy ~5.3tr do máy sấy chạy
  // liên tục 3 đợt mưa dầm 4–8, 15–19, 25–29/10, nước ~1.6tr, bảo trì lồng sấy 1.1tr
  // (vệ sinh lọc xơ, kiểm tra rong nhiệt và thay dây curoa sau mùa sấy cao điểm),
  // marketing ngày mưa 800k, internet/phần mềm 650k.
  expenses: [
    {
      ngay: 5,
      nhom: 'Mặt bằng',
      ten: 'Thuê mặt bằng cửa hàng số 28 Lê Lợi, TP. Huế tháng 10/2026',
      soTien: 8500000,
      pttt: 'Chuyển khoản',
      chungTu: 'MB-202610',
      ghiChu: 'Thanh toán đầu tháng theo hợp đồng thuê mặt bằng kỳ 10/2026',
    },
    {
      ngay: 20,
      nhom: 'Điện',
      ten: 'Tiền điện 3 pha tháng 10/2026 — máy sấy chạy liên tục 3 đợt mưa dầm 4–8, 15–19 và 25–29/10',
      soTien: 5300000,
      pttt: 'Chuyển khoản',
      chungTu: 'EVN-202610',
      ghiChu: 'Điện sấy tăng mạnh do quần áo phơi không khô, giặt sấy nhanh dưới 4H và chăn ga mùa bão tăng vọt',
    },
    {
      ngay: 20,
      nhom: 'Nước',
      ten: 'Tiền nước tháng 10/2026',
      soTien: 1600000,
      pttt: 'Chuyển khoản',
      chungTu: 'NCT-202610',
      ghiChu: 'Sản lượng giặt áo quần, chăn ga ẩm mốc và đồ dính bùn ngày mưa tăng so với tháng 9',
    },
    {
      ngay: 21,
      nhom: 'Bảo trì máy',
      ten: 'Bảo trì lồng sấy, vệ sinh lọc xơ và kiểm tra rong nhiệt máy sấy sau cao điểm mưa bão tháng 10/2026',
      soTien: 1100000,
      pttt: 'Chuyển khoản',
      chungTu: 'BT-202610',
      ghiChu: 'Thay dây curoa lồng sấy, vệ sinh ống xả bụi xơ và siết khớp trống sau các đợt sấy tăng ca liên tục',
    },
    {
      ngay: 10,
      nhom: 'Marketing',
      ten: 'Chiến dịch mùa mưa Huế tháng 10 — quảng bá gói Sấy áo quần, Giặt Sấy NHANH < 4H và gói chăn ga',
      soTien: 800000,
      pttt: 'Chuyển khoản',
      chungTu: 'MKT-202610',
      ghiChu: 'Đăng bài cộng đồng cư dân TP. Huế, biển bảng tại quầy và nhắc khách đặt lịch qua /portal ngày mưa',
    },
    {
      ngay: 23,
      nhom: 'Khác',
      ten: 'Cước Internet và phần mềm quản lý EVO Laundry tháng 10/2026',
      soTien: 650000,
      pttt: 'Chuyển khoản',
      chungTu: 'WEBPOS-202610',
      ghiChu: 'Duy trì POS quầy, Cổng Khách hàng /portal, Zalo nhắc hẹn và kết nối đối soát bảng kê B2B',
    },
  ],
});
