const TSQL_ERROR_MESSAGES = {
  50010: 'Không thể hủy hoặc hoàn tác phiếu nhập vật tư đã được duyệt nhập kho.',
  50011: 'Không thể duyệt phiếu nhập vật tư chưa có chi tiết mặt hàng.',
  50012: 'Không thể thêm, sửa hoặc xóa chi tiết của phiếu nhập vật tư đã duyệt hoặc đã hủy.',
  50020: 'Số lượng tồn kho vật tư hiện tại không đủ để khấu trừ sử dụng.',
  50030: 'Tổng mức tiền bồi thường tích lũy của đơn vượt quá quy định tối đa 10 lần tổng phí dịch vụ.',
  50031: 'Đơn giặt chưa cân đủ khối lượng dịch vụ nên chưa thể lập hoặc duyệt bồi thường.',
  50040: 'Không thể thay đổi trạng thái ca làm việc đã đối soát.',
  50041: 'Không thể mở lại ca đã chốt trực tiếp. Vui lòng sử dụng chức năng Mở lại ca của Chủ tiệm.',
  50042: 'Không thể chỉnh sửa số tiền của ca làm việc đã đối soát.',
  50043: 'Hệ thống chỉ cho phép duy nhất 1 ca làm việc ở trạng thái Đang mở ca tại một thời điểm.',
  50100: 'Danh sách dịch vụ gửi vào không đúng định dạng JSON.',
  50101: 'Dịch vụ tính theo Chiếc (Là hơi) bắt buộc nhập số nguyên dương >= 1 ngay khi nhận đồ.',
  50102: 'Đơn giặt sấy phải có ít nhất một dịch vụ đang áp dụng.',
  50103: 'Danh sách dịch vụ chứa mã dịch vụ bị trùng lặp trong cùng một đơn.',
  50105: 'Mã đơn giặt sấy đã tồn tại trên hệ thống.',
  50106: 'Số lượng dịch vụ phải là số hợp lệ lớn hơn hoặc bằng 0.',
  50108: 'Mã đơn giặt sấy đã tồn tại với nội dung khác. Vui lòng tạo mã đơn mới trước khi gửi lại.',
  50110: 'Khối lượng/số lượng cập nhật sau giặt phải lớn hơn 0.',
  50111: 'Không thể sửa khối lượng của đơn giặt đã hoàn tất thanh toán.',
  50112: 'Không tìm thấy dòng dịch vụ tương ứng trong đơn giặt.',
  50113: 'Không thể sửa khối lượng của đơn giặt đã hủy hoặc đã trả hàng.',
  50114: 'Đơn giặt đã được shipper xác nhận Giao thành công, không thể sửa cân nặng làm lệch khoản thu hộ COD.',
  50115: 'Chức năng cập nhật cân nặng sau giặt chỉ áp dụng cho dịch vụ tính theo Kg.',
  50116: 'Không thể giảm khối lượng vì sẽ làm tổng tiền bồi thường hiện có vượt quá trần 10 lần phí dịch vụ.',
  50120: 'Không tìm thấy đơn giặt sấy.',
  50121: 'Vui lòng cập nhật đầy đủ khối lượng cân sau giặt cho tất cả dịch vụ trước khi chờ trả/trả đồ.',
  50122: 'Cửa hàng không áp dụng ghi nợ. Vui lòng thu tiền đơn giặt trước khi xác nhận Đã trả hàng.',
  50123: 'Đơn giặt đã hủy, không thể chuyển sang trạng thái khác.',
  50124: 'Không thể hủy đơn giặt đã thanh toán hoặc đã trả hàng.',
  50125: 'Chuyển đổi trạng thái đơn giặt không hợp lệ (không thể đi lùi hoặc thay đổi đơn đã trả hàng).',
  50126: 'Không thể hủy đơn giặt đã được shipper giao thành công cho khách.',
  50130: 'Đơn giặt này đã được thanh toán trước đó. Không thu tiền lần hai!',
  50131: 'Chưa thể thực hiện vì còn dịch vụ tính theo Kg chưa cập nhật cân nặng sau giặt.',
  50132: 'Ca làm việc không mở trong hôm nay hoặc đã chốt ca, không thể ghi nhận phiếu thu vào ca này.',
  50133: 'Chỉ nhân viên trực ca hoặc Chủ tiệm mới được ghi nhận thanh toán vào ca làm việc này.',
  50134: 'Không thể thanh toán đơn giặt đã bị hủy.',
  50135: 'Phương thức thanh toán không hợp lệ (chỉ chấp nhận Tiền mặt hoặc Chuyển khoản).',
  50136: 'Chỉ thực hiện được khi đơn đã ở trạng thái Chờ trả hàng/Đã trả hàng.',
  50137: 'Chỉ quy COD cho lượt Giao trả tận nơi đã giao thành công.',
  50138: 'Bạn không có quyền thao tác hoặc phân công lượt giao nhận này.',
  50139: 'Trạng thái chuyển đổi hoặc loại lượt giao nhận không hợp lệ.',
  50140: 'Không tìm thấy mã đơn giặt sấy để liên kết giao nhận.',
  50141: 'Không tìm thấy yêu cầu giao nhận cần cập nhật.',
  50142: 'Đơn giặt đã bị hủy, không thể thực hiện thao tác giao nhận.',
  50143: 'Chỉ được bật thu hộ COD đối với lượt Giao trả tận nơi.',
  50144: 'Đơn giặt đã thanh toán, không thể phát sinh thêm phí giao nhận vào đơn này.',
  50145: 'Chỉ có thể quy tiền thu hộ COD vào ca sau khi shipper đã xác nhận Giao thành công.',
  50146: 'Yêu cầu giao nhận này không có khoản tiền thu hộ COD cần quy vào ca.',
  50147: 'Số tiền thu hộ COD trên phiếu giao không khớp với tổng thanh toán hiện tại của đơn giặt.',
  50148: 'Đơn đã được shipper thu hộ COD. Vui lòng dùng chức năng Quy tiền thu hộ vào ca thay vì thu tiền tại quầy.',
  50149: 'Đơn giặt này đã có một lượt giao nhận giữ khoản thu hộ COD. Không thể tạo thêm lượt thu hộ thứ hai.',
  50150: 'Không tìm thấy mã ca làm việc.',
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
  50169: 'Chi tiết phiếu nhập có mã vật tư không hợp lệ, bị trùng hoặc số lượng/đơn giá sai.',
  50170: 'Chỉ Chủ tiệm đang làm việc mới có quyền điều chỉnh bảng giá niêm yết.',
  50171: 'Không tìm thấy mã dịch vụ cần cập nhật.',
  50172: 'Mỗi đơn giặt chỉ được có tối đa 1 lượt Lấy đồ tận nơi và 1 lượt Giao trả tận nơi.',
  50173: 'Đơn giặt đã hoàn tất giao trả hoặc đã trả hàng, không thể tạo thêm phí giao nhận mới.',
  50174: 'Nhân viên giao hàng được phân công không tồn tại hoặc đã ngừng làm việc.',
  50175: 'Đơn chưa thanh toán và không bật thu hộ COD — không thể xác nhận Giao thành công.',
  50180: 'Không tìm thấy đơn giặt sấy liên quan đến sự cố.',
  50181: 'Chỉ Chủ tiệm mới có quyền xử lý hồ sơ sự cố bồi thường.',
  50182: 'Trạng thái xử lý sự cố không hợp lệ (chỉ chấp nhận Đã đền bù hoặc Từ chối).',
  50183: 'Không tìm thấy hồ sơ sự cố đang Chờ duyệt.',
  50190: 'Chỉ Chủ tiệm mới có quyền thêm dịch vụ mới.',
  50191: 'Tương quan nhóm dịch vụ, đơn vị tính hoặc mức giá không hợp lệ.',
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
  50280: 'Chỉ Chủ tiệm đang làm việc mới có quyền lập hoặc duyệt đợt xử lý đồ tồn quá hạn.',
  50281: 'Chỉ được đưa đơn quá 365 ngày (hết hạn gia hạn) và đã có tối thiểu 3 lần liên hệ ở 3 ngày khác nhau (hoặc xác nhận bỏ đồ) vào xử lý đồ tồn.',
  50282: 'Đơn giặt vẫn đang trong thời hạn gia hạn lưu kho nên chưa được phép thanh lý/xử lý.',
  50283: 'Đơn giặt này đã nằm trong một đợt xử lý đồ tồn đang chờ duyệt hoặc đã duyệt trước đó.',
  50284: 'Đơn giặt đã trả hàng hoặc đã hủy, không thể thao tác xử lý đồ tồn.',
  50285: 'Chỉ Chủ tiệm hoặc Nhân viên tại quầy đang làm việc mới có quyền bán hàng trên Kệ 2hand.',
  50286: 'Sản phẩm thanh lý này đã được bán, đã xử lý hoặc chưa mở bán.',
  50287: 'Dữ liệu thao tác đồ tồn quá hạn hoặc gia hạn lưu kho không hợp lệ.',
  50288: 'Giá niêm yết hoặc số tiền thu bán thanh lý phải lớn hơn 0.',
  50289: 'Hình thức Từ thiện bắt buộc ghi rõ đơn vị hoặc chương trình tiếp nhận.',
  50290: 'Đợt xử lý đồ tồn không tồn tại hoặc đã được duyệt/hủy trước đó.',
  50291: 'Trạng thái duyệt đợt xử lý không hợp lệ (chỉ chấp nhận Đã duyệt hoặc Đã hủy).',
  50292: 'Không tìm thấy sản phẩm thanh lý trên hệ thống.',
  50301: 'Số dư ví thành viên không đủ để thực hiện giao dịch này.',
  50302: 'Số tiền nạp vào ví thành viên phải lớn hơn 0.',
  50303: 'Gói giặt tháng không tồn tại hoặc đã ngừng áp dụng.',
  50304: 'Chỉ áp dụng ưu đãi hoặc khấu trừ gói cho đơn chưa thanh toán và chưa hủy/trả.',
  50305: 'Đơn giặt này đã được khấu trừ gói giặt tháng trước đó.',
  50306: 'Đơn giặt không có dịch vụ tính theo Kg để khấu trừ gói tháng.',
  50307: 'Khách hàng không có gói giặt tháng còn hiệu lực và còn số Kg khả dụng.',
  50308: 'Mã khuyến mãi không tồn tại trên hệ thống.',
  50309: 'Đơn giặt này đã áp dụng một mã khuyến mãi trước đó.',
  50310: 'Mã khuyến mãi đã hết hạn hoặc đang tạm ngừng áp dụng.',
  50311: 'Mã khuyến mãi đã hết lượt sử dụng.',
  50312: 'Đơn giặt không nằm trong khung giờ thấp điểm áp dụng của mã khuyến mãi này.',
  50313: 'Giá trị dịch vụ của đơn chưa đạt điều kiện áp dụng mã khuyến mãi này.',
  50314: 'Chỉ Chủ tiệm đang làm việc mới có quyền quản lý gói giặt tháng và khuyến mãi.',
  50315: 'Không tìm thấy yêu cầu đặt lịch online.',
  50316: 'Yêu cầu đặt lịch online này đã được xử lý trước đó.',
  50317: 'Số sao đánh giá phải nằm từ 1 đến 5.',
  50318: 'Không tìm thấy đơn giặt tương ứng với mã tra cứu.',
  50319: 'Không thể đánh giá đơn giặt đã bị hủy.',
  50320: 'Đơn giặt này đã được gửi đánh giá trước đó.',
  50330: 'Chỉ Chủ tiệm đang làm việc mới có quyền tạo/cập nhật hợp đồng, bảng giá hoặc chốt công nợ B2B.',
  50331: 'Hợp đồng B2B không tồn tại, đã hết hạn hoặc đang tạm ngưng.',
  50332: 'Tổng công nợ đối tác B2B sẽ vượt hạn mức hợp đồng cho phép. Vui lòng tất toán kỳ cũ hoặc nhờ Chủ tiệm phê duyệt vượt hạn mức.',
  50333: 'Còn đơn B2B trong kỳ chưa nhập cân nặng sau giặt. Vui lòng cân đủ trước khi chốt bảng kê.',
  50334: 'Không có đơn B2B chưa chốt kỳ nào trong khoảng ngày đã chọn.',
  50335: 'Số tiền thu bảng kê phải lớn hơn 0 và không vượt quá số dư công nợ còn lại.',
  50336: 'Bảng kê công nợ B2B này đã được thanh toán đủ trước đó.',
  50337: 'Dữ liệu hợp đồng hoặc bảng giá B2B không hợp lệ.',
  50338: 'Không tìm thấy bảng kê công nợ B2B.',
  50340: 'Chỉ Chủ tiệm đang làm việc mới có quyền thực hiện thao tác tài chính hoặc lương này.',
  50341: 'Không tìm thấy khoản chi phí vận hành cần xóa.',
  50342: 'Nhân viên đã chấm công vào ca này trong ngày hôm nay rồi.',
  50343: 'Không tìm thấy bản ghi chấm công ca cần ra ca.',
  50344: 'Bản ghi chấm công này đã hoàn tất giờ ra ca trước đó.',
  50345: 'Phiếu lương này đã được duyệt hoặc thanh toán, không thể tính đè hoặc chỉnh sửa.',
  50346: 'Không tìm thấy phiếu lương tháng cần cập nhật.',
  50347: 'Dữ liệu chi phí vận hành hoặc bảng lương không hợp lệ.',
  50970: 'Đơn giá và giá sàn đã chốt khi lập đơn, không thể sửa lại.',
  50971: 'Khách hàng của đơn không khớp hợp đồng B2B.',
  50972: 'Hợp đồng phải được chọn trước khi lập chi tiết đơn giặt.',
  50973: 'Đơn giặt và bảng kê phải thuộc cùng hợp đồng B2B.',
  50974: 'Đơn đã chốt bảng kê, không thể đổi liên kết bảng kê.',
  50975: 'Giao dịch thu công nợ đã ghi nhận, không thể sửa hoặc xóa.',
  50976: 'Số tiền thu không được vượt số còn nợ của bảng kê.',
  50977: 'Dịch vụ đã có đơn lịch sử, không thể đổi nhóm hoặc đơn vị tính.',
  50978: 'Đơn đã chốt bảng kê B2B, không thể thay đổi chi tiết.',
};

