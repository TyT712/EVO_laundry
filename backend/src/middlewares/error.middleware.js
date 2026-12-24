const TSQL_ERROR_MESSAGES = {
  50010: 'Không thể hủy hoặc hoàn tác phiếu nhập vật tư đã được duyệt nhập kho.',
  50011: 'Phiếu nhập vật tư phải có ít nhất một mặt hàng hợp lệ.',
  50012: 'Không thể thêm, sửa hoặc xóa chi tiết của phiếu nhập vật tư đã duyệt hoặc đã hủy.',
  50020: 'Số lượng tồn kho vật tư hiện tại không đủ để khấu trừ sử dụng.',
  50030: 'Tổng mức tiền bồi thường tích lũy của đơn vượt quá quy định tối đa 10 lần tổng phí dịch vụ.',
  50031: 'Đơn giặt chưa cân đủ khối lượng dịch vụ nên chưa thể lập hoặc duyệt bồi thường.',
  50040: 'Không thể thay đổi trạng thái ca làm việc đã đối soát.',
  50041: 'Không thể mở lại ca đã chốt trực tiếp. Vui lòng sử dụng chức năng Mở lại ca của Chủ tiệm.',
  50042: 'Không thể chỉnh sửa số tiền của ca làm việc đã đối soát.',
  50043: 'Đang có một ca làm việc khác ở trạng thái Đang mở. Vui lòng chốt ca cũ trước khi mở ca mới.',
  50100: 'Dữ liệu đơn giặt hoặc danh sách dịch vụ JSON không hợp lệ.',
  50101: 'Dịch vụ tính theo Chiếc (Là hơi) bắt buộc nhập số nguyên dương >= 1 ngay khi nhận đồ.',
  50102: 'Đơn giặt sấy phải có ít nhất một dịch vụ đang áp dụng.',
  50103: 'Danh sách dịch vụ chứa mã dịch vụ bị trùng lặp trong cùng một đơn.',
  50104: 'Dịch vụ không tồn tại hoặc đã ngừng áp dụng.',
  50105: 'Mã đơn giặt sấy đã tồn tại trên hệ thống.',
  50106: 'Số lượng dịch vụ phải lớn hơn hoặc bằng 0.',
  50107: 'Thông tin yêu cầu giao nhận không hợp lệ.',
  50109: 'Họ tên khách hàng là bắt buộc (kể cả khách vãng lai không cung cấp SĐT).',
  50110: 'Khối lượng cân sau giặt phải lớn hơn 0.',
  50111: 'Không thể sửa khối lượng của đơn giặt đã thanh toán.',
  50112: 'Không tìm thấy dòng dịch vụ tương ứng trong đơn giặt.',
  50113: 'Không thể sửa khối lượng của đơn giặt đã hủy hoặc đã trả hàng.',
  50114: 'Đơn đã được shipper giao thành công, không thể sửa cân nặng làm lệch khoản COD.',
  50115: 'Chức năng cập nhật cân nặng sau giặt chỉ áp dụng cho dịch vụ tính theo Kg.',
  50116: 'Không thể giảm khối lượng vì sẽ làm tổng tiền bồi thường vượt quá trần 10 lần phí dịch vụ.',
  50120: 'Không tìm thấy đơn giặt sấy.',
  50121: 'Vui lòng cập nhật đầy đủ khối lượng cân sau giặt cho tất cả dịch vụ trước khi chờ trả hoặc trả đồ.',
  50122: 'Cửa hàng không áp dụng ghi nợ với khách lẻ. Vui lòng thu tiền trước khi trả đồ.',
  50123: 'Đơn giặt đã hủy, không thể chuyển sang trạng thái khác.',
  50124: 'Không thể hủy đơn giặt đã thanh toán, đã chốt bảng kê B2B hoặc đã trả hàng.',
  50125: 'Chuyển đổi trạng thái đơn giặt không hợp lệ (không thể đi lùi hoặc thay đổi đơn đã trả hàng).',
  50126: 'Không thể hủy đơn giặt đã được shipper giao thành công.',
  50127: 'Đơn giặt này đã được xử lý thanh lý đồ tồn, không thể thao tác thêm.',
  50130: 'Đơn giặt này đã được thanh toán trước đó.',
  50131: 'Chưa thể thanh toán vì còn dòng dịch vụ Kg chưa cân khối lượng sau giặt.',
  50132: 'Ca làm việc không tồn tại hoặc không ở trạng thái Đang mở.',
  50133: 'Chỉ nhân viên đang trực ca hoặc Chủ tiệm mới được thực hiện thao tác này.',
  50134: 'Không thể thanh toán đơn giặt đã bị hủy.',
  50135: 'Phương thức thanh toán chỉ chấp nhận Tiền mặt hoặc Chuyển khoản.',
  50141: 'Không thể tạo yêu cầu giao nhận cho đơn đã hủy.',
  50143: 'Chỉ lượt Giao trả tận nơi mới được bật thu hộ COD.',
  50148: 'Đơn đã được shipper thu hộ COD. Vui lòng dùng chức năng Quy tiền thu hộ vào ca.',
  50155: 'Nhân viên không tồn tại, không có quyền hoặc đã ngừng làm việc.',
  50156: 'Không thể tự khóa hoặc cho nghỉ tài khoản Chủ tiệm đang thao tác.',
  50160: 'Chỉ Chủ tiệm đang làm việc mới có quyền thực hiện thao tác quản trị này.',
  50161: 'Không tìm thấy ca làm việc.',
  50162: 'Số tiền thực kiểm đếm trong két phải lớn hơn hoặc bằng 0.',
  50163: 'Chỉ có thể chốt ca đang ở trạng thái Đang mở.',
  50164: 'Thao tác không hợp lệ với trạng thái ca làm việc hiện tại.',
  50165: 'Mã khung ca làm việc không tồn tại.',
  50166: 'Số tiền mặt đầu ca phải lớn hơn hoặc bằng 0.',
  50167: 'Loại thao tác két tiền mặt không hợp lệ.',
  50168: 'Số tiền và số dư két tiền mặt phải lớn hơn hoặc bằng 0.',
  50169: 'Vui lòng nhập lý do cập nhật két tiền mặt.',
  50170: 'Không tìm thấy yêu cầu giao nhận.',
  50171: 'Shipper chỉ được cập nhật trạng thái cho lượt giao nhận được phân công cho chính mình.',
  50172: 'Đơn đã có lượt cùng loại hoặc lượt giao nhận không còn khả dụng.',
  50282: 'Lô thanh lý không còn đang bán.',
  50173: 'Lượt giao nhận đã kết thúc, không thể thay đổi trạng thái.',
  50174: 'Shipper phân công không hợp lệ hoặc đã ngừng làm việc.',
  50175: 'Chỉ quy tiền thu hộ cho lượt đã Giao thành công và có số tiền COD > 0.',
  50180: 'Trạng thái xử lý sự cố không hợp lệ.',
  50181: 'Không tìm thấy hồ sơ sự cố bồi thường.',
  50185: 'Danh sách chi tiết nhập vật tư không đúng định dạng JSON.',
  50186: 'Không tìm thấy phiếu nhập vật tư.',
  50187: 'Phiếu nhập không còn ở trạng thái Chờ duyệt.',
  50190: 'Số điện thoại khách hàng đã tồn tại trên hệ thống.',
  50191: 'Không tìm thấy khách hàng cần cập nhật.',
  50270: 'Chỉ ghi nhận liên hệ quá hạn cho đơn tồn chưa trả hàng và chưa hủy.',
  50271: 'Chỉ gia hạn lưu kho cho đơn tồn chưa trả hàng.',
  50272: 'Ngày hết hạn gia hạn (DenNgay) phải lớn hơn ngày bắt đầu (TuNgay).',
  50273: 'Không tìm thấy phiếu gia hạn lưu kho.',
  50274: 'Phiếu gia hạn lưu kho này không còn ở trạng thái Chờ thanh toán.',
  50280: 'Chỉ Chủ tiệm mới có quyền lập và chốt xử lý thanh lý đồ tồn.',
  50281: 'Chỉ được xử lý đồ tồn khi đơn đã quá 365 ngày, hết hạn gia hạn lưu kho và có tối thiểu 3 lần liên hệ ở 3 ngày khác nhau trong NHATKYTHAOTAC (hoặc khách xác nhận bỏ đồ).',
  50302: 'Số điểm tích lũy hiện có của khách hàng không đủ để sử dụng.',
  50303: 'Số tiền quy đổi từ điểm vượt quá giá trị cần thanh toán của đơn giặt.',
  50304: 'Số điểm sử dụng phải là bội số không âm của 100 (100 điểm = 1.000đ).',
  50305: 'Khách vãng lai (không có SĐT) hoặc khách B2B không được sử dụng điểm tích lũy.',
  50306: 'Đơn doanh nghiệp B2B áp dụng chiết khấu hợp đồng, không cộng dồn mã giảm giá lẻ hoặc điểm tích lũy.',
  50310: 'Không tìm thấy yêu cầu đặt lịch online.',
  50311: 'Yêu cầu đặt lịch này đã được xử lý trước đó.',
  50312: 'Trạng thái xác nhận đặt lịch chỉ nhận Đã xác nhận hoặc Đã hủy.',
  50313: 'Khi xác nhận đặt lịch cần truyền mã đơn mới và danh sách dịch vụ khởi tạo.',
  50315: 'Chỉ có thể đánh giá đơn giặt đã thanh toán hoặc đã trả hàng.',
  50316: 'Đơn giặt này đã được đánh giá trước đó.',
  50320: 'Không thể áp dụng hoặc gỡ mã khuyến mãi cho đơn đã thanh toán hoặc đã hủy.',
  50321: 'Vui lòng cân đầy đủ khối lượng các dòng dịch vụ trước khi áp mã khuyến mãi.',
  50322: 'Mã khuyến mãi không tồn tại.',
  50323: 'Chương trình khuyến mãi này hiện không còn áp dụng.',
  50324: 'Mã khuyến mãi không nằm trong thời gian hiệu lực.',
  50325: 'Đơn giặt không nằm trong khung giờ thấp điểm áp dụng mã khuyến mãi.',
  50326: 'Mã khuyến mãi đã hết lượt sử dụng.',
  50327: 'Tổng tiền dịch vụ của đơn chưa đạt mức tối thiểu để áp dụng mã khuyến mãi.',
  50330: 'Hợp đồng B2B chỉ được ký với khách hàng có phân loại Doanh nghiệp B2B.',
  50331: 'Không tìm thấy hợp đồng B2B.',
  50332: 'Tổng công nợ của đối tác B2B vượt quá hạn mức cho phép. Cần thanh toán bảng kê cũ hoặc Chủ tiệm duyệt vượt hạn mức.',
  50333: 'Hợp đồng B2B không còn hiệu lực để lập đơn mới.',
  50334: 'Không có đơn giặt B2B đủ điều kiện (đã cân đủ Kg, chưa lên bảng kê) trong kỳ đối soát này.',
  50335: 'Đơn thuộc hợp đồng B2B được tất toán qua Bảng kê công nợ B2B, không thu lẻ tại quầy.',
  50336: 'Không tìm thấy bảng kê công nợ B2B.',
  50337: 'Bảng kê công nợ B2B này đã được tất toán trước đó.',
  50350: 'Không tìm thấy khoản chi phí vận hành cần xóa.',
  50360: 'Nhân viên đã chấm công hoặc mở ca cho khung ca này trong ngày hôm nay rồi.',
  50361: 'Ca giữ két tiền mặt cần được kết thúc bằng chức năng Chốt và bàn giao ca.',
  50362: 'Chỉ chính nhân viên hoặc Chủ tiệm mới được chấm công ra ca.',
  50363: 'Ca làm việc này đã được chấm công ra ca trước đó.',
  50370: 'Tháng hoặc năm kỳ lương không hợp lệ.',
  50371: 'Khoản thưởng thêm và phạt thêm phải là số không âm.',
  50372: 'Nhân viên này đã được chi trả lương cho tháng đã chọn (trùng mã chứng từ LUONG-YYYYMM-MaNV).',
  50373: 'Không tìm thấy dữ liệu lương của nhân viên trong tháng này (hoặc nhân sự là Chủ tiệm).',
  50374: 'Số tiền thực chi lương phải lớn hơn 0.',
  50970: 'Không được sửa đơn giá hoặc giá sàn lịch sử của dòng đơn giặt.',
  50971: 'Khách hàng hoặc trạng thái ghi nợ không khớp hợp đồng B2B.',
  50972: 'Phải gắn hợp đồng B2B trước khi lập chi tiết đơn giặt và không được đổi sau khi đã ghi nợ.',
  50973: 'Đơn giặt và bảng kê công nợ phải thuộc cùng một hợp đồng B2B.',
  50974: 'Không được sửa hoặc xóa liên kết đơn đã chốt vào bảng kê công nợ B2B.',
  50975: 'Không được hoàn tác hoặc thay đổi số tiền của bảng kê công nợ B2B đã thanh toán.',
  50977: 'Không được đổi nhóm hoặc đơn vị tính của dịch vụ đã có đơn lịch sử.',
  50978: 'Không được thay đổi chi tiết đơn đã chốt bảng kê B2B.',
};

