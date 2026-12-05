const TSQL_ERROR_MESSAGES = {
  50010: 'Không thể hủy hoặc hoàn tác phiếu nhập vật tư đã được duyệt nhập kho.',
  50011: 'Không thể duyệt phiếu nhập vật tư chưa có chi tiết mặt hàng.',
  50020: 'Số lượng tồn kho vật tư hiện tại không đủ để khấu trừ sử dụng.',
  50030: 'Mức tiền bồi thường vượt quá quy định tối đa 10 lần tổng phí dịch vụ của đơn giặt sấy.',
  50040: 'Không thể thay đổi trạng thái ca làm việc đã đối soát.',
  50041: 'Không thể mở lại ca đã chốt trực tiếp. Vui lòng sử dụng chức năng Mở lại ca của Chủ tiệm.',
  50042: 'Không thể chỉnh sửa số tiền của ca làm việc đã đối soát.',
  50043: 'Hệ thống chỉ cho phép duy nhất 1 ca làm việc ở trạng thái Đang mở ca tại một thời điểm.',
  50100: 'Danh sách dịch vụ gửi vào không đúng định dạng JSON.',
  50101: 'Dịch vụ tính theo Chiếc (Là hơi) bắt buộc phải nhập số lượng cụ thể ngay khi nhận đồ.',
  50102: 'Đơn giặt sấy phải có ít nhất một dịch vụ đang áp dụng.',
  50110: 'Khối lượng/số lượng cập nhật sau giặt phải lớn hơn 0.',
  50111: 'Không thể sửa khối lượng của đơn giặt đã hoàn tất thanh toán.',
  50112: 'Không tìm thấy dòng dịch vụ tương ứng trong đơn giặt.',
  50120: 'Không tìm thấy đơn giặt sấy.',
  50121: 'Vui lòng cập nhật đầy đủ khối lượng cân sau giặt cho tất cả dịch vụ trước khi chờ trả/trả đồ.',
  50122: 'Cửa hàng không áp dụng ghi nợ. Vui lòng thu tiền đơn giặt trước khi xác nhận Đã trả hàng.',
  50123: 'Đơn giặt đã hủy, không thể chuyển sang trạng thái khác.',
  50124: 'Không thể hủy đơn giặt đã thanh toán hoặc đã trả hàng.',
  50130: 'Đơn giặt này đã được thanh toán trước đó. Không thu tiền lần hai!',
  50131: 'Chưa thể thanh toán vì còn dịch vụ tính theo Kg chưa cập nhật cân nặng sau giặt.',
  50132: 'Ca làm việc không mở trong hôm nay hoặc đã chốt ca, không thể ghi nhận phiếu thu vào ca này.',
  50133: 'Chỉ nhân viên trực ca hoặc Chủ tiệm mới được ghi nhận thanh toán vào ca làm việc này.',
  50134: 'Không thể thanh toán đơn giặt đã bị hủy.',
  50135: 'Phương thức thanh toán không hợp lệ (chỉ chấp nhận Tiền mặt hoặc Chuyển khoản).',
  50136: 'Chỉ quy COD cho đơn đã ở trạng thái Chờ trả hàng/Đã trả hàng.',
  50137: 'Chỉ quy COD cho lượt Giao trả tận nơi đã giao thành công.',
  50138: 'Bạn không có quyền thao tác hoặc phân công lượt giao nhận này.',
  50139: 'Trạng thái chuyển đổi của lượt giao nhận không hợp lệ.',
  50140: 'Không tìm thấy mã đơn giặt sấy để liên kết giao nhận.',
  50141: 'Không tìm thấy yêu cầu giao nhận cần cập nhật.',
  50142: 'Không thể tạo yêu cầu giao nhận cho đơn giặt đã hủy.',
  50144: 'Đơn giặt đã thanh toán, không thể phát sinh thêm phí giao nhận vào đơn này.',
  50145: 'Chỉ có thể quy tiền thu hộ COD vào ca sau khi shipper đã xác nhận Giao thành công.',
  50146: 'Yêu cầu giao nhận này không có khoản tiền thu hộ COD cần quy vào ca.',
  50147: 'Số tiền thu hộ COD trên phiếu giao không khớp với tổng thanh toán hiện tại của đơn giặt.',
  50148: 'Đơn đã được shipper thu hộ COD. Vui lòng dùng chức năng Quy tiền thu hộ vào ca thay vì thu tiền tại quầy.',
  50149: 'Đơn giặt này đã có một lượt giao nhận giữ khoản thu hộ COD. Không thể tạo thêm lượt thu hộ thứ hai.',
  50150: 'Không tìm thấy mã ca làm việc cần chốt.',
  50151: 'Ca làm việc này trong ngày hôm nay đã được chốt trước đó.',
  50152: 'Chỉ Chủ tiệm mới có quyền đối soát hoặc mở lại ca làm việc.',
  50153: 'Thao tác không hợp lệ với trạng thái ca làm việc hiện tại.',
  50154: 'Mã ca làm việc tiêu chuẩn không tồn tại.',
  50155: 'Nhân viên không tồn tại hoặc đã nghỉ/khóa.',
  50156: 'Ca làm việc đã được chốt hoặc đã đối soát, không thể chốt lại.',
  50158: 'Chỉ nhân viên trực ca hoặc Chủ tiệm mới được chốt ca làm việc này.',
  50159: 'Số tiền thực nhận có chênh lệch so với sổ quỹ. Vui lòng nhập lý do chênh lệch trước khi chốt ca.',
  50160: 'Chỉ Chủ tiệm mới có quyền phê duyệt phiếu nhập kho vật tư.',
  50161: 'Phiếu nhập không tồn tại hoặc đã được xử lý trước đó.',
  50162: 'Danh sách chi tiết nhập vật tư không đúng định dạng JSON.',
  50163: 'Không tìm thấy mã nhà cung cấp.',
  50164: 'Phiếu nhập vật tư phải có ít nhất một mặt hàng hợp lệ.',
  50165: 'Chỉ Chủ tiệm mới có quyền hủy phiếu nhập kho vật tư.',
  50166: 'Phiếu nhập không tồn tại hoặc đã được xử lý trước đó.',
  50167: 'Số lượng vật tư xuất dùng phải lớn hơn 0.',
  50168: 'Không tìm thấy mã vật tư cần xuất dùng.',
  50170: 'Chỉ Chủ tiệm mới có quyền điều chỉnh bảng giá niêm yết.',
  50171: 'Không tìm thấy mã dịch vụ cần cập nhật.',
  50180: 'Không tìm thấy đơn giặt sấy liên quan đến sự cố.',
  50181: 'Chỉ Chủ tiệm mới có quyền xử lý hồ sơ sự cố bồi thường.',
  50182: 'Trạng thái xử lý sự cố không hợp lệ (chỉ chấp nhận Đã đền bù hoặc Từ chối).',
  50183: 'Không tìm thấy hồ sơ sự cố đang Chờ duyệt.',
  50190: 'Chỉ Chủ tiệm mới có quyền thêm dịch vụ mới.',
  50192: 'Chỉ Chủ tiệm mới có quyền thay đổi trạng thái áp dụng dịch vụ.',
  50193: 'Không tìm thấy mã dịch vụ cần cập nhật.',
  50194: 'Chỉ Chủ tiệm mới có quyền thêm vật tư tiêu hao mới.',
  50195: 'Nhân viên không tồn tại hoặc không có quyền thêm nhà cung cấp.',
  50196: 'Chỉ Chủ tiệm mới có quyền thêm nhân viên mới.',
  50197: 'Chỉ Chủ tiệm mới có quyền thay đổi trạng thái làm việc của nhân viên.',
  50198: 'Không thể tự khóa tài khoản Chủ tiệm đang thao tác.',
  50199: 'Không tìm thấy mã nhân viên cần cập nhật.',
  50250: 'Số điện thoại này đã tồn tại trên hệ thống khách hàng.',
  50251: 'Không tìm thấy mã khách hàng cần cập nhật.',
  50261: 'Mã ca làm việc truyền vào không khớp với ca đang mở hiện tại.',
  50262: 'Thời điểm hiện tại nằm ngoài khung giờ của ca đã chọn. Vui lòng xác nhận nếu bạn chắc chắn muốn mở ca này.',
  50263: 'Vui lòng nhập lý do mở lại ca đã chốt.',
  50264: 'Chỉ cho phép mở lại ca đã chốt trong vòng 7 ngày gần nhất.',
};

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

