import { emitMonthSql } from '../lib/month_builder.mjs';

emitMonthSql({
  year: 2026,
  month: 5,
  startDay: 1,
  endDay: 31,
  seed: 20260505,
  closeB2BStatements: true,

  // Tháng 05/2026 TP. Huế: đầu hè nắng nóng khô ráo, nhu cầu sấy khô giảm nhẹ trong khi giặt
  // áo quần thường ngày và là hơi đồ công sở/áo dài tăng; khách sạn, nhà hàng tăng đơn lô B2B.
  // HD_B2B_05 (Spa Hoàng Thành Huế) kết thúc cuối tháng 05, HD_B2B_09 (Nhà hàng Cung Đình
  // Kim Long) chính thức bắt đầu từ 01/05/2026.
  theme: 'TP. Huế đầu hè nắng nóng khô ráo, sấy giảm nhẹ, giặt áo quần thường và là hơi công sở/áo dài tăng, B2B khách sạn/nhà hàng tăng; HD_B2B_05 kết thúc cuối tháng và HD_B2B_09 bắt đầu từ 01/05',
  rainyDays: [18],
  peakDays: [1, 2, 3, 30, 31],

  // Lượng đơn tháng 05: ngày thường 10–15 đơn, cuối tuần 15–20 đơn; nghỉ lễ 1/5 và cuối tháng
  // tự tăng thêm ~20–35% lên vùng 20–24 đơn/ngày.
  volume: {
    tueWed: [14, 19],
    midWeek: [18, 23],
    weekend: [24, 30],
  },

  // Nắng nóng khô ráo đầu hè ít mưa nên sấy giảm nhẹ (~0.9), giặt thường tăng; công sở đi làm
  // mùa hè và mùa cưới/cuối cấp phổ thông là hơi sơ mi, vest, áo dài tăng rõ rệt.
  serviceBias: {
    DV_AQ_GIAT: 1.4,
    DV_AQ_SAY: 0.9,
    DV_AQ_GS: 1.1,
    DV_AQ_NHANH: 1.25,
    DV_CG_GIAT: 1.15,
    DV_CG_SAY: 0.88,
    DV_CG_GS_MONG: 1.05,
    DV_CG_GS_DAY: 0.92,
    DV_CG_NHANH: 1.2,
    DV_LH_SOMI: 2.1,
    DV_LH_QUAN: 1.65,
    DV_LH_VEST: 1.85,
    DV_LH_PHONG: 1.35,
    DV_LH_SHORT: 1.45,
  },

  // Đầu hè khách sạn/nhà hàng đông khách du lịch, quán ăn nhận thêm HD_B2B_09 Cung Đình Kim Long
  // từ 01/05 nên tổng đơn lô B2B tăng ~25% so tháng 04.
  b2bMultiplier: 1.25,

  // 10 nhận xét 5 sao tự nhiên đúng bối cảnh đầu hè nắng nóng TP. Huế tháng 05.
  reviewTemplates: [
    'Trời Huế nắng nóng nên tôi gửi cả mẻ áo quần chỉ giặt thường, đồ phơi khô tự nhiên mà vẫn thơm tho sạch sẽ.',
    'Là hơi 6 chiếc sơ mi công sở đi làm ở đường Hùng Vương, mùa hè mặc mát mà cổ áo phẳng lỳ như mới.',
    'Bộ áo dài may cho lễ cưới cuối tháng được là hơi nhẹ nhàng không bóng cháy vải, mặc đi đám cưới tự tin hẳn.',
    'Gửi áo quần thường ngày của cả nhà 8kg, đúng hẹn hai ngày trả đồ gấp gọn thơm mùi nước xả dịu nhẹ.',
    'Nắng nóng tháng 05 chỉ sấy nhẹ áo quần gọn trong buổi chiều, không bị khô cứng vải như phơi ngoài nắng gắt.',
    'Quần short và áo phông đi biển Thuận An gửi giặt sấy nhanh 3 tiếng, chiều ra bờ biển đã có đồ sạch thơm.',
    'Đơn lô chăn ga khách sạn nhỏ ở đường Lê Lợi được trả đúng ngày, nhân viên đếm đủ số bộ và ghi biên bản rõ ràng.',
    'Đặt lịch qua Cổng Khách hàng buổi trưa nắng gắt, shipper tới địa chỉ ở Nguyễn Huệ lấy đồ đúng hẹn không chờ lâu.',
    'Nhân viên quầy nhắc tách riêng quần jean sẫm màu với áo trắng, giặt xong không lem màu mà còn sạch vết bùn đất.',
    'Là hơi bộ vest công sở đi họp cuối tháng ở Đống Đa, đường may và ve áo phẳng đẹp, giao lại đúng giờ hẹn.',
  ],

  // 3 góp ý 3 sao thực tế đầu hè TP. Huế.
  threeStarComments: [
    'Đồ giặt sạch thơm nhưng trưa nắng nóng khách gửi đông, quầy chờ nhận phiếu chừng 10 phút nên chưa thật nhanh lắm.',
    'Là hơi áo dài đẹp tỉ mỉ, tuy nhiên giờ cao điểm chiều 30/05 shipper giao trả trễ hẹn tầm 15 phút do nắng và phố đông.',
    'Giá giặt áo quần thường hợp lý, chỉ mong tiệm cập nhật thời gian hoàn tất rõ hơn trên Cổng Khách hàng ngày cao điểm.',
  ],

  reviewTags: [
    'Giặt thường sạch thơm',
    'Là hơi sơ mi công sở',
    'Là hơi áo dài đẹp',
    'Nắng nóng sấy nhẹ vừa',
    'Giao đúng hẹn giờ trưa',
    'B2B đếm đủ gọn gàng',
  ],

  // 10 ghi chú đơn hàng B2C tháng 05: giặt thường đầu hè, là hơi công sở/áo dài, đồ du lịch biển.
  orderNotes: [
    'Mẻ áo quần thường ngày của cả nhà 8kg, trời nắng ráo chỉ giặt thường không sấy, phơi khô thơm tự nhiên',
    '6 chiếc sơ mi trắng công sở đường Hùng Vương, dặn giặt riêng cổ tay áo và là hơi treo móc hộp cứng',
    'Áo dài lụa màu tím Huế chuẩn bị đi đám cưới cuối tháng, nhờ là hơi nhẹ và treo móc riêng tránh nếp gấp',
    'Quần short và áo phông đi biển Thuận An chiều nay, nhận lại trong buổi chiều để kịp ra bờ biển',
    'Bộ vest công sở màu xanh than đi họp cuối tháng, chỉ là hơi và dặn không gấp sắc nếp ở ve áo',
    'Khách vãng lai ghé quán cà phê đường Phan Chu Trinh không để lại SĐT, cấp mã tra cứu in phiếu K80',
    'Chăn ga homestay khu Vỹ Dạ giặt gói theo kg, nhờ cuộn gọn theo từng bộ để xếp kệ gỗ',
    'Đồ màu trắng và đồ màu tách riêng túi, khách dặn không dùng nước xả mùi quá gắt vì da nhạy cảm',
    'Áo quần công sở gửi chiều thứ Sáu giao trả trước 7 giờ sáng thứ Hai, gửi tại bảo vệ cơ quan',
    'Quần jean và áo khoác mỏng dính bùn đất sau chuyến dã ngoại, nhờ xử lý kỹ vết bùn trước khi giặt',
  ],

  // 6 ghi chú đặt lịch online qua Cổng Khách hàng /portal tháng 05.
  bookingNotes: [
    'Đặt lấy mẻ áo quần thường ngày ở đường Bà Triệu sáng 04/05 trước giờ đi làm, gửi tại bảo vệ chung cư',
    'Hẹn lấy bộ áo dài ở khu Đại Nội chiều 10/05 sau buổi chụp hình, dặn shipper mềm tay và treo móc cẩn thận',
    'Khách du lịch hẹn lấy túi đồ ở homestay Phạm Ngũ Lão lúc 12 giờ 15/05, nhờ để túi tại lễ tân cho đỡ nắng',
    'Đặt lấy chăn ga homestay ven sông Hương sáng 19/05, nhà có cổng nhỏ nên gọi trước khi tới',
    'Khách công sở hẹn lấy 5 sơ mi ở đường Nguyễn Huệ chiều 26/05 sau giờ hành chính, gửi ở quầy lễ tân tòa nhà',
    'Đặt giao trả áo quần lấy đồ biển Thuận An chiều 31/05 dịp cuối tháng, hẹn trước 17 giờ để kịp đi chơi',
  ],

  // 5 lý do giao thất bại thực tế ở Huế tháng 05 (nắng nóng, giờ nghỉ trưa, phố đông cuối tháng).
  failReasons: [
    'Khách đang ngủ trưa tránh nắng nên không nghe máy, hẹn giao lại sau 15 giờ',
    'Khách ra ngoài ăn cơm trưa ở quán quen gần Đống Đa, gọi lại hẹn giao sau 20 phút',
    'Cổng nhà khóa ngoài, khách đi làm chưa về, nhắn Zalo hẹn giao lại ca tối sau 19 giờ',
    'Phố Nguyễn Huệ cuối tháng đông xe du lịch, shipper không dừng lâu được nên khách hẹn ra đầu ngõ nhận',
    'Khách du lịch đang tắm biển ở Thuận An chưa về khách sạn, hẹn giao lại sau 16 giờ 30',
  ],

  // Vật tư tiêu hao tháng 05: sản lượng giặt thường tăng, đơn B2B khách sạn/nhà hàng nhận thêm
  // HD_B2B_09 nên bột giặt, nước xả, bao giặt và túi gói tăng nhẹ so tháng 04.
  inventoryImports: {
    VT001: 32,
    VT002: 25,
    VT003: 8,
    VT004: 27,
    VT005: 7,
    VT006: 15,
    VT007: 22,
  },

  // 1 sự cố nhỏ đã bồi thường trong tháng 05: cúc áo sơ mi công sở bị sứt khi là hơi.
  incidents: [
    {
      hangMuc: 'Cúc áo sơ mi trắng công sở bị sứt nhẹ khi là hơi mẻ khách gửi buổi trưa nắng nóng',
      nguyenNhan: 'Bàn là hơi nhiệt cao chạm cạnh cúc nhựa khi xử lý vội đầu ca chiều 21/05',
      soTien: 60000,
      trangThai: 'Đã bồi thường',
    },
  ],

  // Chi phí vận hành tháng 05/2026: mặt bằng 8.5tr, điện ~3.7tr (nắng nóng đầu hè, điều hòa
  // phòng chờ và máy sấy chạy vừa phải), nước ~1.5tr, bảo trì máy 850k, marketing 700k,
  // internet/phần mềm 550k.
  expenses: [
    {
      ngay: 5,
      nhom: 'Mặt bằng',
      ten: 'Thuê mặt bằng cửa hàng số 28 Lê Lợi, TP. Huế tháng 05/2026',
      soTien: 8500000,
      pttt: 'Chuyển khoản',
      chungTu: 'MB-202605',
      ghiChu: 'Thanh toán đầu tháng theo hợp đồng thuê mặt bằng kỳ 05/2026',
    },
    {
      ngay: 20,
      nhom: 'Điện',
      ten: 'Tiền điện 3 pha tháng 05/2026 — nắng nóng đầu hè, điều hòa phòng chờ và máy sấy chạy vừa phải',
      soTien: 3700000,
      pttt: 'Chuyển khoản',
      chungTu: 'EVN-202605',
      ghiChu: 'Nhiệt độ ngoài trời cao, điều hòa phòng chờ chạy thường xuyên hơn',
    },
    {
      ngay: 20,
      nhom: 'Nước',
      ten: 'Tiền nước tháng 05/2026',
      soTien: 1500000,
      pttt: 'Chuyển khoản',
      chungTu: 'NCT-202605',
      ghiChu: 'Tăng nhẹ theo sản lượng giặt áo quần thường và đơn lô chăn ga B2B',
    },
    {
      ngay: 11,
      nhom: 'Bảo trì máy',
      ten: 'Bảo trì định kỳ máy giặt công nghiệp và máy sấy tháng 05/2026',
      soTien: 850000,
      pttt: 'Chuyển khoản',
      chungTu: 'BT-202605',
      ghiChu: 'Vệ sinh lồng máy, kiểm tra gioăng và bộ phận gia nhiệt trước cao điểm đầu hè',
    },
    {
      ngay: 8,
      nhom: 'Marketing',
      ten: 'Chiến dịch marketing đầu hè cho giặt áo quần thường và là hơi công sở tại TP. Huế',
      soTien: 700000,
      pttt: 'Chuyển khoản',
      chungTu: 'MKT-202605',
      ghiChu: 'Tờ rơi tại tòa nhà văn phòng và bài đăng Cổng Khách hàng /portal chương trình đầu hè',
    },
    {
      ngay: 22,
      nhom: 'Khác',
      ten: 'Cước Internet và phần mềm quản lý EVO Laundry tháng 05/2026',
      soTien: 550000,
      pttt: 'Chuyển khoản',
      chungTu: 'WEBPOS-202605',
      ghiChu: 'Duy trì POS quầy, Cổng Khách hàng /portal và kết nối đối soát B2B',
    },
  ],
});