const FORBIDDEN_SQL_CODES = new Set([50133, 50160, 50171, 50280, 50362]);

const NOT_FOUND_SQL_CODES = new Set([
  50112, 50120, 50161, 50165, 50170, 50181, 50186, 50191,
  50273, 50310, 50322, 50331, 50336, 50350, 50373,
]);

const CONFLICT_SQL_CODES = new Set([
  2627, 2601,
  50010, 50012, 50040, 50041, 50042, 50043,
  50105, 50111, 50113, 50114, 50116,
  50123, 50124, 50125, 50126, 50127,
  50130, 50132, 50134, 50141, 50148,
  50282, 50156, 50163, 50164, 50172, 50173, 50187, 50190,
  50274, 50281,
  50305, 50306, 50311, 50315, 50316, 50320, 50326,
  50332, 50333, 50335, 50337, 50360, 50361, 50363, 50372,
  50970, 50971, 50972, 50973, 50974, 50975, 50977, 50978,
]);

export function extractSqlErrorNumber(err) {
  if (typeof err?.number === 'number') return err.number;
  if (typeof err?.originalError?.info?.number === 'number') {
    return err.originalError.info.number;
  }
  if (typeof err?.originalError?.number === 'number') {
    return err.originalError.number;
  }
  if (Array.isArray(err?.precedingErrors) && err.precedingErrors.length > 0) {
    const first = err.precedingErrors[0];
    if (typeof first?.number === 'number') return first.number;
  }
  return null;
}

