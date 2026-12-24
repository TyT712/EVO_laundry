import { emitMonthSql } from '../lib/month_builder.mjs';

emitMonthSql({
  year: 2026,
  month: 12,
  startDay: 1,
  endDay: 23,
  seed: 20261212,
  closeB2BStatements: false,

  // Tháng 12/2026 TP. Huế (01–23/12, chừa 24/12 cho module neo 99):
  // Mùa Noel & cuối năm lạnh ẩm, mưa phùn hai đợt 3–6 và 14–17/12 khiến đồ phơi mãi không khô.
  // Nhu cầu giặt sấy áo khoác, vest, chăn bông dày và sấy nhanh tăng cao; tuần 19–23/12 khách
  // dọn dẹp đón Noel, tiệc cuối năm và du khách tới Huế nghỉ lễ nên đặt giao nhận tận nơi rất nhiều.
  // B2B chưa chốt bảng kê (closeB2BStatements: false) để các đơn lô tháng 12 còn treo công nợ sang kỳ sau.
  theme: 'TP. Huế mùa Noel và cuối năm lạnh ẩm tháng 12/2026 với mưa phùn 3–6 và 14–17/12, cao điểm dọn dẹp đón Noel 19–23/12, nhu cầu giặt sấy áo khoác, vest và chăn bông dày rất cao',
  rainyDays: [3, 4, 5, 6, 14, 15, 16, 17],
  peakDays: [19, 20, 21, 22, 23],

  // Lượng đơn tháng 12 (01–23/12): ngày thường 8–14 đơn, cuối tuần 14–18 đơn;
  // các ngày mưa lạnh ẩm hoặc cao điểm Noel chuẩn bị tiệc cuối năm bật lên khoảng 13–23 đơn/ngày.
  volume: {
    tueWed: [14, 18],
    midWeek: [17, 22],
    weekend: [22, 29],
  },

  // Lạnh ẩm cuối năm + Noel: sấy chăn bông dày, giặt sấy chăn ga, sấy nhanh <4H và giặt sấy áo quần
  // tăng mạnh; là hơi vest/áo khoác/quần tây phục vụ tiệc cuối năm và lễ nhà thờ rất đắt khách;
  // quần short gần như không còn nhu cầu vì trời rét.
  serviceBias: {
    DV_AQ_GIAT: 1.05,
    DV_AQ_SAY: 1.85,
    DV_AQ_GS: 1.75,
    DV_AQ_NHANH: 1.9,
    DV_CG_GIAT: 1.2,
    DV_CG_SAY: 1.95,
    DV_CG_GS_MONG: 1.85,
    DV_CG_GS_DAY: 2.1,
    DV_CG_NHANH: 1.75,
    DV_LH_SOMI: 1.2,
    DV_LH_QUAN: 1.25,
    DV_LH_VEST: 1.35,
    DV_LH_PHONG: 1.15,
    DV_LH_SHORT: 0.55,
  },

  // Cuối năm là cao điểm du lịch Huế và tiệc tất niên: khách sạn, nhà hàng, spa tăng lượng đồ lô
  // để kịp đón khách Noel – Tết Dương lịch, đồng thời chưa chốt bảng kê tháng 12.
  b2bMultiplier: 1.35,

  // 10 nhận xét tiếng Việt tự nhiên của khách Huế đúng bối cảnh tháng 12/2026 (mưa lạnh, Noel).
  reviewTemplates: [
    'Mưa phùn 3–6/12 làm áo khoác dạ của tôi ẩm cả tuần, giặt sấy ở tiệm xong khô thơm, mặc đi lễ Noel chiều 20/12 ai cũng khen phẳng.',
    'Chăn bông dày nhà ở đường Hùng Vương bị hơi lạnh cuối năm, đặt Giặt & Sấy chăn ga dày 14/12 nhận lại mềm tơi, không còn mùi ẩm.',
    'Sáng 19/12 trời rét căm, tôi cần bộ vest kịp tiệc tất niên công ty nên chọn Giặt Sấy NHANH < 4H, chưa đầy 3 tiếng đã nhận đồ phẳng phiu.',
    'Đặt lấy đồ tận nơi trên /portal lúc mưa phùn chiều 16/12, shipper mặc áo mưa tới đúng hẹn, túi buộc kín không rỉ nước ra sàn nhà.',
    'Đồ giường khu trọ sinh viên đường Phan Chu Trinh ẩm mốc vì phơi trong nhà mấy ngày mưa 14–17/12, giặt sấy khử mùi xong thơm tho hẳn.',
    'Gửi bộ áo dài và áo khoác cho cả nhà ở đường Nguyễn Huệ ngày 21/12 để chuẩn bị đi lễ Noel, nhân viên là hơi tỉ mỉ từng nếp gấp.',
    'Chăn lông cừu phòng ngủ khu An Cựu City lâu ngày hút ẩm mùa đông, giặt sấy xong bông xốp thơm, tối đắp ấm ngay trong đêm rét.',
    'Khách sạn bên Đống Đa gửi đơn lô khăn quấn và ga trải giường đón khách Noel, shipper giao trả đều mỗi ngày, chưa tới hạn chốt bảng kê tháng 12.',
    'Áo nỉ, quần jogger và tất của hai bé bị ướt mưa ngày 5/12, tiệm giặt sấy khô ráo rồi gấp gọn theo từng bộ cho vào túi giấy cẩn thận.',
    'Bộ sơ mi trắng bị mưa phùn hắt ướt trên đường Lê Lợi tối 22/12, giặt sấy nhanh cộng là hơi sơ mi xong hôm sau mặc dự tiệc cuối năm rất chỉn chu.',
  ],

  // 3 góp ý 3 sao thực tế trong tháng 12/2026.
  threeStarComments: [
    'Đồ sấy khô thơm ổn nhưng chiều 20/12 cao điểm Noel khách gửi chăn dày nhiều nên tôi nhận đồ trễ hơn hẹn khoảng 20 phút.',
    'Chất lượng giặt tốt, chỉ mong tiệm nhắn Zalo sớm hơn lúc đồ xong vì tối 15/12 mưa lạnh tôi ra quầy chờ khá lâu.',
    'Shipper giao trả chậm 15 phút tối 22/12 do kẹt xe đoạn Bà Triệu giờ tan tầm cận Noel, còn quần áo thì sạch thơm như mong đợi.',
  ],

  reviewTags: [
    'Sấy khô ngày mưa lạnh',
    'Chăn bông thơm tơi',
    'Sấy nhanh dưới 4 giờ',
    'Áo khoác vest thơm phẳng',
    'Shipper Noel đúng hẹn',
    'Khử mùi ẩm mùa đông',
  ],

  // 10 ghi chú đơn hàng B2C tháng 12/2026: lạnh ẩm, áo khoác/vest Noel, chăn dày, đồ lễ.
  orderNotes: [
    'Áo khoác dạ than bị ướt mưa phùn 3–6/12, nhờ giặt sấy khô hẳn rồi là hơi nhẹ cho phẳng để mặc đi lễ Noel ngày 20/12',
    'Chăn bông dày phòng ngủ đường Bà Triệu ẩm lạnh mấy ngày, nhờ giặt sấy kỹ và thêm nước xả hương dịu nhẹ cho dễ ngủ',
    'Bộ vest công sở cần gấp sáng 19/12 đi tiệc tất niên, nhờ Giặt Sấy NHANH < 4H và là hơi phẳng ve áo cùng quần tây',
    'Áo dài trắng của mẹ và sơ mi của con ở đường Nguyễn Huệ cần sạch thơm trước lễ Noel, nhờ gấp riêng từng bộ và không dùng xả mùi gắt',
    'Chăn ga, vỏ gối và mền bông khu trọ đường Phan Chu Trinh bị hơi ẩm sau đợt mưa 14–17/12, nhờ sấy khô kỹ và gấp gọn theo bộ',
    'Áo nỉ, quần jogger cả nhà dính nước mưa ngày 5/12, nhờ giặt nước xả dịu nhẹ cho da em bé và sấy khô hẳn trước khi giao lại',
    'Áo phao lông vũ bị bắn bùn đất khi đi xe máy qua đường Lê Lợi chiều mưa 15/12, nhờ chà vết bùn trước rồi giặt sấy nhiệt vừa để không xẹp lông',
    'Rèm vải phòng khách và khăn trải bàn Noel hắt mưa mấy hôm, nhờ giặt sấy khô rồi giao lại trong ca chiều ngày 21/12 để kịp treo trang trí',
    'Áo len trắng và khăn quàng cổ của khách cần giặt riêng mẻ đồ sáng màu vì sợ lem màu, nhờ sấy lạnh và gấp hộp cẩn thận',
    'Đồng phục nhóm múa hát Noel của các cháu trường học khu Đống Đa bị ướt mưa trên đường về, nhờ giặt sấy nhanh trước buổi biểu diễn tối 23/12',
  ],

  // 6 ghi chú đặt lịch online qua Cổng Khách hàng /portal tháng 12/2026.
  bookingNotes: [
    'Đặt lấy áo khoác dạ và chăn bông dày ở đường Lê Lợi sáng 4/12 lúc trời mưa phùn lạnh, nhờ mang túi vải lớn vì chăn khá nặng',
    'Hẹn lấy bộ vest và sơ mi công sở chiều 18/12 ở đường Hùng Vương để kịp tiệc tất niên tối 19/12, nhờ shipper gọi trước 10 phút',
    'Đặt giao trả áo dài đã giặt sấy trước 8 giờ sáng 20/12 cho nhà ở đường Nguyễn Huệ để kịp đi lễ Noel cùng gia đình',
    'Hẹn lấy chăn lông cừu và áo nỉ phòng trọ đường Bà Triệu sáng 15/12, ghi chú gọi chuông cổng số 3 vì cổng khóa ngoài giờ hành chính',
    'Đặt lịch lấy rèm cửa và khăn trải bàn Noel khu An Cựu City chiều 21/12 lúc cao điểm dọn nhà đón Noel, nhờ shipper đem túi buộc kín',
    'Hẹn lấy đồng phục biểu diễn Noel của các cháu ở đường Phan Chu Trinh sáng 23/12, nhờ chia túi vải riêng và ghi rõ tên từng bộ',
  ],

  // 5 lý do giao thất bại thực tế ở Huế tháng 12/2026 (mưa phùn lạnh, kẹt xe cận Noel, cổng khóa).
  failReasons: [
    'Mưa phùn lạnh chiều 16/12 làm đường Phan Chu Trinh trơn ướt và kẹt xe cận Noel, shipper tới trễ quá khung hẹn, khách hẹn giao lại sau 30 phút',
    'Khách đi dự tiệc tất niên cơ quan chưa về tối 19/12, cổng nhà khóa ngoài giờ và điện thoại để im lặng, hẹn giao lại ca sáng hôm sau',
    'Hẻm đường Bà Triệu ngập nước mưa sáng 15/12, xe shipper không vào được, liên hệ khách hẹn giao lại đầu giờ chiều khi nước rút',
    'Khách đưa con nhỏ đi lễ Noel ở nhà thờ về muộn chiều 22/12, hẹn giao lại sau 19 giờ cùng ngày',
    'Cổng khu chung cư An Cựu City đóng chắn gió lạnh, bảo vệ không cho shipper vào, khách nhờ gửi lại quầy để tự lấy sáng 21/12',
  ],

  // Vật tư tiêu hao tháng 12 (01–23/12): sấy chăn bông dày, áo khoác và vest mùa Noel tăng cao,
  // cộng thêm đồ ẩm sau hai đợt mưa 3–6 và 14–17/12 nên bột giặt, nước xả, túi vải lớn, túi buộc kín,
  // túi giấy và móc treo được nhập dồi dào; nước tẩy dùng cho vết mốc ẩm mùa đông.
  inventoryImports: {
    VT001: 40,
    VT002: 35,
    VT003: 11,
    VT004: 38,
    VT005: 11,
    VT006: 19,
    VT007: 30,
  },

  // Riêng tháng 12 không thêm sự cố trong module này (sự cố SC20261201 đã được module neo 99 đảm nhiệm).
  incidents: [],

  // Chi phí vận hành tháng 12/2026: mặt bằng 8.5tr, điện 3 pha ~5.2tr do máy sấy chạy cao điểm
  // mưa lạnh 3–6, 14–17/12 và mùa Noel, nước ~1.6tr, bảo trì máy 1.3tr, marketing Noel 1.5tr,
  // internet/phần mềm 650k.
  expenses: [
    {
      ngay: 5,
      nhom: 'Mặt bằng',
      ten: 'Thuê mặt bằng cửa hàng số 28 Lê Lợi, TP. Huế tháng 12/2026',
      soTien: 8500000,
      pttt: 'Chuyển khoản',
      chungTu: 'MB-202612',
      ghiChu: 'Thanh toán đầu tháng theo hợp đồng thuê mặt bằng kỳ 12/2026',
    },
    {
      ngay: 20,
      nhom: 'Điện',
      ten: 'Tiền điện 3 pha tháng 12/2026 — máy sấy chạy cao điểm mưa lạnh 3–6, 14–17/12 và mùa Noel',
      soTien: 5200000,
      pttt: 'Chuyển khoản',
      chungTu: 'EVN-202612',
      ghiChu: 'Điện sấy tăng do nhu cầu sấy chăn bông dày, áo khoác, vest và sấy nhanh dưới 4H dịp cuối năm',
    },
    {
      ngay: 20,
      nhom: 'Nước',
      ten: 'Tiền nước tháng 12/2026',
      soTien: 1600000,
      pttt: 'Chuyển khoản',
      chungTu: 'NCT-202612',
      ghiChu: 'Sản lượng giặt áo khoác, chăn ga dày và đồ ẩm sau mưa phùn tháng 12 tăng so với tháng 11',
    },
    {
      ngay: 21,
      nhom: 'Bảo trì máy',
      ten: 'Bảo trì lồng sấy, vệ sinh lọc xơ và kiểm tra rong nhiệt máy sấy dịp cao điểm cuối năm 2026',
      soTien: 1300000,
      pttt: 'Chuyển khoản',
      chungTu: 'BT-202612',
      ghiChu: 'Vệ sinh ống xả bụi xơ, kiểm tra dây curoa và tra dầu trục sau các ngày sấy chăn dày mùa Noel',
    },
    {
      ngay: 10,
      nhom: 'Marketing',
      ten: 'Chiến dịch Noel 2026 tại TP. Huế — quảng bá gói giặt sấy áo khoác, vest và chăn bông dày',
      soTien: 1500000,
      pttt: 'Chuyển khoản',
      chungTu: 'MKT-202612',
      ghiChu: 'Trang trí quầy Noel, đăng bài cộng đồng cư dân Huế và đẩy mạnh đặt lịch giao nhận tận nơi qua /portal',
    },
    {
      ngay: 22,
      nhom: 'Khác',
      ten: 'Cước Internet và phần mềm quản lý EVO Laundry tháng 12/2026',
      soTien: 650000,
      pttt: 'Chuyển khoản',
      chungTu: 'WEBPOS-202612',
      ghiChu: 'Duy trì POS quầy, Cổng Khách hàng /portal, Zalo nhắc hẹn và kết nối đối soát bảng kê B2B',
    },
  ],
});
