// 생활 꿀팁 글(대표 2026-12-27 시안 승인). 글 하나 = 이 표 한 칸. 돈·기한·제도는 정부·공공기관 자료로 확인한 것만 쓰고 확인한 곳(src)을 적는다.
import type { Lang } from '../../platform/i18n'

export type Cat = 'work' | 'home' | 'hospital' | 'transit' | 'visa' | 'money'
type T = Record<Lang, string>
export interface Tip {
  id: string; cat: Cat; photo: string; title: T; sub: T
  /** 순서대로 보이는 [제목, 설명] */
  steps: [T, T][]
  /** 우리 사이트에서 바로 이어지는 화면 */
  go?: 'hospital' | 'part' | 'full' | 'room'
  /** 글 끝에 조용히 두는 한 줄(대표 2026-12-27 '대놓고 광고하면 안 된다'): 배너·단추로 만들지 않고, 우리 사이트면 우리 것이라고 적는다 */
  tail?: { text: T; name: string; to: string }
  /** 확인한 곳 [이름, 주소]. 한국어 표현 글은 없음 */
  src: [string, string][]
}
/** 자료를 확인한 날. 글을 고치면 그 글의 자료를 다시 확인하고 바꾼다. */
export const CHECKED = '2026-12-27'
const t = (ko: string, vi: string, en: string): T => ({ ko, vi, en })
const MOJ_1345: [string, string] = ['법무부 외국인종합안내센터(1345)', 'https://www.moj.go.kr/moj/196/subview.do']