export function getSqlHttpStatus(errNum) {
  if (FORBIDDEN_SQL_CODES.has(errNum)) return 403;
  if (NOT_FOUND_SQL_CODES.has(errNum)) return 404;
  if (CONFLICT_SQL_CODES.has(errNum)) return 409;
  return 400;
}

export function getSqlErrorCode(errNum) {
  if (errNum === 2627 || errNum === 2601) return 'DUPLICATE_KEY';
  if (errNum === 547) return 'CONSTRAINT_VIOLATION';
  if (errNum !== null && errNum >= 50000) return `SQL_${errNum}`;
  return 'DATABASE_ERROR';
}

export function cleanSqlErrorMessage(message, errNum = null) {
  if (errNum !== null && TSQL_ERROR_MESSAGES[errNum]) {
    return TSQL_ERROR_MESSAGES[errNum];
  }
  if (!message) return 'Lỗi xử lý cơ sở dữ liệu.';
  const cleaned = String(message)
    .replace(/^\[Microsoft\]\[ODBC Driver \d+ for SQL Server\]\[SQL Server\]/i, '')
    .trim();

  if (errNum === 2627 || errNum === 2601) {
    return 'Dữ liệu bị trùng lặp (mã, số điện thoại, CCCD, chứng từ hoặc tên đăng nhập đã tồn tại).';
  }
  if (errNum === 547) {
    return 'Dữ liệu vi phạm ràng buộc kiểm tra hoặc khóa ngoại trong CSDL.';
  }
  if (/[\u0000-\u001f\ufffd]/.test(cleaned)) {
    return 'Lỗi xử lý dữ liệu nghiệp vụ trong CSDL.';
  }
  return cleaned;
}

