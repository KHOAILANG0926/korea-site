// 질문/답변 화면의 글자(대표 2026-12-27 시안)와 주제 사진.
import type { Lang } from '../../platform/i18n'
import type { QnaTopic } from '../../platform/data/types'
const ko = {
  title: '질문/답변', ph: '궁금한 것을 찾아보세요. 베트남어로 써도 됩니다', find: '찾기', ask: '질문하기', all: '전체', work: '일·알바', visa: '비자·서류', home: '방·계약', health: '병원·보험', money: '돈·송금', korean: '한국어', life: '생활',
  count: '답변 {n}', wait: '답을 기다려요', open: '답을 기다리는 질문', none: '아직 질문이 없어요', noneS: '첫 질문을 올려 보세요. 내 말로 쓰면 다른 사람에게는 번역되어 보입니다.', noHit: '맞는 질문이 없어요', noHitS: '직접 물어보면 아는 사람이 답해 줍니다.', loading: '불러오는 중…', fail: '불러오지 못했어요.', retry: '다시 시도', pages: '쪽 번호', prev: '이전', next: '다음',
  hosp: '내 말이 되는 병원', hospS: '질문하기 전에 바로 찾아보세요', part: '알바 찾기', partS: '지역과 하는 일로 고르세요', tips: '생활 꿀팁', tipsS: '처음 한국에 왔을 때 필요한 것들',
  gone: '질문을 찾을 수 없어요.', answers: '답변', best: '질문한 사람이 고른 답', helpful: '도움 됐어요', pick: '이 답 고르기', unpick: '고른 답 취소', aPh: '답변을 써 주세요. 편한 말로 쓰면 자동으로 번역됩니다', send: '답변 올리기', login: '로그인하고 답변하기', similar: '비슷한 질문', auto: '자동 번역한 글입니다', orig: '원문 보기', trans: '번역 보기', remove: '내리기', removeAsk: '이 글을 내릴까요? 다른 사람에게 더 이상 보이지 않습니다.', sample: '참고 사진',
  fTopic: '무엇에 대한 질문인가요?', fTitle: '질문', fTitlePh: '한 문장으로 써 주세요', fBody: '자세한 이야기', fBodyPh: '지금 상황을 알려 주면 더 좋은 답을 받을 수 있어요', fPhoto: '사진(없어도 됩니다)', submit: '질문 올리기', short: '질문을 네 글자 이상 써 주세요.', priv: '전화번호, 등록증 번호, 계좌번호는 쓰지 마세요. 누구나 볼 수 있어요.', many: '오늘은 더 올릴 수 없어요. 내일 다시 해 주세요.', note: '회원이 쓴 글이라 틀릴 수 있어요. 비자·돈·병원 일은 1345나 해당 기관에 한 번 더 확인하세요.',
}
export type QnaKey = keyof typeof ko
const vi: Record<QnaKey, string> = {
  title: 'Hỏi đáp', ph: 'Tìm điều bạn muốn biết, viết bằng tiếng Việt cũng được', find: 'Tìm', ask: 'Đặt câu hỏi', all: 'Tất cả', work: 'Việc làm', visa: 'Visa · Giấy tờ', home: 'Phòng · Hợp đồng', health: 'Bệnh viện · Bảo hiểm', money: 'Tiền · Chuyển tiền', korean: 'Tiếng Hàn', life: 'Đời sống',
  count: '{n} trả lời', wait: 'Đang chờ trả lời', open: 'Câu hỏi đang chờ trả lời', none: 'Chưa có câu hỏi nào', noneS: 'Hãy đặt câu hỏi đầu tiên. Bạn viết bằng tiếng của mình, người khác sẽ thấy bản dịch.', noHit: 'Không có câu hỏi phù hợp', noHitS: 'Hãy hỏi trực tiếp, người biết sẽ trả lời bạn.', loading: 'Đang tải…', fail: 'Không tải được.', retry: 'Thử lại', pages: 'Số trang', prev: 'Trước', next: 'Sau',
  hosp: 'Bệnh viện nói tiếng của bạn', hospS: 'Tìm ngay trước khi hỏi', part: 'Tìm việc làm thêm', partS: 'Chọn theo khu vực và công việc', tips: 'Mẹo sống', tipsS: 'Những điều cần biết khi mới đến Hàn Quốc',
  gone: 'Không tìm thấy câu hỏi.', answers: 'Trả lời', best: 'Người hỏi đã chọn', helpful: 'Hữu ích', pick: 'Chọn câu trả lời này', unpick: 'Bỏ chọn', aPh: 'Viết câu trả lời. Cứ viết bằng tiếng của bạn, hệ thống sẽ tự dịch', send: 'Gửi trả lời', login: 'Đăng nhập để trả lời', similar: 'Câu hỏi tương tự', auto: 'Bài đã được dịch tự động', orig: 'Xem bản gốc', trans: 'Xem bản dịch', remove: 'Gỡ xuống', removeAsk: 'Gỡ bài này xuống? Người khác sẽ không thấy nữa.', sample: 'Ảnh minh họa',
  fTopic: 'Bạn muốn hỏi về gì?', fTitle: 'Câu hỏi', fTitlePh: 'Viết trong một câu', fBody: 'Kể rõ hơn', fBodyPh: 'Cho biết tình huống của bạn để nhận câu trả lời tốt hơn', fPhoto: 'Ảnh (không bắt buộc)', submit: 'Đăng câu hỏi', short: 'Câu hỏi cần ít nhất 4 ký tự.', priv: 'Đừng viết số điện thoại, số thẻ đăng ký, số tài khoản. Ai cũng xem được.', many: 'Hôm nay bạn đã đăng quá nhiều. Hãy thử lại vào ngày mai.', note: 'Bài do thành viên viết nên có thể sai. Việc về visa, tiền, bệnh viện hãy hỏi lại 1345 hoặc cơ quan phụ trách.',
}
const en: Record<QnaKey, string> = {
  title: 'Q&A', ph: 'Search for anything, in your own language', find: 'Search', ask: 'Ask a question', all: 'All', work: 'Work', visa: 'Visa · Papers', home: 'Room · Lease', health: 'Hospital · Insurance', money: 'Money · Transfers', korean: 'Korean', life: 'Daily life',
  count: '{n} answers', wait: 'Waiting for an answer', open: 'Waiting for an answer', none: 'No questions yet', noneS: 'Ask the first one. Write in your own language and others will see a translation.', noHit: 'No matching question', noHitS: 'Ask it yourself and someone who knows will answer.', loading: 'Loading…', fail: 'Could not load.', retry: 'Try again', pages: 'Pages', prev: 'Previous', next: 'Next',
  hosp: 'Hospitals in your language', hospS: 'Look here before you ask', part: 'Find part-time work', partS: 'Choose by area and job', tips: 'Tips', tipsS: 'What you need when you first arrive',
  gone: 'Question not found.', answers: 'Answers', best: 'Chosen by the asker', helpful: 'Helpful', pick: 'Choose this answer', unpick: 'Undo choice', aPh: 'Write an answer. Use your own language; it is translated automatically', send: 'Post answer', login: 'Log in to answer', similar: 'Similar questions', auto: 'Translated automatically', orig: 'Show original', trans: 'Show translation', remove: 'Take down', removeAsk: 'Take this down? Others will no longer see it.', sample: 'Sample photo',
  fTopic: 'What is it about?', fTitle: 'Question', fTitlePh: 'Write it in one sentence', fBody: 'More details', fBodyPh: 'Tell us your situation to get a better answer', fPhoto: 'Photo (optional)', submit: 'Post question', short: 'Write at least 4 characters.', priv: 'Do not write phone, card or account numbers. Anyone can read this.', many: 'You have posted a lot today. Please try again tomorrow.', note: 'Written by members, so it may be wrong. For visa, money or hospital matters, check again with 1345 or the office in charge.',
}
export const qnaText = (l: Lang) => { const t = { ko, vi, en }[l]; return (k: QnaKey, n?: number) => (l === 'en' && k === 'count' && n === 1 ? '1 answer' : t[k].replace('{n}', String(n ?? ''))) }

/** 질문한 사람이 사진을 안 올렸을 때 보이는 주제 사진(출처는 각 폴더 SOURCES.md) */
const J = (n: string) => `/photos/jobs/${n}.webp`; const H = (n: string) => `/photos/hospitals/l/${n}.webp`; const T = (n: string) => `/photos/tips/${n}.webp`
const PHOTOS: Record<QnaTopic, string[]> = {
  work: [J('serving-5'), J('factory'), J('cafe-2'), J('warehouse'), J('kitchen-assist-3'), J('packing')], visa: [T('airport')], home: ['/photos/home/used.webp', J('cleaning')], health: [H('d53'), H('d01'), H('d12'), H('d54')],
  money: [T('bank'), T('won')], korean: [J('office'), J('serving-10')], life: [T('subway'), J('store'), T('post')],
}
/** 질문 번호로 고르므로 언제 봐도 같은 사진이다. */
export const topicPhoto = (topic: QnaTopic, id: string) => { const a = PHOTOS[topic]; let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return a[h % a.length] }
