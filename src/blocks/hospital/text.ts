// 병원 찾기 화면의 글자(대표 2026-12-25 시안 '병원찾기_PC'). 언어·과 이름도 여기 한 곳.
import type { Lang } from '../../platform/i18n'
const ko = {
  listOf: '병원 목록', hours: '진료 시간', today: '오늘', openNow: '지금 진료 중', closed: '지금은 진료 시간이 아님', noDay: '적힌 시간 없음', langs: '할 수 있는 말', foreign: '외국인 환자', place: '위치', kind: '종류', phone: '전화번호', gone: '병원을 찾을 수 없어요.', noPin: '지도 위치가 자료에 없어요.', addrKo: '한국어 주소', site: '정보',
  title: '병원 찾기', unit: '곳', ph: '어디가 아프세요? 병원 이름, 진료과', allArea: '전체 지역', allGu: '전체 동네', lang: '통역 언어', find: '찾기',
  fLang: '내 말이 되는 병원', fDept: '진료과', fOpen: '여는 때', now: '지금 여는 곳', sat: '토요일', sun: '일요일', night: '밤·응급실', filters: '고르기',
  call: '전화', noTel: '전화 미기재', dir: '길찾기', speaks: '% 가능', takes: '% 환자 받는 병원', reg: '외국인 환자 등록 병원', er: '밤 응급실', noHours: '진료 시간은 전화로 확인', weekday: '평일', near: '내 주변 병원',
  none: '맞는 병원이 없어요. 고른 것을 줄여 보세요.', loading: '불러오는 중…', fail: '불러오지 못했어요.', retry: '다시 시도', sample: '참고 사진', photoSrc: '사진 출처', denied: '위치를 확인할 수 없어요. 지역을 골라 주세요.',
  ipTitle: '어느 병원이든 무료 전화 통역', ipHow: '병원에서 전화한 뒤 의사에게 바꿔 주세요. 베트남어·영어 등, 24시간. 통화료는 따로예요.', ipDanuri: '다누리콜센터', ipBbb: 'bbb 통역 봉사',
  hint: '외국인 환자를 받는 병원만 보여요. 지역을 고르면 그 지역 병원이 모두 나와요.',
  note1: "'가능'은 병원이나 구청이 그 언어를 한다고 알린 곳입니다. '환자 받는 병원'은 그 나라 환자를 받겠다고 정부에 등록한 곳이고, 통역이 없을 수 있어요. 가기 전에 전화로 꼭 확인하세요.",
  note2: '진료 시간은 병원이 신고한 것이라 공휴일에는 다를 수 있어요. 응급이면 119에 전화하세요.', src: '자료: 건강보험심사평가원({d}), 한국보건산업진흥원, 용산구·강남구·인천·광주·대전 공공데이터(공공누리 1유형)',
}
export type HosKey = keyof typeof ko
const vi: Record<HosKey, string> = {
  listOf: 'Danh sách bệnh viện', hours: 'Giờ khám', today: 'Hôm nay', openNow: 'Đang khám', closed: 'Ngoài giờ khám', noDay: 'Chưa ghi giờ', langs: 'Ngôn ngữ', foreign: 'Bệnh nhân nước ngoài', place: 'Vị trí', kind: 'Loại', phone: 'Số điện thoại', gone: 'Không tìm thấy bệnh viện.', noPin: 'Dữ liệu không có vị trí trên bản đồ.', addrKo: 'Địa chỉ tiếng Hàn', site: 'Thông tin',
  title: 'Tìm bệnh viện', unit: 'nơi', ph: 'Bạn đau ở đâu? Tên bệnh viện, khoa', allArea: 'Tất cả khu vực', allGu: 'Tất cả quận', lang: 'Ngôn ngữ', find: 'Tìm',
  fLang: 'Nói được tiếng', fDept: 'Khoa', fOpen: 'Giờ mở cửa', now: 'Đang mở cửa', sat: 'Thứ bảy', sun: 'Chủ nhật', night: 'Cấp cứu đêm', filters: 'Bộ lọc',
  call: 'Gọi', noTel: 'Chưa ghi SĐT', dir: 'Chỉ đường', speaks: 'Có tiếng %', takes: 'Nhận bệnh nhân %', reg: 'Đăng ký nhận bệnh nhân nước ngoài', er: 'Cấp cứu đêm', noHours: 'Gọi điện để hỏi giờ khám', weekday: 'T2~T6', near: 'Gần tôi',
  none: 'Không có bệnh viện phù hợp. Hãy bỏ bớt lựa chọn.', loading: 'Đang tải…', fail: 'Không tải được.', retry: 'Thử lại', sample: 'Ảnh minh họa', photoSrc: 'Nguồn ảnh', denied: 'Không xác định được vị trí. Hãy chọn khu vực.',
  ipTitle: 'Bệnh viện nào cũng đi được: phiên dịch miễn phí qua điện thoại', ipHow: 'Ở bệnh viện, hãy gọi rồi đưa máy cho bác sĩ. Có tiếng Việt, 24 giờ. Cước gọi tính riêng.', ipDanuri: 'Tổng đài Danuri', ipBbb: 'Tình nguyện viên bbb',
  hint: 'Đang hiện các bệnh viện nhận bệnh nhân nước ngoài. Chọn khu vực để xem tất cả bệnh viện ở đó.',
  note1: '"Có tiếng" là nơi bệnh viện hoặc quận thông báo nói được ngôn ngữ đó. "Nhận bệnh nhân" là nơi đã đăng ký với nhà nước để nhận bệnh nhân nước đó, có thể không có phiên dịch. Hãy gọi điện hỏi trước khi đi.',
  note2: 'Giờ khám do bệnh viện khai báo, ngày lễ có thể khác. Trường hợp khẩn cấp hãy gọi 119.', src: 'Nguồn: HIRA ({d}), KHIDI, dữ liệu công của Yongsan-gu, Gangnam-gu, Incheon, Gwangju, Daejeon (KOGL loại 1)',
}
const en: Record<HosKey, string> = {
  listOf: 'Hospital list', hours: 'Hours', today: 'Today', openNow: 'Open now', closed: 'Closed now', noDay: 'No hours listed', langs: 'Languages', foreign: 'Foreign patients', place: 'Location', kind: 'Type', phone: 'Phone', gone: 'Hospital not found.', noPin: 'No map location in the data.', addrKo: 'Address in Korean', site: 'Details',
  title: 'Find a hospital', unit: 'places', ph: 'What hurts? Hospital name or department', allArea: 'All areas', allGu: 'All districts', lang: 'Language', find: 'Search',
  fLang: 'Speaks my language', fDept: 'Department', fOpen: 'Open', now: 'Open now', sat: 'Saturday', sun: 'Sunday', night: 'Night ER', filters: 'Filters',
  call: 'Call', noTel: 'No phone listed', dir: 'Directions', speaks: '% spoken', takes: 'Accepts patients from %', reg: 'Registered for foreign patients', er: 'Night ER', noHours: 'Call to check hours', weekday: 'Mon–Fri', near: 'Near me',
  none: 'No hospital matches. Try fewer filters.', loading: 'Loading…', fail: 'Could not load.', retry: 'Try again', sample: 'Sample photo', photoSrc: 'Photo credits', denied: 'Could not get your location. Choose an area.',
  ipTitle: 'Free phone interpreter at any hospital', ipHow: 'Call at the hospital and hand the phone to the doctor. Vietnamese, English and more, 24 hours. Call charges may apply.', ipDanuri: 'Danuri Helpline', ipBbb: 'bbb volunteers',
  hint: 'Showing hospitals that accept foreign patients. Choose an area to see every hospital there.',
  note1: '"Spoken" means the hospital or district office reported that language. "Accepts patients from" means it registered with the government for patients from that country; there may be no interpreter. Call before you go.',
  note2: 'Hours are reported by the hospital and may differ on holidays. In an emergency call 119.', src: 'Data: HIRA ({d}), KHIDI, and open data from Yongsan-gu, Gangnam-gu, Incheon, Gwangju and Daejeon (KOGL Type 1)',
}
export const hosText = (l: Lang) => { const t = { ko, vi, en }[l]; return (k: HosKey, v = '') => t[k].replace('%', v).replace('{d}', v) }