export const TIPS: Tip[] = [
  {
    id: 'hospital-first', cat: 'hospital', photo: '/photos/hospitals/l/d48.webp', go: 'hospital',
    title: t('한국에서 처음 병원 갈 때 이 순서대로 하세요', 'Lần đầu đi bệnh viện ở Hàn Quốc, hãy làm theo thứ tự này', 'First hospital visit in Korea: follow these steps'),
    sub: t('병원 찾기부터 신분증, 약국까지', 'Từ tìm bệnh viện, giấy tờ đến nhà thuốc', 'From finding a hospital to ID and pharmacy'),
    steps: [
      [t('내 말이 되는 병원을 찾습니다', 'Tìm bệnh viện nói được tiếng của bạn', 'Find a hospital that speaks your language'), t('병원 찾기에서 언어와 진료과를 고르세요. 가기 전에 전화로 오늘 통역이 되는지 물어보세요.', 'Vào mục Tìm bệnh viện, chọn ngôn ngữ và khoa. Trước khi đi hãy gọi điện hỏi hôm nay có phiên dịch không.', 'Choose a language and department in Find a hospital. Call first to ask if an interpreter is there today.')],
      [t('외국인등록증을 챙깁니다', 'Mang theo thẻ đăng ký người nước ngoài', 'Bring your residence card'), t('건강보험으로 진료받으려면 신분증을 보여 줘야 합니다. 복사본이나 사진은 안 됩니다. 두고 가면 진료비를 전부 내야 하고, 14일 안에 신분증과 영수증을 가져가면 보험 금액으로 다시 계산해 줍니다.', 'Muốn dùng bảo hiểm y tế phải đưa giấy tờ tùy thân. Bản sao hoặc ảnh chụp không được chấp nhận. Nếu quên, bạn phải trả toàn bộ tiền khám; mang giấy tờ và hóa đơn đến trong 14 ngày thì sẽ được tính lại theo giá bảo hiểm.', 'You must show ID to use health insurance. Copies and photos are not accepted. Without it you pay the full cost; bring your ID and receipt within 14 days and it is recalculated at the insured price.')],
      [t('아픈 곳과 시작한 날을 적어 갑니다', 'Ghi sẵn chỗ đau và ngày bắt đầu đau', 'Write down where it hurts and since when'), t('말이 어려우면 종이나 휴대폰 화면을 보여 주세요. 지금 먹는 약이 있으면 약 봉투도 가져가세요.', 'Nếu khó nói, hãy đưa giấy hoặc màn hình điện thoại cho bác sĩ xem. Nếu đang uống thuốc, hãy mang theo túi thuốc.', 'If speaking is hard, show the note or your phone. Bring the packet of any medicine you take now.')],
      [t('처방전을 들고 약국에 갑니다', 'Cầm đơn thuốc đến nhà thuốc', 'Take the prescription to a pharmacy'), t('병원에서 받은 처방전을 가까운 약국에 내면 약을 줍니다. 처방전에 적힌 기간 안에 가세요.', 'Đưa đơn thuốc của bệnh viện cho nhà thuốc gần đó để nhận thuốc. Hãy đi trong thời hạn ghi trên đơn.', 'Hand it in at a nearby pharmacy to get your medicine. Go within the period written on it.')],
    ],
    src: [['보건복지부 — 건강보험 본인확인 의무화', 'https://m.korea.kr/briefing/pressReleaseView.do?newsId=156631058'], ['국민건강보험공단 — 요양기관 본인확인', 'https://www.nhis.or.kr/upload/movie/20240514_01.html']],
  },
  {
    id: 'minimum-wage-2027', cat: 'money', photo: '/photos/tips/won.webp', go: 'part',
    title: t('2027년 최저 시급은 10,700원입니다', 'Lương tối thiểu năm 2027 là 10.700 won/giờ', 'The 2027 minimum wage is 10,700 won an hour'),
    sub: t('내 월급이 맞는지 보는 방법', 'Cách kiểm tra lương của bạn có đúng không', 'How to check your own pay'),
    steps: [
      [t('1월 1일부터 10,700원', 'Từ ngày 1/1 là 10.700 won', '10,700 won from January 1'), t('2026년은 10,320원, 2027년은 10,700원입니다. 모든 업종이 같습니다.', 'Năm 2026 là 10.320 won, năm 2027 là 10.700 won. Mọi ngành nghề đều giống nhau.', 'It is 10,320 won in 2026 and 10,700 won in 2027, the same for every industry.')],
      [t('월급으로는 2,236,300원', 'Tính theo tháng là 2.236.300 won', '2,236,300 won a month'), t('일주일에 40시간 일할 때, 쉬는 날 수당까지 넣어 한 달 209시간으로 계산한 금액입니다. 세금과 보험료를 빼기 전 금액입니다.', 'Đây là mức cho 40 giờ/tuần, tính 209 giờ/tháng gồm cả tiền ngày nghỉ có lương, trước khi trừ thuế và bảo hiểm.', 'That is for 40 hours a week, counted as 209 hours a month including paid rest days, before tax and insurance.')],
      [t('일주일 15시간 이상이면 주휴수당', 'Làm từ 15 giờ/tuần có tiền nghỉ tuần (주휴수당)', 'Work 15+ hours a week: weekly holiday pay'), t('정해진 날을 모두 나가면 하루치 돈을 더 받습니다. 알바도 받습니다. 일하는 시간이 짧으면 그만큼 적어집니다.', 'Nếu đi làm đủ các ngày đã định, bạn được nhận thêm tiền một ngày. Làm thêm cũng được nhận. Giờ làm ít thì số tiền giảm theo.', 'If you work all your scheduled days you get an extra day of pay. Part-timers get it too, in proportion to their hours.')],
      [t('적게 받았으면 1350', 'Nhận thiếu thì gọi 1350', 'Paid less? Call 1350'), t('서로 약속했어도 최저 시급보다 적게 주는 것은 법을 어기는 일입니다. 고용노동부 1350에 물어보세요.', 'Dù hai bên đã thỏa thuận, trả thấp hơn lương tối thiểu vẫn là vi phạm pháp luật. Hãy hỏi Bộ Lao động qua số 1350.', 'Paying below the minimum is illegal even if you agreed to it. Ask the labor ministry at 1350.')],
    ],
    src: [['고용노동부 — 2027년도 적용 최저임금', 'https://moel.go.kr/news/enews/report/enewsView.do?news_seq=19744'], ['고용노동부 — 주휴수당 안내', 'https://moel.go.kr/mainpop2.do']],
  },
  {
    id: 'move-address', cat: 'home', photo: '/photos/home/used.webp', go: 'room',
    title: t('이사하면 15일 안에 주소를 바꾸세요', 'Chuyển nhà thì đổi địa chỉ trong 15 ngày', 'Moved? Change your address within 15 days'),
    sub: t('어디서, 무엇을 가지고 가나', 'Làm ở đâu, mang theo gì', 'Where to go and what to bring'),
    steps: [
      [t('이사한 날부터 15일 안', 'Trong 15 ngày kể từ ngày chuyển đến', 'Within 15 days of moving in'), t('외국인등록을 한 사람은 새 집에 들어간 날부터 15일 안에 신고해야 합니다. F-4 동포는 14일로 안내하는 곳도 있으니 14일 안에 하세요.', 'Người đã đăng ký người nước ngoài phải khai báo trong 15 ngày kể từ ngày vào nhà mới. Với visa F-4, có nơi hướng dẫn là 14 ngày nên hãy làm trong 14 ngày.', 'Registered foreigners must report within 15 days of moving in. For F-4 holders some offices say 14 days, so do it within 14.')],
      [t('새 동네 주민센터로 갑니다', 'Đến trung tâm hành chính (주민센터) nơi ở mới', 'Go to the community center in your new area'), t('새 주소의 주민센터나 출입국·외국인관서에서 합니다. 하이코리아(hikorea.go.kr)에서도 할 수 있습니다.', 'Làm tại 주민센터 của địa chỉ mới hoặc văn phòng xuất nhập cảnh. Cũng có thể làm trên HiKorea (hikorea.go.kr).', 'Do it at the community center or immigration office for the new address, or online at HiKorea (hikorea.go.kr).')],
      [t('등록증, 여권, 집 계약서', 'Thẻ đăng ký, hộ chiếu, hợp đồng nhà', 'Residence card, passport, lease'), t('새 집에 사는 것을 보여 주는 서류가 필요합니다. 필요한 서류는 가기 전에 1345에 물어보세요.', 'Cần giấy tờ chứng minh bạn sống ở nhà mới. Hãy gọi 1345 hỏi giấy tờ cần có trước khi đi.', 'You need something that shows you live there. Call 1345 before you go to check the documents.')],
      [t('늦으면 벌금이 나올 수 있습니다', 'Trễ hạn có thể bị phạt tiền', 'Late reports can be fined'), t('15일이 지나면 인터넷으로는 안 되고 출입국·외국인관서에 직접 가야 합니다. 벌금은 100만원까지 나올 수 있습니다.', 'Quá 15 ngày thì không làm trên mạng được mà phải đến trực tiếp văn phòng xuất nhập cảnh. Tiền phạt có thể đến 1 triệu won.', 'After 15 days you cannot do it online and must go to the immigration office. The fine can be up to 1 million won.')],
    ],
    src: [['영등포구청 — 체류지변경 신고', 'https://www.ydp.go.kr/www/contents.do?key=2684'], ['구로구청 — 체류지 변경신고', 'https://www.guro.go.kr/www/contents.do?key=1639&'], MOJ_1345],
  },
  {
    id: 'restaurant-korean', cat: 'work', photo: '/photos/jobs/serving-10.webp', go: 'part',
    title: t('식당 알바 첫날, 자주 듣는 한국어', 'Ngày đầu làm ở quán ăn: những câu tiếng Hàn hay nghe', 'First day at a restaurant: Korean you will hear'),
    sub: t('손님과 주방에서 쓰는 말 여섯 가지', 'Sáu câu dùng với khách và trong bếp', 'Six phrases for customers and the kitchen'),
    steps: [
      [t('어서 오세요', '어서 오세요 (eo-seo o-se-yo)', '어서 오세요 (eoseo oseyo)'), t('손님이 들어올 때 하는 인사입니다.', 'Xin mời vào — chào khi khách bước vào.', 'Welcome — said when a customer comes in.')],
      [t('몇 분이세요?', '몇 분이세요? (myeot bun-i-se-yo)', '몇 분이세요? (myeot buniseyo)'), t('손님이 몇 명인지 물어볼 때 씁니다.', 'Quý khách đi mấy người ạ?', 'How many people?')],
      [t('주문하시겠어요?', '주문하시겠어요? (ju-mun-ha-si-ge-sseo-yo)', '주문하시겠어요? (jumunhasigesseoyo)'), t('주문을 받을 때 씁니다.', 'Quý khách gọi món chưa ạ?', 'Are you ready to order?')],
      [t('잠시만 기다려 주세요', '잠시만 기다려 주세요 (jam-si-man gi-da-ryeo ju-se-yo)', '잠시만 기다려 주세요 (jamsiman gidaryeo juseyo)'), t('잘 못 알아들었을 때도 이 말을 하고 동료를 부르세요.', 'Xin chờ một chút — khi nghe không hiểu, nói câu này rồi gọi đồng nghiệp.', 'One moment please — also useful when you did not understand; then get a coworker.')],
      [t('반찬 더 주세요', '반찬 더 주세요 (ban-chan deo ju-se-yo)', '반찬 더 주세요 (banchan deo juseyo)'), t('손님이 자주 하는 말입니다. 반찬을 더 달라는 뜻입니다.', 'Khách hay nói: cho thêm món ăn kèm.', 'Customers say this a lot: more side dishes please.')],
      [t('뜨거워요, 조심하세요', '뜨거워요, 조심하세요 (tteu-geo-wo-yo, jo-sim-ha-se-yo)', '뜨거워요, 조심하세요 (tteugeowoyo, josimhaseyo)'), t('뜨거운 그릇을 놓을 때, 주방에서 지나갈 때 씁니다.', 'Nóng đấy, cẩn thận — khi đặt bát nóng hoặc đi qua trong bếp.', 'It is hot, be careful — when serving hot bowls or passing in the kitchen.')],
    ],
    src: [],
  },
  {
    id: 'unpaid-wage', cat: 'work', photo: '/photos/jobs/office.webp',
    title: t('월급이 안 들어오면 이렇게 하세요', 'Chưa nhận được lương thì làm thế này', 'What to do when your pay does not come'),
    sub: t('내 말로 신고할 수 있는 번호', 'Số điện thoại báo bằng tiếng của bạn', 'Numbers you can call in your language'),
    steps: [
      [t('일한 증거를 모읍니다', 'Thu thập bằng chứng đã làm việc', 'Collect proof of your work'), t('근로계약서, 통장에 들어온 월급 기록, 일한 날과 시간을 적은 메모, 사장님과 나눈 문자를 모아 두세요.', 'Giữ hợp đồng lao động, sao kê lương vào tài khoản, ghi chép ngày giờ làm và tin nhắn với chủ.', 'Keep your contract, bank records of past pay, notes of days and hours worked, and messages with your boss.')],
      [t('1345를 누르고 1번', 'Gọi 1345 rồi bấm số 1', 'Call 1345 and press 1'), t('법무부 외국인종합안내센터입니다. 베트남어를 포함한 20개 말로 신고와 상담을 받습니다. 평일 9시부터 밤 10시까지이고, 저녁 6시 뒤에는 한국어·영어·중국어만 됩니다.', 'Đây là trung tâm hỗ trợ người nước ngoài của Bộ Tư pháp, nhận báo và tư vấn bằng 20 thứ tiếng, có tiếng Việt. Ngày thường 9:00–22:00; sau 18:00 chỉ có tiếng Hàn, Anh, Trung.', 'This is the justice ministry center for foreigners. It takes reports in 20 languages, weekdays 9:00–22:00; after 18:00 only Korean, English and Chinese.')],
      [t('고용노동부에 진정을 냅니다', 'Nộp đơn lên Bộ Lao động', 'File a complaint with the labor ministry'), t("노동포털(labor.moel.go.kr)에서 '임금체불 진정'을 내거나, 회사가 있는 곳의 고용노동관서에 직접 갑니다. 전화는 1350입니다.", "Nộp '임금체불 진정' trên labor.moel.go.kr hoặc đến trực tiếp văn phòng lao động nơi có công ty. Điện thoại: 1350.", "File '임금체불 진정' (unpaid wages) at labor.moel.go.kr or visit the labor office for your workplace. Phone: 1350.")],
      [t('무료 도움을 받습니다', 'Nhận trợ giúp miễn phí', 'Get free help'), t('외국인력상담센터 1577-0071, 대한법률구조공단 132에서 상담할 수 있습니다. 회사가 못 주면 근로복지공단의 대지급금을 신청할 수 있는 경우도 있습니다.', 'Có thể hỏi Trung tâm tư vấn lao động nước ngoài 1577-0071 hoặc Trợ giúp pháp lý 132. Nếu công ty không trả được, có trường hợp xin được tiền ứng trước (대지급금) từ 근로복지공단.', 'Ask the foreign worker counseling center (1577-0071) or Korea Legal Aid (132). If the company cannot pay, you may be able to claim a substitute payment (대지급금) from 근로복지공단.')],
    ],
    src: [['찾기쉬운 생활법령 — 임금체불 근로자 지원제도', 'https://www.easylaw.go.kr/CSA/template/hwp/csm/2042/3-1-4-6/parsed/content.view.html'], ["법무부 — 1345 '1번' 인권침해 신고", 'https://moj.go.kr/bbs/immigration/214/608238/artclView.do'], MOJ_1345],
  },
  {
    id: 'residence-card', cat: 'visa', photo: '/photos/tips/airport.webp',
    title: t('입국하고 90일 안에 외국인등록', 'Đăng ký người nước ngoài trong 90 ngày sau khi nhập cảnh', 'Register within 90 days of arriving'),
    sub: t('예약하는 곳과 가져갈 것', 'Đặt lịch ở đâu và mang theo gì', 'Where to book and what to bring'),
    steps: [
      [t('90일 넘게 살 사람은 꼭 합니다', 'Ở quá 90 ngày thì bắt buộc', 'Required if you stay over 90 days'), t('한국에 들어온 날부터 90일 안에 해야 합니다.', 'Phải làm trong 90 ngày kể từ ngày vào Hàn Quốc.', 'You must do it within 90 days of the day you entered Korea.')],
      [t('하이코리아에서 방문 예약', 'Đặt lịch hẹn trên HiKorea', 'Book a visit on HiKorea'), t('hikorea.go.kr에서 예약하고, 사는 곳을 맡은 출입국·외국인관서로 갑니다. 자리가 빨리 차니 일찍 예약하세요.', 'Đặt lịch trên hikorea.go.kr rồi đến văn phòng xuất nhập cảnh phụ trách nơi bạn ở. Nên đặt sớm vì dễ hết chỗ.', 'Book at hikorea.go.kr and go to the immigration office for your area. Book early, as slots can fill up.')],
      [t('여권, 사진 1장, 사는 곳 서류', 'Hộ chiếu, 1 ảnh, giấy tờ chỗ ở', 'Passport, one photo, proof of address'), t('사진은 3.5cm × 4.5cm입니다. 비자마다 더 필요한 서류가 다릅니다.', 'Ảnh cỡ 3,5cm × 4,5cm. Mỗi loại visa cần thêm giấy tờ khác nhau.', 'The photo is 3.5 × 4.5 cm. Each visa needs different extra documents.')],
      [t('모르면 1345', 'Không rõ thì gọi 1345', 'Not sure? Call 1345'), t('평일 9시부터 밤 10시까지, 20개 말로 물어볼 수 있습니다. 저녁 6시 뒤에는 한국어·영어·중국어만 됩니다.', 'Ngày thường 9:00–22:00, tư vấn bằng 20 thứ tiếng. Sau 18:00 chỉ có tiếng Hàn, Anh, Trung.', 'Weekdays 9:00–22:00 in 20 languages; after 18:00 only Korean, English and Chinese.')],
    ],
    src: [['법무부 — 외국인 등록증', 'https://moj.go.kr/bbs/moj/93/559234/artclView.do'], MOJ_1345],
  },
  {
    id: 'bank-account', cat: 'money', photo: '/photos/tips/bank.webp',
    title: t('은행 통장 만드는 방법', 'Cách mở tài khoản ngân hàng', 'How to open a bank account'),
    sub: t('가져갈 것과 창구에서 하는 말', 'Mang theo gì và nói gì ở quầy', 'What to bring and what to say'),
    steps: [
      [t('여권과 외국인등록증', 'Hộ chiếu và thẻ đăng ký', 'Passport and residence card'), t('휴대폰에 넣은 모바일 외국인등록증도 여러 은행에서 됩니다.', 'Thẻ đăng ký trên điện thoại (모바일 외국인등록증) cũng dùng được ở nhiều ngân hàng.', 'A mobile residence card on your phone also works at several banks.')],
      [t('통장이 왜 필요한지 보여 주는 서류', 'Giấy tờ cho biết vì sao cần tài khoản', 'Something that shows why you need it'), t('근로계약서나 재학증명서처럼 목적을 알 수 있는 서류를 물어봅니다. 은행마다 달라서 전화로 먼저 확인하세요.', 'Ngân hàng hỏi giấy tờ cho biết mục đích, như hợp đồng lao động hoặc giấy xác nhận đang học. Mỗi nơi một khác, hãy gọi hỏi trước.', 'Banks ask for proof of purpose, such as a work contract or student certificate. It differs by bank, so call first.')],
      [t('"통장 만들고 싶어요"', '"통장 만들고 싶어요" (tong-jang man-deul-go si-peo-yo)', '"통장 만들고 싶어요" (tongjang mandeulgo sipeoyo)'), t('창구에서 이렇게 말하면 됩니다. 비밀번호 네 자리를 미리 생각해 가세요.', 'Nói câu này ở quầy: tôi muốn mở tài khoản. Nghĩ sẵn mật khẩu 4 số.', 'Say this at the counter: I want to open an account. Think of a 4-digit PIN beforehand.')],
      [t('이상한 전화는 끊습니다', 'Cúp máy nếu cuộc gọi đáng ngờ', 'Hang up on suspicious calls'), t('돈을 보내라거나 비밀번호를 묻는 전화를 받으면 끊고 경찰 112나 금융감독원 1332에 알리세요.', 'Nếu có người gọi bảo chuyển tiền hoặc hỏi mật khẩu, hãy cúp máy và báo cảnh sát 112 hoặc cơ quan giám sát tài chính 1332.', 'If a caller tells you to send money or asks for your PIN, hang up and report it to police (112) or the financial regulator (1332).')],
    ],
    src: [['찾기쉬운 생활법령 — 은행 계좌 개설', 'https://easylaw.go.kr/CSA/template/hwp/csm/2853/3-2-1-1/parsed/content.view.html'], ['법무부 — 모바일 외국인등록증 금융거래', 'https://moj.go.kr/bbs/immigration/220/593297/artclView.do'], ['인천광역시 — 은행 이용', 'https://www.incheon.go.kr/ml_kr/MLKR050217']],
  },
  {
    id: 'subway-transfer', cat: 'transit', photo: '/photos/tips/subway.webp',
    title: t('지하철·버스 갈아탈 때 돈 아끼는 법', 'Đổi tàu điện ngầm, xe buýt sao cho rẻ', 'Save money when you change subway and bus'),
    sub: t('서울·인천·경기에서 쓰는 방법', 'Dùng ở Seoul, Incheon, Gyeonggi', 'For Seoul, Incheon and Gyeonggi'),
    steps: [
      [t('30분 안에 갈아탑니다', 'Đổi xe trong vòng 30 phút', 'Change within 30 minutes'), t('내린 뒤 30분 안에 다음 차를 타면 환승 할인을 받습니다. 밤 9시부터 아침 7시까지는 60분입니다. 네 번까지 갈아탈 수 있습니다.', 'Lên xe tiếp theo trong 30 phút sau khi xuống thì được giảm giá. Từ 21:00 đến 7:00 là 60 phút. Đổi được tối đa 4 lần.', 'Board the next ride within 30 minutes of getting off for the discount; 60 minutes between 21:00 and 7:00. Up to 4 changes.')],
      [t('내릴 때도 카드를 댑니다', 'Khi xuống cũng phải quẹt thẻ', 'Tap your card when you get off too'), t('안 대면 할인이 끊기고 다음에 돈을 더 냅니다.', 'Không quẹt thì mất giảm giá và lần sau bị trừ thêm tiền.', 'If you do not, the discount ends and you are charged extra next time.')],
      [t('한 사람이 카드 한 장', 'Mỗi người một thẻ', 'One card per person'), t('같은 카드로 계속 타야 합니다. 같은 번호 버스를 다시 타면 할인이 안 됩니다.', 'Phải dùng cùng một thẻ. Đi lại đúng tuyến xe buýt đó thì không được giảm.', 'Keep using the same card. Taking the same bus route again gets no discount.')],
      [t('아침 6시 30분 전에 타면 20% 할인', 'Lên xe trước 6:30 sáng giảm 20%', '20% off before 6:30 a.m.'), t('그날 처음 타는 차의 기본요금이 20% 싸집니다. 교통카드로 타야 합니다.', 'Giá cơ bản của chuyến đầu tiên giảm 20%. Phải dùng thẻ giao thông.', 'The base fare of your first ride is 20% cheaper with a transit card.')],
    ],
    src: [['서울특별시 — 통합환승 할인제도', 'https://news.seoul.go.kr/traffic/archives/32754'], ['서울특별시 — 교통 요금 안내', 'https://news.seoul.go.kr/traffic/traffic_price']],
  },
  {
    id: 'emergency-119', cat: 'hospital', photo: '/photos/hospitals/l/d29.webp', go: 'hospital',
    title: t('급하게 아프거나 불이 나면 119', 'Cấp cứu hoặc cháy: gọi 119', 'Emergency or fire: call 119'),
    sub: t('한국어를 못해도 신고하는 방법', 'Cách báo khi không biết tiếng Hàn', 'How to report without Korean'),
    steps: [
      [t('119에 전화합니다', 'Gọi 119', 'Call 119'), t('구급차와 소방차를 부르는 번호입니다. 옆에 한국어를 하는 사람이 있으면 전화를 바꿔 달라고 하세요.', 'Số gọi xe cứu thương và cứu hỏa. Nếu bên cạnh có người biết tiếng Hàn, hãy nhờ họ nói giúp.', 'This is the number for ambulances and fire trucks. If someone near you speaks Korean, ask them to talk.')],
      [t('무슨 일인지, 어디인지 말합니다', 'Nói có chuyện gì và ở đâu', 'Say what happened and where'), t('두 가지를 가장 먼저 말하세요. 주소를 모르면 가까운 역, 가게 이름, 건물 번호판의 숫자를 말하세요.', 'Hãy nói hai điều này đầu tiên. Nếu không biết địa chỉ, nói tên ga, tên cửa hàng gần đó hoặc số trên biển nhà.', 'Say these two things first. If you do not know the address, give a nearby station, shop name or the number plate on a building.')],
      [t('"사람이 다쳤어요" "불이 났어요"', '"사람이 다쳤어요" "불이 났어요"', '"사람이 다쳤어요" "불이 났어요"'), t('이 두 마디만 외워 두세요.', 'Sa-ram-i da-chyeo-sseo-yo: có người bị thương. Bu-ri na-sseo-yo: có cháy.', 'Sarami dachyeosseoyo: someone is hurt. Buri nasseoyo: there is a fire.')],
      [t('말하기 어려우면 문자나 앱', 'Khó nói thì nhắn tin hoặc dùng ứng dụng', 'Cannot talk? Text or use the app'), t('119로 문자를 보낼 수 있습니다. 119신고 앱과 누리집(119.go.kr)은 영어·중국어·일본어로 쓸 수 있고 한국어로 자동 번역됩니다.', 'Có thể nhắn tin đến 119. Ứng dụng 119신고 và trang 119.go.kr dùng được tiếng Anh, Trung, Nhật và tự dịch sang tiếng Hàn.', 'You can text 119. The 119신고 app and 119.go.kr work in English, Chinese and Japanese and translate into Korean automatically.')],
    ],
    src: [['코리아넷(정부 대표 누리집) — 119 외국어 신고', 'https://www.korea.net/NewsFocus/Society/view?articleId=304396'], ['정책브리핑 — 119 신고, 제발 이것부터', 'https://www.korea.kr/news/policyNewsView.do?newsId=148850450']],
  },
  {
    id: 'factory-first-day', cat: 'work', photo: '/photos/jobs/welding.webp', go: 'full',
    title: t('공장 첫 출근 전에 알아 둘 것', 'Cần biết trước ngày đầu làm ở nhà máy', 'Before your first day at a factory'),
    sub: t('안전 장비는 회사가 줍니다', 'Đồ bảo hộ do công ty cấp', 'The company provides safety gear'),
    steps: [
      [t('안전 장비를 받습니다', 'Nhận đồ bảo hộ', 'Get your safety gear'), t('안전모, 안전화, 보안경처럼 일에 필요한 보호구는 회사가 사람 수만큼 줘야 합니다. 받으면 꼭 쓰고 일하세요.', 'Đồ bảo hộ cần cho công việc như mũ, giày, kính bảo hộ phải do công ty cấp đủ cho mọi người. Nhận rồi thì phải dùng khi làm việc.', 'The company must give every worker the gear the job needs, such as a helmet, safety shoes or goggles. Always wear it.')],
      [t('안전 교육을 먼저 받습니다', 'Học an toàn trước', 'Safety training comes first'), t('한 달 넘게 일하기로 했으면 들어올 때 8시간 이상 안전 교육을 받습니다. 모르는 기계는 배우기 전에 만지지 마세요.', 'Nếu hợp đồng trên 1 tháng, khi vào làm phải được học an toàn từ 8 giờ trở lên. Đừng chạm vào máy chưa được hướng dẫn.', 'If your contract is over one month, you get at least 8 hours of safety training when you join. Do not touch a machine before you are taught.')],
      [t('"멈춰 주세요" "위험해요"', '"멈춰 주세요" "위험해요"', '"멈춰 주세요" "위험해요"'), t('위험해 보이면 이 말을 크게 하고 바로 관리자에게 알리세요.', 'Meom-chwo ju-se-yo: xin dừng lại. Wi-heom-hae-yo: nguy hiểm. Hãy nói to và báo ngay cho quản lý.', 'Meomchwo juseyo: please stop. Wiheomhaeyo: it is dangerous. Say it loudly and tell your manager at once.')],
      [t('근로계약서를 받아 둡니다', 'Giữ một bản hợp đồng lao động', 'Keep a copy of your contract'), t('시급, 일하는 시간, 쉬는 날이 적힌 종이를 한 장 받아 사진으로도 남겨 두세요.', 'Nhận một bản có ghi lương giờ, giờ làm, ngày nghỉ và chụp ảnh lại.', 'Get a copy showing pay, hours and days off, and take a photo of it.')],
    ],
    src: [['산업안전보건법령 요지(2026년 2월 기준, 한국콘텐츠진흥원 게시)', 'https://www.kocca.kr/about/laws/rule/safety_20260424_01.pdf'], ['산업안전보건기준에 관한 규칙 제32조(보호구의 지급)', 'https://www.law.go.kr/LSW/lumLsLinkPop.do?lspttninfSeq=75618']],
  },
  {
    id: 'going-home', cat: 'visa', photo: '/photos/tips/going-home.webp',
    title: t('베트남에 돌아가기 전에 챙길 돈과 준비', 'Trước khi về nước: tiền cần nhận và việc cần làm', 'Before you go home: money to claim and things to do'),
    sub: t('출국 한 달 전부터 하는 일', 'Bắt đầu từ một tháng trước khi bay', 'Start a month before you fly'),
    steps: [
      [t('출국만기보험을 신청합니다', 'Xin nhận bảo hiểm mãn hạn xuất cảnh (출국만기보험)', 'Claim your departure insurance (출국만기보험)'), t('고용허가제(E-9 등)로 한 회사에서 1년 넘게 일했으면 받을 수 있습니다. 출국 한 달 전부터 늦어도 7일 전까지 삼성화재 외국인보험 02-2261-8400에 신청하세요. 3년이 지나면 받기 어려워집니다.', 'Nếu bạn đi theo chương trình EPS (E-9…) và làm trên 1 năm ở một công ty thì được nhận. Hãy xin từ 1 tháng đến chậm nhất 7 ngày trước khi bay, qua Samsung Fire 02-2261-8400. Quá 3 năm sẽ khó nhận.', 'If you came through EPS (E-9 etc.) and worked over a year at one company, you can claim it. Apply from one month to at least 7 days before your flight at Samsung Fire, 02-2261-8400. After 3 years it becomes hard to get.')],
      [t('귀국비용보험도 함께 물어봅니다', 'Hỏi luôn bảo hiểm chi phí về nước (귀국비용보험)', 'Ask about return-cost insurance too (귀국비용보험)'), t('일을 시작할 때 비행기값으로 낸 보험입니다. 같은 전화번호에서 확인하세요.', 'Đây là khoản bạn đã đóng khi bắt đầu làm để dùng cho vé máy bay. Hỏi cùng số điện thoại trên.', 'You paid this when you started work, to cover your ticket home. Ask at the same number.')],
      [t('국민연금으로 낸 돈을 돌려받습니다', 'Nhận lại tiền lương hưu đã đóng (국민연금)', 'Get your national pension money back (국민연금)'), t('E-9, H-2 비자로 낸 국민연금은 돌아갈 때 한 번에 받을 수 있습니다. 다른 비자는 나라마다 다르니 국민연금공단 1355에 물어보세요. 여권, 외국인등록증, 비행기표, 통장 사본을 가지고 출국 한 달 안에 지사로 갑니다.', 'Người đóng 국민연금 với visa E-9, H-2 có thể nhận lại một lần khi về nước. Visa khác tùy từng nước, hãy hỏi 1355. Trong vòng 1 tháng trước khi bay, mang hộ chiếu, thẻ đăng ký, vé máy bay và bản sao sổ ngân hàng đến chi nhánh.', 'Pension paid on an E-9 or H-2 visa can be refunded in one payment when you leave. For other visas it depends on your country, so ask 1355. Within a month of your flight, take your passport, residence card, ticket and a copy of your bank book to a branch.')],
      [t('일한 기록을 남깁니다', 'Giữ lại giấy tờ đã làm việc', 'Keep proof of your work'), t('회사에 경력증명서를 부탁하고, 다룬 기계와 하던 일을 사진과 글로 적어 두세요. 한국어를 했다는 것도 베트남에 있는 한국 회사에 지원할 때 말할 수 있습니다.', 'Xin công ty giấy xác nhận kinh nghiệm (경력증명서), ghi lại máy móc và công việc bạn đã làm. Khi xin việc ở công ty Hàn Quốc tại Việt Nam, bạn có thể nói về cả tiếng Hàn của mình.', 'Ask your company for a career certificate (경력증명서) and note the machines and jobs you handled. Your Korean is also worth mentioning when you apply to Korean companies in Vietnam.')],
      [t('돌아가기 전에 일자리를 봐 둡니다', 'Xem trước việc làm ở quê', 'Look at jobs back home before you go'), t('집에서 가까운 공장이나 가게가 사람을 뽑는지, 월급은 얼마인지 미리 알면 쉬는 기간을 줄일 수 있습니다.', 'Biết trước nhà máy, cửa hàng gần nhà có tuyển không và lương bao nhiêu sẽ giúp bạn đỡ phải nghỉ lâu.', 'Knowing which factories and shops near home are hiring, and what they pay, shortens the gap between jobs.')],
    ],
    tail: { text: t('고향 근처 일자리는 저희가 함께 운영하는 베트남 일자리 지도에서도 볼 수 있어요:', 'Bạn cũng có thể xem việc gần nhà trên bản đồ việc làm Việt Nam do chúng tôi vận hành:', 'You can also see jobs near home on the Vietnam job map we run:'), name: 'Việc gần Tôi', to: 'https://viecgantoi.vn' },
    src: [['찾기쉬운 생활법령 — 외국인근로자의 출국', 'https://www.easylaw.go.kr/CSA/template/hwp/csm/2042/4-2-1-2/parsed/content.view.html'], ['국민연금공단 — 외국인 반환일시금', 'https://nps.or.kr/pnsinfo/ntpsklg/getOHAF0100M0.do'], ['국민연금공단 — 출국 전 신청 방법', 'https://www.npsonair.kr/advantages/3849']],
  },
  {
    id: 'dentist', cat: 'hospital', photo: '/photos/hospitals/l/d01.webp', go: 'hospital',
    title: t('치과 가기 전에 물어볼 것', 'Cần hỏi gì trước khi đi nha khoa', 'What to ask before seeing a dentist'),
    sub: t('보험 되는 것과 안 되는 것', 'Cái nào có bảo hiểm, cái nào không', 'What insurance covers and what it does not'),
    steps: [
      [t('스케일링은 1년에 한 번 보험', 'Lấy cao răng được bảo hiểm 1 lần/năm', 'Scaling is insured once a year'), t('건강보험이 있는 만 19세 이상은 1월 1일부터 12월 31일 사이 한 번, 비용의 약 30%만 냅니다.', 'Người từ 19 tuổi có bảo hiểm y tế được 1 lần từ 1/1 đến 31/12, chỉ trả khoảng 30%.', 'With health insurance, people 19 and over pay about 30% once between January 1 and December 31.')],
      [t('"보험 되나요?"', '"보험 되나요?" (bo-heom doe-na-yo)', '"보험 되나요?" (boheom doenayo)'), t('치료를 시작하기 전에 꼭 물어보세요. 보험이 안 되는 치료는 치과마다 값이 다릅니다.', 'Có bảo hiểm không? Hãy hỏi trước khi điều trị. Dịch vụ không có bảo hiểm mỗi nơi một giá.', 'Is it covered? Always ask before treatment. Prices for uninsured treatment differ by clinic.')],
      [t('"전부 얼마예요?"', '"전부 얼마예요?" (jeon-bu eol-ma-ye-yo)', '"전부 얼마예요?" (jeonbu eolmayeyo)'), t('끝날 때까지 드는 돈을 종이에 적어 달라고 하세요.', 'Tất cả bao nhiêu tiền? Nhờ họ ghi ra giấy tổng số tiền đến khi xong.', 'How much in total? Ask them to write down the full cost.')],
      [t('값을 미리 비교합니다', 'So sánh giá trước', 'Compare prices first'), t("건강보험심사평가원 누리집이나 '건강e음' 앱에서 병원별 비급여 가격을 볼 수 있습니다.", "Có thể xem giá dịch vụ không bảo hiểm của từng nơi trên trang HIRA hoặc ứng dụng '건강e음'.", "You can see each clinic's uninsured prices on the HIRA website or the '건강e음' app.")],
    ],
    src: [['국민건강보험공단 — 스케일링 건강보험', 'https://www.nhis.or.kr/static/alim/paper/oldpaper/202209/sub/06.html'], ['정책브리핑 — 비급여 진료비용 공개제도', 'https://www.korea.kr/news/policyNewsView.do?newsId=148972680']],
  },
  {
    id: 'send-parcel', cat: 'transit', photo: '/photos/tips/post.webp',
    title: t('우체국에서 고향으로 물건 보내기', 'Gửi đồ về quê ở bưu điện', 'Send a parcel home from the post office'),
    sub: t('EMS 접수 순서', 'Các bước gửi EMS', 'How EMS works'),
    steps: [
      [t('보낼 수 있는 물건인지 봅니다', 'Xem đồ có gửi được không', 'Check you can send it'), t('나라마다 못 보내는 물건이 다릅니다. 인터넷우체국(ems.epost.go.kr)이나 우체국 1588-1300에 먼저 물어보세요.', 'Mỗi nước cấm một số đồ khác nhau. Hãy xem ems.epost.go.kr hoặc hỏi bưu điện 1588-1300 trước.', 'Banned items differ by country. Check ems.epost.go.kr or ask the post office at 1588-1300 first.')],
      [t('이름과 주소는 영어로', 'Tên và địa chỉ viết bằng chữ La-tinh', 'Write names and addresses in English'), t('받는 사람 전화번호도 적습니다.', 'Ghi cả số điện thoại người nhận (chữ La-tinh, không cần dấu).', 'Add the phone number of the person receiving it.')],
      [t('물건 이름과 값을 정확히', 'Ghi đúng tên và giá món đồ', 'List contents and value correctly'), t('세관이 보는 내용입니다. 틀리면 늦어질 수 있고, 비싼 물건은 받는 나라에서 세금이 나올 수 있습니다.', 'Hải quan sẽ xem nội dung này. Ghi sai có thể bị chậm; đồ đắt tiền có thể bị tính thuế ở nước nhận.', 'Customs reads this. Mistakes can cause delays, and expensive items may be taxed on arrival.')],
      [t('인터넷으로 먼저 쓰면 5% 할인', 'Khai trước trên mạng giảm 5%', '5% off if you fill it in online first'), t("인터넷우체국에서 '스마트접수'를 하고 가면 창구에서도 빨리 끝납니다. 무게는 보통 30kg까지이고 나라마다 다릅니다.", "Khai '스마트접수' trên mạng trước thì ở quầy cũng nhanh hơn. Thường tối đa 30kg, tùy từng nước.", "Use '스마트접수' online first and the counter is faster too. The limit is usually 30 kg but depends on the country.")],
    ],
    src: [['우정사업본부 인터넷우체국 — 국제우편 스마트접수', 'https://ems.epost.go.kr/front.SmEmsApply1100s.postal'], ['우정사업본부 인터넷우체국 — EMS 안내', 'https://ems.epost.go.kr/front.Introduction04.postal']],
  },
  {
    id: 'cafe-korean', cat: 'work', photo: '/photos/jobs/cafe-4.webp', go: 'part',
    title: t('카페에서 주문 받을 때 쓰는 말', 'Câu nói khi nhận gọi món ở quán cà phê', 'Taking orders at a cafe in Korean'),
    sub: t('처음 일주일에 외울 다섯 문장', 'Năm câu nên thuộc trong tuần đầu', 'Five phrases for your first week'),
    steps: [
      [t('따뜻한 거요, 차가운 거요?', '따뜻한 거요, 차가운 거요? (tta-tteut-han geo-yo, cha-ga-un geo-yo)', '따뜻한 거요, 차가운 거요? (ttatteuthan geoyo, chagaun geoyo)'), t('뜨거운 음료인지 얼음이 든 음료인지 물어봅니다.', 'Quý khách dùng nóng hay lạnh?', 'Hot or iced?')],
      [t('드시고 가세요, 가져가세요?', '드시고 가세요, 가져가세요? (deu-si-go ga-se-yo, ga-jyeo-ga-se-yo)', '드시고 가세요, 가져가세요? (deusigo gaseyo, gajyeogaseyo)'), t('매장에서 마시는지 들고 가는지 물어봅니다.', 'Dùng tại quán hay mang đi?', 'For here or to go?')],
      [t('사이즈는 어떻게 드릴까요?', '사이즈는 어떻게 드릴까요? (sa-i-jeu-neun eo-tteo-ke deu-ril-kka-yo)', '사이즈는 어떻게 드릴까요? (saijeuneun eotteoke deurilkkayo)'), t('컵 크기를 물어봅니다.', 'Quý khách lấy cỡ nào?', 'What size would you like?')],
      [t('카드 여기 꽂아 주세요', '카드 여기 꽂아 주세요 (ka-deu yeo-gi kko-ja ju-se-yo)', '카드 여기 꽂아 주세요 (kadeu yeogi kkoja juseyo)'), t('카드로 낼 때 기계를 가리키며 말합니다.', 'Xin cắm thẻ vào đây — vừa nói vừa chỉ máy.', 'Please insert your card here — point at the machine.')],
      [t('음료 나왔습니다', '음료 나왔습니다 (eum-nyo na-wat-seum-ni-da)', '음료 나왔습니다 (eumnyo nawatseumnida)'), t('음료가 다 됐을 때 번호와 함께 부릅니다.', 'Đồ uống đã xong — gọi kèm số thứ tự.', 'Your drink is ready — call it with the order number.')],
    ],
    src: [],
  },
]
export const CATS = (['work', 'home', 'hospital', 'transit', 'visa', 'money'] as Cat[]).filter((c) => TIPS.some((x) => x.cat === c))
/** 같이 보면 좋은 글: 같은 주제 먼저 */
export const related = (x: Tip, n = 3) => [...TIPS.filter((y) => y.id !== x.id)].sort((a, b) => Number(b.cat === x.cat) - Number(a.cat === x.cat)).slice(0, n)

