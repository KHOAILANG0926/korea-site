// 관리자 화면 글자(대시보드·공고 검수·직원 권한·휴지통). 관리자 화면이 불러오면 등록된다.
import { registerMessages } from '../i18n'

registerMessages({
  ko: {
    'adm.dash': '대시보드', 'adm.review': '공고 검수', 'adm.settings': '설정', 'adm.public': '공개 공고', 'adm.hiddenN': '숨김 (확인 필요)', 'adm.today': '오늘 새 공고', 'adm.openReports': '열린 신고', 'adm.trashN': '휴지통',
    'adm.reasons': '숨김 이유', 'adm.collect': '최근 수집', 'adm.collectNone': '수집 기록 없음', 'adm.read': '등록', 'adm.all': '전체', 'adm.st.public': '공개', 'adm.st.hidden': '숨김', 'adm.st.trash': '휴지통',
    'adm.reason': '숨김 이유', 'adm.anyReason': '모든 이유', 'adm.search': '제목·회사·주소 검색', 'adm.edit': '수정', 'adm.save': '저장', 'adm.cancel': '취소', 'adm.trash': '삭제(휴지통)', 'adm.restore': '되살리기', 'adm.view': '상세',
    'adm.trashAsk': '삭제(휴지통) 이유를 적어 주세요. 사이트에서 사라지고 휴지통에서 되살릴 수 있습니다.', 'adm.saved': '저장했습니다.', 'adm.trashed': '휴지통으로 옮겼습니다.', 'adm.restored': '되살렸습니다.',
    'adm.f.title': '제목', 'adm.f.price': '급여', 'adm.f.city': '지역', 'adm.f.address': '주소', 'adm.f.desc': '상세 내용', 'adm.more': '더 보기', 'adm.shown': '{n}건',
    'adm.role': '권한', 'adm.role.user': '일반 회원', 'adm.role.staff': '직원', 'adm.role.admin': '관리자', 'adm.staffNote': '직원은 공고 보기·수정·삭제(휴지통)와 신고 처리를 할 수 있습니다. 권한·정지는 관리자만 바꿉니다.', 'adm.youStaff': '직원 권한으로 보고 있습니다.',
    'rv.location_upstream_failed': '지도 검색 장애', 'rv.location_not_found': '위치 못 찾음', 'rv.no_price': '급여 없음', 'rv.no_company': '회사 없음', 'rv.no_address': '주소 없음', 'rv.unknown_source': '출처 미확인', 'rv.manual': '직접 숨김',
  },
  vi: {
    'adm.dash': 'Tổng quan', 'adm.review': 'Duyệt tin', 'adm.settings': 'Cài đặt', 'adm.public': 'Tin công khai', 'adm.hiddenN': 'Đã ẩn (cần xem)', 'adm.today': 'Tin mới hôm nay', 'adm.openReports': 'Báo cáo chưa xử lý', 'adm.trashN': 'Thùng rác',
    'adm.reasons': 'Lý do ẩn', 'adm.collect': 'Thu thập gần đây', 'adm.collectNone': 'Chưa có dữ liệu thu thập', 'adm.read': 'đã đăng', 'adm.all': 'Tất cả', 'adm.st.public': 'Công khai', 'adm.st.hidden': 'Đã ẩn', 'adm.st.trash': 'Thùng rác',
    'adm.reason': 'Lý do ẩn', 'adm.anyReason': 'Mọi lý do', 'adm.search': 'Tìm tiêu đề·công ty·địa chỉ', 'adm.edit': 'Sửa', 'adm.save': 'Lưu', 'adm.cancel': 'Hủy', 'adm.trash': 'Xóa (thùng rác)', 'adm.restore': 'Khôi phục', 'adm.view': 'Chi tiết',
    'adm.trashAsk': 'Ghi lý do xóa. Tin sẽ biến mất khỏi trang và có thể khôi phục từ thùng rác.', 'adm.saved': 'Đã lưu.', 'adm.trashed': 'Đã chuyển vào thùng rác.', 'adm.restored': 'Đã khôi phục.',
    'adm.f.title': 'Tiêu đề', 'adm.f.price': 'Lương', 'adm.f.city': 'Khu vực', 'adm.f.address': 'Địa chỉ', 'adm.f.desc': 'Nội dung', 'adm.more': 'Xem thêm', 'adm.shown': '{n} tin',
    'adm.role': 'Quyền', 'adm.role.user': 'Thành viên', 'adm.role.staff': 'Nhân viên', 'adm.role.admin': 'Quản trị', 'adm.staffNote': 'Nhân viên có thể xem·sửa·xóa (thùng rác) tin và xử lý báo cáo. Chỉ quản trị viên đổi quyền·khóa tài khoản.', 'adm.youStaff': 'Bạn đang xem với quyền nhân viên.',
    'rv.location_upstream_failed': 'Lỗi tìm bản đồ', 'rv.location_not_found': 'Không tìm thấy vị trí', 'rv.no_price': 'Thiếu lương', 'rv.no_company': 'Thiếu công ty', 'rv.no_address': 'Thiếu địa chỉ', 'rv.unknown_source': 'Nguồn chưa rõ', 'rv.manual': 'Ẩn thủ công',
  },
  en: {
    'adm.dash': 'Dashboard', 'adm.review': 'Review jobs', 'adm.settings': 'Settings', 'adm.public': 'Public', 'adm.hiddenN': 'Hidden (to check)', 'adm.today': 'New today', 'adm.openReports': 'Open reports', 'adm.trashN': 'Trash',
    'adm.reasons': 'Why hidden', 'adm.collect': 'Recent collection', 'adm.collectNone': 'No collection yet', 'adm.read': 'registered', 'adm.all': 'All', 'adm.st.public': 'Public', 'adm.st.hidden': 'Hidden', 'adm.st.trash': 'Trash',
    'adm.reason': 'Why hidden', 'adm.anyReason': 'Any reason', 'adm.search': 'Search title·company·address', 'adm.edit': 'Edit', 'adm.save': 'Save', 'adm.cancel': 'Cancel', 'adm.trash': 'Delete (trash)', 'adm.restore': 'Restore', 'adm.view': 'View',
    'adm.trashAsk': 'Why delete? It leaves the site and can be restored from the trash.', 'adm.saved': 'Saved.', 'adm.trashed': 'Moved to trash.', 'adm.restored': 'Restored.',
    'adm.f.title': 'Title', 'adm.f.price': 'Pay', 'adm.f.city': 'Area', 'adm.f.address': 'Address', 'adm.f.desc': 'Details', 'adm.more': 'More', 'adm.shown': '{n} jobs',
    'adm.role': 'Role', 'adm.role.user': 'Member', 'adm.role.staff': 'Staff', 'adm.role.admin': 'Admin', 'adm.staffNote': 'Staff can view·edit·delete (trash) jobs and handle reports. Only admins change roles or suspend.', 'adm.youStaff': 'You are viewing as staff.',
    'rv.location_upstream_failed': 'Map lookup error', 'rv.location_not_found': 'Location not found', 'rv.no_price': 'No pay', 'rv.no_company': 'No company', 'rv.no_address': 'No address', 'rv.unknown_source': 'Unknown source', 'rv.manual': 'Hidden by hand',
  },
})