export function handleControllerError(err, res, next) {
  const errNum = extractSqlErrorNumber(err);
  if (errNum !== null && (errNum >= 50000 || errNum === 547 || errNum === 2627 || errNum === 2601)) {
    const status = getSqlHttpStatus(errNum);
    return res.status(status).json({
      success: false,
      code: getSqlErrorCode(errNum),
      message: cleanSqlErrorMessage(err.message, errNum),
    });
  }
  return next(err);
}

export function errorHandler(err, req, res, _next) {
  const errNum = extractSqlErrorNumber(err);
  if (errNum !== null && (errNum >= 50000 || errNum === 547 || errNum === 2627 || errNum === 2601)) {
    const status = getSqlHttpStatus(errNum);
    return res.status(status).json({
      success: false,
      code: getSqlErrorCode(errNum),
      message: cleanSqlErrorMessage(err.message, errNum),
    });
  }

  console.error('[API Error]', err);
  const status = err.statusCode || err.status || 500;
  const isClientError = status >= 400 && status < 500;
  return res.status(status).json({
    success: false,
    code: err.code || (isClientError ? 'BAD_REQUEST' : 'INTERNAL_SERVER_ERROR'),
    message: isClientError
      ? err.message || 'Yêu cầu không hợp lệ.'
      : 'Lỗi máy chủ nội bộ. Vui lòng thử lại sau.',
  });
}
