import { registerMessages } from '../i18n'

/** 급여 환산·공고 번역·환율 관리 글자(platform 공용, 시작할 때 한 번 등록). */
registerMessages({
  ko: {
    'wage.label': '급여(숫자)', 'wage.unit': '급여 단위', 'wage.unit.hour': '시급', 'wage.unit.day': '일급', 'wage.unit.month': '월급', 'wage.unit.year': '연봉',
    'wage.approx': '≈ {v}', 'wage.rateAt': '{d} 환율 기준',
    'listing.translate': '번역 보기', 'listing.original': '원문 보기', 'listing.translatePaused': '이번 달 번역 한도에 도달해 새 번역을 잠시 멈췄습니다.', 'wage.rateSrc': '환율 출처',
    'admin.rates': '환율(급여 동 환산)', 'admin.rateAuto': '하루 한 번 서버가 자동 갱신합니다(ExchangeRate-API 무료 공개 환율).',
  },
  vi: {
    'wage.label': 'Lương (số)', 'wage.unit': 'Đơn vị lương', 'wage.unit.hour': 'Theo giờ', 'wage.unit.day': 'Theo ngày', 'wage.unit.month': 'Theo tháng', 'wage.unit.year': 'Theo năm',
    'wage.approx': '≈ {v}', 'wage.rateAt': 'Theo tỷ giá ngày {d}',
    'listing.translate': 'Xem bản dịch', 'listing.original': 'Xem bản gốc', 'listing.translatePaused': 'Đã đạt giới hạn dịch của tháng này, tạm dừng dịch mới.', 'wage.rateSrc': 'Nguồn tỷ giá',
    'admin.rates': 'Tỷ giá (quy đổi lương sang đồng)', 'admin.rateAuto': 'Máy chủ tự cập nhật mỗi ngày một lần (tỷ giá công khai miễn phí của ExchangeRate-API).',
  },
  en: {
    'wage.label': 'Wage (number)', 'wage.unit': 'Wage unit', 'wage.unit.hour': 'Hourly', 'wage.unit.day': 'Daily', 'wage.unit.month': 'Monthly', 'wage.unit.year': 'Yearly',
    'wage.approx': '≈ {v}', 'wage.rateAt': 'Rate as of {d}',
    'listing.translate': 'Show translation', 'listing.original': 'Show original', 'listing.translatePaused': 'This month\'s translation limit is reached; new translations are paused.', 'wage.rateSrc': 'Rate source',
    'admin.rates': 'Exchange rates (wage in VND)', 'admin.rateAuto': 'Updated automatically once a day by the server (free public rates from ExchangeRate-API).',
  },
})
