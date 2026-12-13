import { registerMessages } from '../i18n'

/** 급여 환산·공고 번역·환율 관리 글자(platform 공용, 시작할 때 한 번 등록). */
registerMessages({
  ko: {
    'wage.label': '급여(숫자)', 'wage.unit': '급여 단위', 'wage.unit.hour': '시급', 'wage.unit.day': '일급', 'wage.unit.month': '월급', 'wage.unit.year': '연봉',
    'wage.approx': '≈ {v}', 'wage.rateAt': '{d} 환율 기준',
    'listing.translate': '번역 보기', 'listing.original': '원문 보기', 'listing.translateLogin': '번역은 로그인 후 볼 수 있습니다.',
    'admin.rates': '환율(급여 동 환산)', 'admin.rateCur': '통화(예: KRW)', 'admin.rateVnd': '1단위 = 동', 'admin.rateSource': '출처', 'admin.rateSave': '환율 저장', 'admin.rateBad': '통화 3글자(동 제외)와 0보다 큰 숫자를 넣어 주세요.',
  },
  vi: {
    'wage.label': 'Lương (số)', 'wage.unit': 'Đơn vị lương', 'wage.unit.hour': 'Theo giờ', 'wage.unit.day': 'Theo ngày', 'wage.unit.month': 'Theo tháng', 'wage.unit.year': 'Theo năm',
    'wage.approx': '≈ {v}', 'wage.rateAt': 'Theo tỷ giá ngày {d}',
    'listing.translate': 'Xem bản dịch', 'listing.original': 'Xem bản gốc', 'listing.translateLogin': 'Đăng nhập để xem bản dịch.',
    'admin.rates': 'Tỷ giá (quy đổi lương sang đồng)', 'admin.rateCur': 'Tiền tệ (vd: KRW)', 'admin.rateVnd': '1 đơn vị = đồng', 'admin.rateSource': 'Nguồn', 'admin.rateSave': 'Lưu tỷ giá', 'admin.rateBad': 'Nhập mã tiền tệ 3 chữ (trừ VND) và số lớn hơn 0.',
  },
  en: {
    'wage.label': 'Wage (number)', 'wage.unit': 'Wage unit', 'wage.unit.hour': 'Hourly', 'wage.unit.day': 'Daily', 'wage.unit.month': 'Monthly', 'wage.unit.year': 'Yearly',
    'wage.approx': '≈ {v}', 'wage.rateAt': 'Rate as of {d}',
    'listing.translate': 'Show translation', 'listing.original': 'Show original', 'listing.translateLogin': 'Sign in to see the translation.',
    'admin.rates': 'Exchange rates (wage in VND)', 'admin.rateCur': 'Currency (e.g. KRW)', 'admin.rateVnd': '1 unit = VND', 'admin.rateSource': 'Source', 'admin.rateSave': 'Save rate', 'admin.rateBad': 'Enter a 3-letter currency (not VND) and a number above 0.',
  },
})