/** 언어 부호 → [언어 이름, 나라 이름] */
const NAMES: Record<Lang, Record<string, [string, string]>> = {
  ko: { vi: ['베트남어', '베트남'], zh: ['중국어', '중국'], en: ['영어', '미국'], th: ['태국어', '태국'], mn: ['몽골어', '몽골'], ru: ['러시아어', '러시아'], ja: ['일본어', '일본'], ar: ['아랍어', '중동'] },
  vi: { vi: ['Việt', 'Việt Nam'], zh: ['Trung', 'Trung Quốc'], en: ['Anh', 'Mỹ'], th: ['Thái', 'Thái Lan'], mn: ['Mông Cổ', 'Mông Cổ'], ru: ['Nga', 'Nga'], ja: ['Nhật', 'Nhật Bản'], ar: ['Ả Rập', 'Trung Đông'] },
  en: { vi: ['Vietnamese', 'Vietnam'], zh: ['Chinese', 'China'], en: ['English', 'the US'], th: ['Thai', 'Thailand'], mn: ['Mongolian', 'Mongolia'], ru: ['Russian', 'Russia'], ja: ['Japanese', 'Japan'], ar: ['Arabic', 'the Middle East'] },
}
export const langName = (l: Lang, c: string) => (l === 'vi' ? `Tiếng ${NAMES.vi[c][0]}` : NAMES[l][c][0])
export const speakText = (l: Lang, c: string) => hosText(l)('speaks', NAMES[l][c][0])
export const nationNames = (l: Lang, cs: string[]) => cs.map((c) => NAMES[l][c][1]).join(l === 'ko' ? '·' : ', ')

