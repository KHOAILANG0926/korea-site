// 간편 지원·지원 현황·채용 관리·만료 갱신 글자. 이 기능을 쓰는 화면이 불러오면 등록된다(platform 공통 글자 파일과 분리).
import { registerMessages } from '../i18n'

registerMessages({
  ko: {
    'apply.button': '간편 지원', 'apply.note': '내 정보(구직 정보·비자)가 함께 전달됩니다. 하고 싶은 말(선택)', 'apply.send': '지원하기', 'apply.cancel': '닫기',
    'apply.done': '지원했습니다.', 'apply.withdraw': '지원 취소', 'apply.external': '외부에서 수집한 공고라 간편 지원은 없습니다. 연락처로 문의하세요.',
    'apply.status.submitted': '지원함', 'apply.status.viewed': '작성자 확인', 'apply.status.accepted': '합격', 'apply.status.rejected': '불합격', 'apply.status.withdrawn': '취소함',
    'apply.mine': '내 지원 현황', 'apply.hiring': '채용 관리', 'apply.count': '지원자 {n}명', 'apply.accept': '합격', 'apply.reject': '불합격', 'apply.chat': '대화하기',
    'apply.noListing': '(지금 볼 수 없는 글)', 'apply.noMessage': '(메시지 없음)', 'apply.signIn': '로그인하면 바로 지원할 수 있습니다.',
    'apply.err.already_applied': '이미 지원했습니다.', 'apply.err.own_listing': '내가 올린 글에는 지원할 수 없습니다.', 'apply.err.external_listing': '외부 수집 공고는 간편 지원이 없습니다.', 'apply.err.decided': '이미 결과가 나온 지원은 취소할 수 없습니다.', 'apply.err.withdrawn': '지원자가 취소한 지원입니다.',
    'expiry.until': '모집 마감 {d}', 'expiry.none': '마감일 미기재', 'expiry.text': '접수 마감: {d}', 'elig.vietnamese': '베트남인 채용', 'elig.langVi': '베트남어 능력', 'elig.foreigner': '외국인 채용 가능', 'elig.eps': '고용허가제 외국인 채용', 'elig.koreanOnly': '한국 국적 필요', 'elig.visa': '비자 {d}', 'expiry.unset': '마감일 미기재로', 'expiry.setNone': '마감일을 비웠습니다(미기재).', 'expiry.always': '상시 채용', 'expiry.closed': '채용이 마감됐습니다(나만 보임).', 'expiry.field': '모집 마감일(선택)', 'expiry.alwaysField': '상시 채용', 'expiry.save': '마감일 저장', 'expiry.open': '상시 채용으로', 'expiry.close': '채용 마감', 'expiry.saved': '모집 마감일을 바꿨습니다.', 'expiry.setOpen': '상시 채용으로 바꿨습니다.', 'expiry.setClosed': '채용을 마감했습니다.',
  },
  vi: {
    'apply.button': 'Ứng tuyển nhanh', 'apply.note': 'Thông tin của bạn (hồ sơ tìm việc, visa) sẽ được gửi kèm. Lời nhắn (không bắt buộc)', 'apply.send': 'Ứng tuyển', 'apply.cancel': 'Đóng',
    'apply.done': 'Đã ứng tuyển.', 'apply.withdraw': 'Hủy ứng tuyển', 'apply.external': 'Tin thu thập từ bên ngoài nên không có ứng tuyển nhanh. Hãy liên hệ trực tiếp.',
    'apply.status.submitted': 'Đã ứng tuyển', 'apply.status.viewed': 'Nhà tuyển dụng đã xem', 'apply.status.accepted': 'Đạt', 'apply.status.rejected': 'Không đạt', 'apply.status.withdrawn': 'Đã hủy',
    'apply.mine': 'Hồ sơ đã ứng tuyển', 'apply.hiring': 'Quản lý tuyển dụng', 'apply.count': '{n} người ứng tuyển', 'apply.accept': 'Đạt', 'apply.reject': 'Không đạt', 'apply.chat': 'Trò chuyện',
    'apply.noListing': '(Tin không còn hiển thị)', 'apply.noMessage': '(Không có lời nhắn)', 'apply.signIn': 'Đăng nhập để ứng tuyển ngay.',
    'apply.err.already_applied': 'Bạn đã ứng tuyển rồi.', 'apply.err.own_listing': 'Không thể ứng tuyển vào tin của chính bạn.', 'apply.err.external_listing': 'Tin thu thập từ bên ngoài không có ứng tuyển nhanh.', 'apply.err.decided': 'Không thể hủy hồ sơ đã có kết quả.', 'apply.err.withdrawn': 'Người ứng tuyển đã hủy.',
    'expiry.until': 'Hạn tuyển {d}', 'expiry.none': 'Chưa ghi hạn tuyển', 'expiry.text': 'Hạn tuyển: {d}', 'elig.vietnamese': 'Tuyển người Việt', 'elig.langVi': 'Cần tiếng Việt', 'elig.foreigner': 'Nhận người nước ngoài', 'elig.eps': 'Tuyển lao động EPS', 'elig.koreanOnly': 'Cần quốc tịch Hàn', 'elig.visa': 'Visa {d}', 'expiry.unset': 'Bỏ hạn tuyển (chưa ghi)', 'expiry.setNone': 'Đã bỏ hạn tuyển (chưa ghi).', 'expiry.always': 'Tuyển thường xuyên', 'expiry.closed': 'Đã ngừng tuyển (chỉ bạn thấy).', 'expiry.field': 'Hạn tuyển (không bắt buộc)', 'expiry.alwaysField': 'Tuyển thường xuyên', 'expiry.save': 'Lưu hạn tuyển', 'expiry.open': 'Chuyển sang tuyển thường xuyên', 'expiry.close': 'Ngừng tuyển', 'expiry.saved': 'Đã đổi hạn tuyển.', 'expiry.setOpen': 'Đã chuyển sang tuyển thường xuyên.', 'expiry.setClosed': 'Đã ngừng tuyển.',
  },
  en: {
    'apply.button': 'Quick apply', 'apply.note': 'Your profile (job-seeker info, visa) is sent along. Message (optional)', 'apply.send': 'Apply', 'apply.cancel': 'Close',
    'apply.done': 'Applied.', 'apply.withdraw': 'Withdraw', 'apply.external': 'This job was collected from outside, so quick apply is not available. Please use the contact.',
    'apply.status.submitted': 'Applied', 'apply.status.viewed': 'Seen by poster', 'apply.status.accepted': 'Accepted', 'apply.status.rejected': 'Not selected', 'apply.status.withdrawn': 'Withdrawn',
    'apply.mine': 'My applications', 'apply.hiring': 'Hiring', 'apply.count': '{n} applicants', 'apply.accept': 'Accept', 'apply.reject': 'Decline', 'apply.chat': 'Chat',
    'apply.noListing': '(Post no longer visible)', 'apply.noMessage': '(No message)', 'apply.signIn': 'Sign in to apply right away.',
    'apply.err.already_applied': 'You already applied.', 'apply.err.own_listing': 'You cannot apply to your own post.', 'apply.err.external_listing': 'Collected jobs have no quick apply.', 'apply.err.decided': 'A decided application cannot be withdrawn.', 'apply.err.withdrawn': 'The applicant withdrew.',
    'expiry.until': 'Hiring until {d}', 'expiry.none': 'No closing date given', 'expiry.text': 'Closing: {d}', 'elig.vietnamese': 'Hiring Vietnamese', 'elig.langVi': 'Vietnamese language', 'elig.foreigner': 'Foreigners welcome', 'elig.eps': 'EPS foreign workers', 'elig.koreanOnly': 'Korean citizenship required', 'elig.visa': 'Visa {d}', 'expiry.unset': 'Clear the date (not given)', 'expiry.setNone': 'Closing date cleared (not given).', 'expiry.always': 'Always hiring', 'expiry.closed': 'Hiring has closed (only you can see it).', 'expiry.field': 'Closing date (optional)', 'expiry.alwaysField': 'Always hiring', 'expiry.save': 'Save date', 'expiry.open': 'Make always hiring', 'expiry.close': 'Close hiring', 'expiry.saved': 'Closing date changed.', 'expiry.setOpen': 'Now always hiring.', 'expiry.setClosed': 'Hiring closed.',
  },
})