export function cleanSqlErrorMessage(message, errNum = null) {
  if (errNum !== null && TSQL_ERROR_MESSAGES[errNum]) {
    return TSQL_ERROR_MESSAGES[errNum];
  }
  if (!message) return 'Lỗi xử lý cơ sở dữ liệu.';
  const cleaned = String(message)
    .replace(/^\[Microsoft\]\[ODBC Driver \d+ for SQL Server\]\[SQL Server\]/i, '')
    .trim();

  if (/[\u0000-\u001f\ufffd]/.test(cleaned)) {
    if (errNum === 2627 || errNum === 2601) {
      return 'Dữ liệu bị trùng lặp (mã, số điện thoại, CCCD hoặc tên đăng nhập đã tồn tại).';
    }
    if (errNum === 547) {
      return 'Dữ liệu vi phạm ràng buộc kiểm tra hoặc khóa ngoại trong CSDL.';
    }
  }
  return cleaned;
}

export function handleControllerError(err, res, next) {
  const errNum = extractSqlErrorNumber(err);
  if (errNum !== null && errNum >= 50000) {
    return res.status(400).json({
      success: false,
      message: cleanSqlErrorMessage(err.message, errNum),
    });
  }
  if (errNum === 547 || errNum === 2627 || errNum === 2601) {
    return res.status(400).json({
      success: false,
      message: cleanSqlErrorMessage(err.message, errNum),
    });
  }
  return next(err);
}

export function errorHandler(err, req, res, _next) {
  const errNum = extractSqlErrorNumber(err);
  if (errNum !== null && errNum >= 50000) {
    return res.status(400).json({
      success: false,
      message: cleanSqlErrorMessage(err.message, errNum),
    });
  }

  console.error('[API Error]', err);
  const status = err.statusCode || err.status || 500;
  return res.status(status).json({
    success: false,
    message: err.message || 'Lỗi máy chủ nội bộ.',
  });
}
