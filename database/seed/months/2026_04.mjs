import { emitMonthSql } from '../lib/month_builder.mjs';

emitMonthSql({
  year: 2026,
  month: 4,
  startDay: 1,
  endDay: 30,
  seed: 20260404,
  closeB2BStatements: true,

  // Tháng 04/2026 TP. Huế: Mùa lễ hội Festival Huế, thời tiết nắng ấm hanh khô xen vài ngày
  // mưa rào đầu mùa 14–15/04; khách công sở và du khách gửi là hơi sơ mi, vest, áo dài;
  // cuối tháng cao điểm nghỉ lễ 30/4 khách du lịch đổ về Huế rất đông, khối lượng B2B
  // khách sạn/homestay/spa tăng mạnh; Sen Spa & Trị Liệu Cố Đô (HD_B2B_08) chính thức
  // hoạt động từ 01/04/2026.
  theme: 'TP. Huế mùa Festival Huế và cao điểm lễ 30/4, du khách đông cuối tháng, là hơi sơ mi/vest công sở tăng, Sen Spa & Trị Liệu Cố Đô (HD_B2B_08) bắt đầu hoạt động',
  rainyDays: [14, 15],
  peakDays: [25, 26, 29, 30],

  // Lượng đơn tháng 04: ngày thường đầu–giữa tháng 10–15 đơn, cuối tuần 15–19 đơn;
  // các ngày cao điểm Festival và lễ 30/4 tự tăng thêm ~20–35% lên vùng 20–24 đơn/ngày.
  volume: {
    tueWed: [15, 20],
    midWeek: [19, 24],
    weekend: [25, 31],
  },

  // Nắng ấm hanh khô dịp Festival: khách công sở là hơi sơ mi/vest nhiều, du khách giặt sấy
  // nhanh đồ du lịch; 2 ngày mưa rào 14–15/04 đẩy nhu cầu sấy áo quần và chăn ga homestay.
  serviceBias: {
    DV_AQ_GIAT: 1.2,
    DV_AQ_SAY: 1.25,
    DV_AQ_GS: 1.3,
    DV_AQ_NHANH: 1.45,
    DV_CG_GIAT: 1.05,
    DV_CG_SAY: 1.1,
    DV_CG_GS_MONG: 1.3,
    DV_CG_GS_DAY: 1.15,
    DV_CG_NHANH: 1.35,
    DV_LH_SOMI: 1.95,
    DV_LH_QUAN: 1.55,
    DV_LH_VEST: 1.75,
    DV_LH_PHONG: 1.2,
  },

  // Festival Huế, cao điểm lễ 30/4 và HD_B2B_08 (Sen Spa) đi vào hoạt động từ 01/04
  // khiến tổng đơn lô B2B khách sạn/homestay/spa tăng rõ rệt so tháng 03.
  b2bMultiplier: 1.2,

  // 10 nhận xét 5 sao đậm không khí Festival Huế, du lịch lễ 30/4 và khách công sở TP. Huế.
  reviewTemplates: [
    'Mang bộ áo dài lụa đi dạo phố đi bộ Festival Huế, gửi là hơi buổi sáng mà chiều đã phẳng mướt thơm tho.',
    'Bộ vest công sở đi họp ở đường Hùng Vương được là hơi tỉ mỉ từng đường ly, nhìn chuyên nghiệp hẳn.',
    'Khách du lịch ghé Huế dịp 30/4 gửi mẻ áo quần giặt sấy nhanh trong 3 tiếng, kịp thay đồ đi thăm Đại Nội.',
    'Nắng hanh đầu mùa giặt chăn ga homestay khu Vỹ Dạ, nhận lại khô ráo thơm mùi nắng, khách Tây khen nức nở.',
    'Đặt lịch lấy đồ qua Cổng Khách hàng lúc tối, shipper tới khách sạn ở Phạm Ngũ Lão đúng hẹn sáng hôm sau.',
    'Là hơi 5 chiếc sơ mi trắng đi làm cả tuần, cổ tay áo sạch tươm, phẳng đẹp không bóng cháy vải.',
    'Gửi nguyên chăn ga khách sạn nhỏ ven sông Hương sau đợt mưa rào 15/04, sấy khô kỹ không còn mùi ẩm.',
    'Nhân viên quầy tư vấn kỹ cách tẩy vết dầu trên áo vest công sở, xử lý sạch mà không xù lông vải.',
    'Giao trả tận homestay đường Nguyễn Huệ chiều 29/4 dù phố đông khách lễ, shipper vẫn tới đúng giờ hẹn.',
    'Túi đồ du lịch 4kg gồm đồ màu và đồ trắng được phân loại giặt riêng, không lem màu, giá kg rõ ràng.',
  ],

  // 3 góp ý 3 sao thực tế dịp cao điểm Festival và lễ 30/4.
  threeStarComments: [
    'Đồ thơm sạch nhưng ngày cao điểm lễ 30/4 khách gửi nhiều, quầy hơi đông nên chờ thanh toán gần 15 phút.',
    'Chất lượng là hơi tốt, tuy nhiên tối 29/4 phố Nguyễn Huệ kẹt xe du lịch nên shipper giao trả trễ hẹn chừng 15 phút.',
    'Giá giặt sấy nhanh hợp lý mùa lễ, chỉ mong tiệm mở thêm khung nhận đồ sáng sớm Chủ nhật cho khách du lịch về sớm.',
  ],

  reviewTags: [
    'Là hơi sơ mi công sở',
    'Là hơi vest phẳng đẹp',
    'Giặt sấy nhanh mùa lễ',
    'Thơm sạch phân loại màu',
    'Giao khách sạn đúng hẹn',
    'Sấy khô sau mưa rào',
  ],

  // 10 ghi chú đơn hàng B2C tháng 04: khách công sở là hơi, du khách Festival, lễ 30/4.
  orderNotes: [
    'Bộ vest công sở màu xanh than đi họp hội nghị Festival, chỉ là hơi treo móc không gấp gập nếp',
    '5 chiếc sơ mi trắng công sở đường Hùng Vương, dặn giặt riêng cổ tay và gấp hộp giấy cứng',
    'Khách du lịch gửi mẻ áo quần 3kg lấy gấp trong 3 tiếng trước khi đi tàu sáng mai',
    'Áo dài lụa màu tím Huế gửi là hơi nhẹ, nhờ treo trên móc riêng tránh xếp nếp',
    'Chăn ga homestay khu Vỹ Dạ gửi sau mưa rào 15/04, nhờ sấy khô kỹ và gấp gọn theo bộ',
    'Khách vãng lai ghé quán cà phê Phan Chu Trinh không để lại SĐT, cấp mã tra cứu in phiếu K80',
    'Đồ du lịch màu trắng và đồ màu tách riêng túi, khách dặn không dùng nước xả mùi gắt',
    'Áo vest đi đám cưới cuối tuần cần là hơi sạch sẽ, nhận trước 16 giờ chiều thứ Bảy',
    'Giao trả tận khách sạn nhỏ ở Phạm Ngũ Lão chiều 29/4, gọi trước khi tới sảnh lễ tân',
    'Mẻ ga gối khách sạn gia đình nhờ giặt gói theo kg, cuộn tròn bỏ vừa kệ gỗ phòng khách',
  ],

  // 6 ghi chú đặt lịch online qua Cổng Khách hàng /portal dịp Festival và lễ 30/4.
  bookingNotes: [
    'Đặt lấy bộ vest công sở tại đường Hùng Vương sáng sớm 03/04, gọi trước khi tới cổng cơ quan',
    'Khách du lịch hẹn lấy mẻ đồ ở homestay Phạm Ngũ Lão lúc 20 giờ 25/04, nhờ để túi tại lễ tân',
    'Đặt lấy áo dài lụa ở khu Đại Nội chiều 26/04 sau khi chụp ảnh Festival, dặn shipper mềm tay',
    'Khách công sở hẹn lấy 6 sơ mi ở đường Bà Triệu sáng 20/04 trước giờ làm, gửi tại bảo vệ',
    'Đặt lấy chăn ga homestay ven sông Hương sáng 16/04 sau mưa rào, nhà có chó nhỏ nên gọi chuông',
    'Khách lễ 30/4 đặt giao trả tận khách sạn ở Lê Lợi chiều 29/4, hẹn trước 16 giờ để kịp đi chơi tối',
  ],

  // 5 lý do giao thất bại thực tế ở Huế tháng 04 (cao điểm lễ, phố đi bộ đông).
  failReasons: [
    'Khách du lịch đang tham quan Đại Nội chưa về khách sạn, hẹn giao lại sau 16 giờ',
    'Phố đi bộ Nguyễn Huệ dịp Festival đông nghịt, shipper không dừng xe được, khách hẹn ra đầu phố nhận',
    'Khách công sở đang họp hội nghị không nghe máy, nhắn Zalo hẹn giao lại sau giờ hành chính',
    'Cổng homestay khóa cổng, lễ tân đi vắng chưa về, hẹn giao lại ca tối sau 19 giờ',
    'Khách ra ngoài ăn bún bò quán quen gần Hùng Vương, gọi lại hẹn giao sau 20 phút',
  ],

  // Vật tư tiêu hao tháng 04: sản lượng cao điểm Festival/lễ 30/4, đông đơn du lịch và B2B
  // chăn ga spa/khách sạn nên bột giặt, nước xả, túi gói, bao giặt đều tăng so tháng 03.
  inventoryImports: {
    VT001: 30,
    VT002: 24,
    VT003: 9,
    VT004: 26,
    VT005: 6,
    VT006: 16,
    VT007: 21,
  },

  // 1 sự cố nhỏ đã bồi thường trong tháng 04: ve áo vest công sở bị xước nhẹ khi là hơi.
  incidents: [
    {
      hangMuc: 'Ve áo vest công sở màu xám bị xước nhẹ khi là hơi mẻ khách gấp gấp dịp Festival',
      nguyenNhan: 'Bàn là hơi chạm cạnh ve áo cứng khi xử lý vội đầu ca chiều 22/04',
      soTien: 80000,
      trangThai: 'Đã bồi thường',
    },
  ],

  // Chi phí vận hành tháng 04/2026: mặt bằng 8.5tr, điện ~3.9tr (nắng nóng đầu mùa + máy sấy
  // cao điểm Festival/lễ 30/4), nước 1.6tr, bảo trì máy 900k, marketing Festival 1.2tr,
  // internet/phần mềm 550k.
  expenses: [
    {
      ngay: 5,
      nhom: 'Mặt bằng',
      ten: 'Thuê mặt bằng cửa hàng số 28 Lê Lợi, TP. Huế tháng 04/2026',
      soTien: 8500000,
      pttt: 'Chuyển khoản',
      chungTu: 'MB-202604',
      ghiChu: 'Thanh toán đầu tháng theo hợp đồng thuê mặt bằng kỳ 04/2026',
    },
    {
      ngay: 20,
      nhom: 'Điện',
      ten: 'Tiền điện 3 pha tháng 04/2026 — nắng nóng đầu mùa, sấy cao điểm Festival và lễ 30/4',
      soTien: 3900000,
      pttt: 'Chuyển khoản',
      chungTu: 'EVN-202604',
      ghiChu: 'Máy sấy và điều hòa phòng chờ chạy nhiều ngày cao điểm cuối tháng',
    },
    {
      ngay: 20,
      nhom: 'Nước',
      ten: 'Tiền nước tháng 04/2026',
      soTien: 1600000,
      pttt: 'Chuyển khoản',
      chungTu: 'NCT-202604',
      ghiChu: 'Tăng theo sản lượng giặt du lịch Festival và đơn lô chăn ga B2B',
    },
    {
      ngay: 11,
      nhom: 'Sửa chữa',
      ten: 'Bảo trì định kỳ máy giặt công nghiệp và máy sấy tháng 04/2026',
      soTien: 900000,
      pttt: 'Chuyển khoản',
      chungTu: 'BT-202604',
      ghiChu: 'Vệ sinh lồng máy, tra dầu gioăng và kiểm tra bộ phận gia nhiệt trước cao điểm lễ',
    },
    {
      ngay: 8,
      nhom: 'Marketing',
      ten: 'Chiến dịch marketing mùa Festival Huế và lễ 30/4 cho khách du lịch và doanh nghiệp',
      soTien: 1200000,
      pttt: 'Chuyển khoản',
      chungTu: 'MKT-202604',
      ghiChu: 'Tờ rơi tại khách sạn/homestay và bài đăng Cổng Khách hàng /portal mùa lễ hội',
    },
    {
      ngay: 22,
      nhom: 'Khác',
      ten: 'Cước Internet và phần mềm quản lý EVO Laundry tháng 04/2026',
      soTien: 550000,
      pttt: 'Chuyển khoản',
      chungTu: 'WEBPOS-202604',
      ghiChu: 'Duy trì POS quầy, Cổng Khách hàng /portal và kết nối đối soát B2B mùa cao điểm',
    },
  ],
});
