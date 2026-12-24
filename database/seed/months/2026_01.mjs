import { emitMonthSql } from '../lib/month_builder.mjs';

emitMonthSql({
  year: 2026,
  month: 1,
  startDay: 1,
  endDay: 31,
  seed: 20260119,
  closeB2BStatements: true,

  // Tháng 01/2026 TP. Huế: rét ẩm đầu năm, hai đợt không khí lạnh kèm mưa phùn
  // (04–07/01 và 18–22/01), cuối tháng giáp Tết Nguyên Đán nhu cầu giặt sấy
  // chăn mền dày, ruột bông và áo khoác đông tăng mạnh.
  theme: 'TP. Huế mưa phùn rét ẩm đầu năm, hai đợt lạnh 04–07 và 18–22/01; cuối tháng giáp Tết Bính Ngọ 2026 dân Huế đổ về giặt sấy chăn bông dày, chăn lông và áo khoác đông',
  rainyDays: [4, 5, 6, 7, 18, 19, 20, 21, 22],
  peakDays: [25, 26, 27, 28, 29, 30, 31],

  // Mùa se lạnh giáp Tết: ngày thường 17–26 đơn, cuối tuần 27–34 đơn; ngày
  // mưa phùn và cao điểm cuối tháng nhân hệ số tự nhiên lên ~35–46 đơn/ngày.
  volume: {
    tueWed: [17, 22],
    midWeek: [21, 26],
    weekend: [27, 34],
  },

  // Ưu tiên sấy/chăn ga dày & áo khoác mùa rét, kèm giặt sấy nhanh ngày Tết.
  serviceBias: {
    DV_AQ_SAY: 1.45,
    DV_AQ_GS: 1.5,
    DV_AQ_NHANH: 1.45,
    DV_CG_SAY: 1.75,
    DV_CG_GS_MONG: 1.5,
    DV_CG_GS_DAY: 2.65,
    DV_CG_NHANH: 1.6,
    DV_LH_VEST: 2.35,
    DV_LH_QUAN: 1.45,
    DV_LH_SOMI: 1.25,
  },

  // Khách sạn, homestay và spa Huế rục rịch đón khách du lịch Tết, nhu cầu
  // chăn ga khăn trải giường tăng nhẹ đầu năm.
  b2bMultiplier: 1.22,

  // 9 nhận xét 5 sao đậm bối cảnh mưa phùn, rét đậm và sắm sửa Tết ở Huế.
  reviewTemplates: [
    'Đợt mưa phùn đầu tháng mang chăn bông 4kg ra giặt sấy, nhận lại khô tơi thơm nắng, đắp êm hẳn.',
    'Áo khoác dạ và vest đi tiệc Tết được là hơi phẳng nếp, mùi nước xả hương ban mai dịu nhẹ rất ưng.',
    'Mấy ngày rét 18–22/01 giặt áo len với chăn lông, quầy cân kỹ báo giá rõ trước khi làm nên không phát sinh.',
    'Giao chăn mền tận nhà ở khu An Cựu đúng hẹn buổi chiều, shipper Huế dễ thương và gọi trước khi tới.',
    'Giặt sấy nhanh bộ vest cưới cho chú rể tiệc ngày 26/01, lấy trong buổi chiều mà phẳng đẹp như mới.',
    'Đồ Tết cả nhà gửi từ sáng, chiều nhận lại xếp gọn từng túi, sơ mi không nhăn, quần tây lưu phẳng.',
    'Chăn ga phòng khách chuẩn bị đón con cháu về quê ăn Tết, giặt sấy sạch bong mùi ẩm mốc.',
    'Nước xả thơm nhẹ không gắt, áo phông dày mùa lạnh sấy khô ráo, không bị co rút vải.',
    'Tiệm Lê Lợi gần nhà, ngày giáp Tết đông khách nhưng nhân viên vẫn ghi phiếu cẩn thận, hẹn giờ trả chuẩn.',
    'Sấy chăn dày mất buổi sáng nhưng nhận lại mềm xốp, mùi túi thơm treo tủ dễ chịu cả tuần.',
  ],

  // 3 góp ý 3 sao thực tế nhưng vẫn thiện chí.
  threeStarComments: [
    'Chăn giặt sạch thơm nhưng đúng đợt mưa phùn 19/01 nên trả chậm hơn hẹn khoảng 30 phút, thông cảm được.',
    'Chất lượng ổn, giá ngày giáp Tết hơi cao so với ngày thường nhưng có báo trước lúc nhận đồ.',
    'Áo sơ mi là hơi đẹp, tuy nhiên quầy khá đông chiều 28/01 giáp Tết nên chờ thanh toán hơi lâu.',
  ],

  reviewTags: [
    'Sấy chăn mùa lạnh ẩm',
    'Thơm dịu nước xả',
    'Giao tận nơi đúng hẹn',
    'Là hơi phẳng nếp Tết',
    'Giá minh bạch',
    'Nhân viên Huế thân thiện',
  ],

  // 9 ghi chú đơn hàng B2C đặc trưng tháng 01 giáp Tết.
  orderNotes: [
    'Chăn bông lông vũ 4kg cần sấy khô kỹ, khách hẹn lấy trước ngày 28/01 giáp Tết',
    'Áo khoác dạ đen và vest xám, là hơi 2 chiếc, ủi nhẹ ve áo',
    'Khách gửi bộ chăn ga giường đón Tết, dặn dùng nước xả hương ban mai',
    'Giặt sấy nhanh bộ vest cưới tối 26/01, ưu tiên trả trong buổi chiều',
    'Mưa phùn nên khách dặn bọc túi nilon kỹ hai lớp, sợ ướt đường về',
    'Đồ gia đình ở khu KTX Trường Bia, khách nhận cuối tuần sau khi sấy khô',
    'Không nhận gộp khăn màu đỏ với áo trắng, đã nhắc khách tách túi riêng',
    'Khách vãng lai không để SĐT, cấp mã tra cứu phiếu giấy để nhận đồ',
    'Áo len và áo phông dày dặn không dùng tẩy mạnh vì vải nhạy màu',
    'Chăn lông cừu khách cần giao tận nơi chiều 29/01, nhờ shipper gọi trước 15 phút',
  ],

  // 6 ghi chú đặt lịch online qua Cổng Khách hàng /portal.
  bookingNotes: [
    'Đặt lịch lấy đồ tận nơi sáng 05/01, đường Lê Lợi mưa phùn nhờ gọi trước khi tới',
    'Khách hẹn lấy chăn mền tại nhà khu Vỹ Dạ chiều 19/01, trời rét mưa nhẹ',
    'Lấy áo khoác đông góc Nguyễn Huệ sáng 26/01 để kịp giặt sấy trước Tết',
    'Khách muốn shipper đến sau 17:30 ngày 28/01 ở An Cựu City, về trễ do tan làm',
    'Đặt lượt giao trả chăn mền đã giặt sấy buổi trưa 30/01, nhà có người lớn tuổi',
    'Lấy đồ tại nhà số 12 Phan Chu Trinh chiều 31/01, khách dặn bấm chuông 2 lần',
  ],

  // 5 lý do giao thất bại thực tế ở Huế dịp cuối năm mưa phùn.
  failReasons: [
    'Khách đi chợ Tết không có nhà, hẹn giao lại sau 1 giờ',
    'Đường vào kiệt mưa phùn trơn, shipper gọi điện hẹn khách ra đầu hẻm nhận đồ',
    'Khách không nghe máy do đi tiệc cuối năm, nhắn Zalo hẹn ca chiều hôm sau',
    'Nhà khóa cổng, người nhà bận đi sắm đồ Tết, hẹn lại tối',
    'Địa chỉ chỉ ghi tên đường Lê Lợi chưa số nhà, khách chưa nghe máy để xác nhận',
  ],

  // Vật tư tiêu hao tháng 01: nhập vừa sát nhu cầu giặt sấy chăn mền dày,
  // nước xả, dung dịch tẩy và túi thơm, không tồn dư quá nhiều đầu năm.
  inventoryImports: {
    VT001: 28,
    VT002: 24,
    VT003: 11,
    VT004: 28,
    VT005: 7,
    VT006: 17,
    VT007: 19,
  },

  // 1–2 sự cố mùa rét ẩm, đều trong hạn mức bồi thường cho phép.
  incidents: [
    {
      hangMuc: 'Áo khoác dạ bị xước nhẹ khóa kéo khi sấy',
      nguyenNhan: 'Khóa kim loại va chạm lồng sấy ở mẻ chăn dày ngày 20/01',
      soTien: 80000,
      trangThai: 'Đã bồi thường',
    },
    {
      hangMuc: 'Chăn bông trắng bị lem màu nhẹ do khăn đỏ lẫn trong túi đồ',
      nguyenNhan: 'Khách gửi gộp khăn màu đỏ chưa tách riêng trước khi giặt',
      soTien: 120000,
      trangThai: 'Đã bồi thường',
    },
  ],

  // Chi phí vận hành tháng 01/2026: điện 3 pha vừa phải vì sấy chăn mền tăng ca
  // trong hai đợt rét ẩm, kèm chiến dịch marketing giáp Tết gọn nhẹ tại Huế.
  expenses: [
    {
      ngay: 5,
      nhom: 'Mặt bằng',
      ten: 'Thuê mặt bằng cửa hàng số 28 Lê Lợi, TP. Huế tháng 01/2026',
      soTien: 8500000,
      pttt: 'Chuyển khoản',
      chungTu: 'MB-202601',
      ghiChu: 'Thanh toán đầu tháng theo hợp đồng thuê mặt bằng kỳ 01/2026',
    },
    {
      ngay: 20,
      nhom: 'Điện',
      ten: 'Tiền điện 3 pha tháng 01/2026 — máy sấy công nghiệp tăng ca mùa lạnh ẩm',
      soTien: 4800000,
      pttt: 'Chuyển khoản',
      chungTu: 'EVN-202601',
      ghiChu: 'Hai đợt rét 04–07 và 18–22/01 làm lượng sấy chăn mền, áo khoác tăng mạnh',
    },
    {
      ngay: 20,
      nhom: 'Nước',
      ten: 'Tiền nước tháng 01/2026',
      soTien: 1500000,
      pttt: 'Chuyển khoản',
      chungTu: 'NCT-202601',
      ghiChu: 'Phục vụ giặt ướt, xả vải và vệ sinh lồng máy',
    },
    {
      ngay: 15,
      nhom: 'Bảo trì máy',
      ten: 'Bảo trì máy sấy công nghiệp và khử ẩm lồng giặt',
      soTien: 680000,
      pttt: 'Tiền mặt',
      chungTu: 'BT-202601',
      ghiChu: 'Phòng ẩm mốc, mùi mưa phùn đầu năm',
    },
    {
      ngay: 22,
      nhom: 'Khác',
      ten: 'Cước Internet và phần mềm quản lý EVO Laundry tháng 01/2026',
      soTien: 550000,
      pttt: 'Chuyển khoản',
      chungTu: 'WEBPOS-202601',
      ghiChu: 'Duy trì POS quầy và Cổng Khách hàng /portal',
    },
    {
      ngay: 24,
      nhom: 'Marketing',
      ten: 'Chiến dịch quảng bá giặt sấy chăn mền, áo khoác đón Tết Bính Ngọ 2026',
      soTien: 900000,
      pttt: 'Chuyển khoản',
      chungTu: 'MKT-TET202601',
      ghiChu: 'Đăng bài cộng đồng TP. Huế và biển bảng tại cửa hàng Lê Lợi giáp Tết',
    },
  ],
});