/** 과 번호 순서는 자료 파일(scripts/hospitals/build.mjs DEPTS)과 같다. */
export const DEPTS: [string, string, string][] = [
  ['내과', 'Nội khoa', 'Internal medicine'], ['소아청소년과', 'Khoa nhi', 'Pediatrics'], ['산부인과', 'Phụ sản', 'OB/GYN'], ['정형외과', 'Chỉnh hình', 'Orthopedics'], ['피부과', 'Da liễu', 'Dermatology'], ['이비인후과', 'Tai mũi họng', 'ENT'], ['안과', 'Khoa mắt', 'Eye clinic'], ['외과', 'Ngoại khoa', 'Surgery'], ['신경외과', 'Ngoại thần kinh', 'Neurosurgery'], ['신경과', 'Thần kinh', 'Neurology'], ['비뇨의학과', 'Tiết niệu', 'Urology'], ['정신건강의학과', 'Tâm thần', 'Mental health'], ['재활의학과', 'Phục hồi chức năng', 'Rehabilitation'], ['마취통증의학과', 'Điều trị đau', 'Pain clinic'], ['가정의학과', 'Y học gia đình', 'Family medicine'], ['성형외과', 'Phẫu thuật thẩm mỹ', 'Plastic surgery'], ['응급의학과', 'Cấp cứu', 'Emergency'], ['치과', 'Nha khoa', 'Dentist'], ['한의원', 'Đông y', 'Korean medicine'],
]
/** 병원 종류(자료 파일 KINDS 순서). 과가 없는 줄에 대신 보인다. */
export const KINDS: [string, string, string][] = [['상급종합병원', 'Bệnh viện tuyến cuối', 'Tertiary hospital'], ['종합병원', 'Bệnh viện đa khoa', 'General hospital'], ['병원', 'Bệnh viện', 'Hospital'], ['의원', 'Phòng khám', 'Clinic'], ['치과병원', 'Bệnh viện nha khoa', 'Dental hospital'], ['치과의원', 'Nha khoa', 'Dental clinic'], ['한방병원', 'Bệnh viện Đông y', 'Korean medicine hospital'], ['한의원', 'Đông y', 'Korean medicine clinic'], ['정신병원', 'Bệnh viện tâm thần', 'Psychiatric hospital'], ['보건소', 'Trung tâm y tế', 'Public health center'], ['보건의료원', 'Trung tâm y tế', 'Public health center']]
export const pick = (l: Lang, v: [string, string, string]) => v[l === 'ko' ? 0 : l === 'vi' ? 1 : 2]
export const DAYS: Record<Lang, string[]> = { ko: ['월', '화', '수', '목', '금', '토', '일'], vi: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'], en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] }