const ui = {
  ko: { title: '생활 꿀팁', all: '전체', work: '일', home: '집·이사', hospital: '병원', transit: '교통·우편', visa: '비자·서류', money: '돈', more: '같이 보면 좋은 글', wonder: '더 궁금하면', ask: '질문하기', checked: '확인한 곳', date: '자료를 확인한 날', gone: '글을 찾을 수 없어요.', pages: '쪽 번호', prev: '이전', next: '다음', photoSrc: '사진 출처', note: '제도와 금액은 바뀔 수 있어요. 중요한 일은 위 기관에 한 번 더 확인하세요.', goHospital: '내 말이 되는 병원', goHospitalS: '언어와 진료과로 찾기', goPart: '알바 찾기', goPartS: '지역과 하는 일로 고르기', goFull: '직장 찾기', goFullS: '공장·회사 일자리 보기', goRoom: '방 찾기', goRoomS: '동네와 월세로 고르기' },
  vi: { title: 'Mẹo sống', all: 'Tất cả', work: 'Việc làm', home: 'Nhà ở', hospital: 'Bệnh viện', transit: 'Đi lại · Bưu điện', visa: 'Visa · Giấy tờ', money: 'Tiền', more: 'Bài nên đọc thêm', wonder: 'Muốn hỏi thêm?', ask: 'Đặt câu hỏi', checked: 'Nguồn đã kiểm tra', date: 'Ngày kiểm tra', gone: 'Không tìm thấy bài viết.', pages: 'Số trang', prev: 'Trước', next: 'Sau', photoSrc: 'Nguồn ảnh', note: 'Quy định và số tiền có thể thay đổi. Việc quan trọng hãy hỏi lại các cơ quan ở trên.', goHospital: 'Bệnh viện nói tiếng của bạn', goHospitalS: 'Tìm theo ngôn ngữ và khoa', goPart: 'Tìm việc làm thêm', goPartS: 'Chọn theo khu vực và công việc', goFull: 'Tìm việc chính thức', goFullS: 'Xem việc ở nhà máy, công ty', goRoom: 'Tìm phòng', goRoomS: 'Chọn theo khu vực và tiền thuê' },
  en: { title: 'Tips', all: 'All', work: 'Work', home: 'Housing', hospital: 'Hospital', transit: 'Transit · Post', visa: 'Visa · Papers', money: 'Money', more: 'Read next', wonder: 'Still wondering?', ask: 'Ask a question', checked: 'Checked with', date: 'Date checked', gone: 'Article not found.', pages: 'Pages', prev: 'Previous', next: 'Next', photoSrc: 'Photo credits', note: 'Rules and amounts can change. For anything important, check again with the offices above.', goHospital: 'Hospitals in your language', goHospitalS: 'Search by language and department', goPart: 'Find part-time work', goPartS: 'Choose by area and job', goFull: 'Find a full-time job', goFullS: 'Factory and company jobs', goRoom: 'Find a room', goRoomS: 'Choose by area and rent' },
} satisfies Record<Lang, Record<string, string>>
export const tipText = (l: Lang) => ui[l]