const FORBIDDEN_SQL_CODES = new Set([
  50133, 50138, 50152, 50158, 50160, 50165, 50170, 50181, 50190, 50192, 50194, 50195, 50196, 50197,
  50280, 50285, 50314, 50330, 50340,
]);

const NOT_FOUND_SQL_CODES = new Set([
  50112, 50120, 50140, 50141, 50150, 50154, 50163, 50168, 50171, 50180, 50193, 50199, 50251,
  50292, 50308, 50315, 50318, 50331, 50338, 50341, 50343, 50346,
]);

const CONFLICT_SQL_CODES = new Set([
  2627, 2601,
  50010, 50012, 50040, 50041, 50042, 50043,
  50105, 50108, 50111, 50113, 50114, 50116,
  50123, 50124, 50125, 50126,
  50130, 50132, 50134, 50142, 50144, 50148, 50149,
  50151, 50153, 50156, 50157,
  50161, 50166, 50172, 50173, 50175, 50183, 50250, 50260,
  50282, 50283, 50284, 50286, 50290,
  50301, 50304, 50305, 50309, 50311, 50316, 50319, 50320,
  50332, 50336, 50342, 50344, 50345,
  50970, 50971, 50972, 50973, 50974, 50975, 50976, 50977, 50978,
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
    return 'Dữ liệu bị trùng lặp (mã, số điện thoại, CCCD hoặc tên đăng nhập đã tồn tại).';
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
  // R12: Không rò rỉ thông báo kỹ thuật nội bộ ra ngoài đối với lỗi 5xx bất ngờ
  const isClientError = status >= 400 && status < 500;
  return res.status(status).json({
    success: false,
    code: err.code || (isClientError ? 'BAD_REQUEST' : 'INTERNAL_SERVER_ERROR'),
    message: isClientError
      ? err.message || 'Yêu cầu không hợp lệ.'
      : 'Lỗi máy chủ nội bộ. Vui lòng thử lại sau.',
  });
}
