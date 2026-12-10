// 이용약관·개인정보 처리방침 초안(한국어·베트남어·영어). 법률 검토 전 초안이며 화면에 그렇게 표시한다.
// 항목은 일반적인 서비스 기준: 수집 항목은 실제 회원 정보(profiles)와 같게 유지한다.
type Sec = { h: string; p: string }
export const LEGAL: Record<'terms' | 'privacy', Record<'ko' | 'vi' | 'en', { title: string; secs: Sec[] }>> = {
  terms: {
    ko: { title: '이용약관', secs: [
      { h: '1. 목적', p: '이 약관은 서비스 이용 조건과 회원·서비스의 권리·의무를 정합니다.' },
      { h: '2. 회원 가입', p: '만 14세 이상이면 이메일, Google 또는 Zalo 계정으로 가입할 수 있습니다. 거짓 정보로 가입하면 이용이 제한될 수 있습니다.' },
      { h: '3. 회원의 의무', p: '타인의 정보 도용, 불법·허위 게시, 다른 회원 괴롭힘, 서비스 운영 방해를 해서는 안 됩니다.' },
      { h: '4. 게시물', p: '회원이 올린 글·사진의 책임은 회원에게 있으며, 법령·약관 위반 게시물은 숨기거나 삭제할 수 있습니다.' },
      { h: '5. 이용 제한·탈퇴', p: '약관 위반 시 이용이 정지될 수 있습니다. 회원은 계정 관리 화면에서 언제든 탈퇴(계정 삭제)할 수 있습니다.' },
      { h: '6. 면책', p: '서비스는 회원 간 연결을 돕는 플랫폼이며, 회원 간 거래·계약의 결과에 대해 법령이 허용하는 범위에서 책임이 제한됩니다.' },
    ] },
    vi: { title: 'Điều khoản sử dụng', secs: [
      { h: '1. Mục đích', p: 'Điều khoản này quy định điều kiện sử dụng dịch vụ cùng quyền và nghĩa vụ của thành viên và dịch vụ.' },
      { h: '2. Đăng ký', p: 'Người từ 14 tuổi trở lên có thể đăng ký bằng email, Google hoặc Zalo. Đăng ký bằng thông tin sai sự thật có thể bị hạn chế sử dụng.' },
      { h: '3. Nghĩa vụ của thành viên', p: 'Không được mạo danh, đăng nội dung trái pháp luật hoặc sai sự thật, quấy rối thành viên khác hay cản trở hoạt động của dịch vụ.' },
      { h: '4. Nội dung đăng tải', p: 'Thành viên chịu trách nhiệm về bài viết và hình ảnh của mình; nội dung vi phạm pháp luật hoặc điều khoản có thể bị ẩn hoặc xóa.' },
      { h: '5. Hạn chế và xóa tài khoản', p: 'Vi phạm điều khoản có thể bị tạm khóa. Thành viên có thể xóa tài khoản bất cứ lúc nào trong phần quản lý tài khoản.' },
      { h: '6. Miễn trừ', p: 'Dịch vụ là nền tảng kết nối thành viên; trách nhiệm về giao dịch giữa các thành viên được giới hạn trong phạm vi pháp luật cho phép.' },
    ] },
    en: { title: 'Terms of Service', secs: [
      { h: '1. Purpose', p: 'These terms set the conditions of use and the rights and duties of members and the service.' },
      { h: '2. Registration', p: 'Anyone aged 14 or older can sign up with email, Google or Zalo. Signing up with false information may lead to restrictions.' },
      { h: '3. Member duties', p: 'Do not impersonate others, post unlawful or false content, harass other members, or interfere with the service.' },
      { h: '4. Content', p: 'Members are responsible for what they post; content that violates the law or these terms may be hidden or removed.' },
      { h: '5. Restrictions and deletion', p: 'Violations may lead to suspension. Members can delete their account at any time in account settings.' },
      { h: '6. Disclaimer', p: 'The service is a platform connecting members; liability for dealings between members is limited to the extent permitted by law.' },
    ] },
  },
  privacy: {
    ko: { title: '개인정보 처리방침', secs: [
      { h: '1. 수집 항목', p: '필수: 이메일(또는 Google·Zalo 계정 식별자), 닉네임, 거주 국가, 사용 언어. 선택: 프로필 사진, 국적, 휴대전화 번호, 마케팅 수신 동의.' },
      { h: '2. 이용 목적', p: '회원 식별·로그인, 서비스 제공(대화·등록물), 부정 이용 방지, 공지 전달. 마케팅 수신은 동의한 경우에만 사용합니다.' },
      { h: '3. 보관·파기', p: '회원 탈퇴(계정 삭제) 시 프로필·대화·등록물 등 본인 자료를 함께 삭제합니다. 법령상 보관 의무가 있는 정보는 해당 기간 보관합니다.' },
      { h: '4. 제3자 제공·위탁', p: '법령에 근거하지 않고 제3자에게 제공하지 않습니다. 서비스 운영을 위해 인증·데이터베이스·호스팅 사업자(Supabase, Vercel 등)에 처리를 위탁합니다.' },
      { h: '5. 이용자의 권리', p: '내 정보 화면에서 열람·수정하고, 계정 관리 화면에서 마케팅 수신 철회와 계정 삭제를 할 수 있습니다.' },
      { h: '6. 문의', p: '개인정보 관련 문의처는 서비스 시작 전에 확정해 이 항목에 적습니다.' },
    ] },
    vi: { title: 'Chính sách bảo mật', secs: [
      { h: '1. Thông tin thu thập', p: 'Bắt buộc: email (hoặc mã định danh tài khoản Google/Zalo), biệt danh, quốc gia cư trú, ngôn ngữ. Tùy chọn: ảnh đại diện, quốc tịch, số điện thoại, đồng ý nhận tin tiếp thị.' },
      { h: '2. Mục đích sử dụng', p: 'Nhận diện thành viên và đăng nhập, cung cấp dịch vụ (trò chuyện, bài đăng), ngăn chặn lạm dụng, gửi thông báo. Tin tiếp thị chỉ gửi khi bạn đồng ý.' },
      { h: '3. Lưu trữ và xóa', p: 'Khi xóa tài khoản, hồ sơ, tin nhắn và bài đăng của bạn được xóa cùng. Thông tin phải lưu theo luật sẽ được giữ trong thời hạn tương ứng.' },
      { h: '4. Cung cấp cho bên thứ ba', p: 'Không cung cấp cho bên thứ ba nếu không có căn cứ pháp luật. Việc xử lý được ủy thác cho nhà cung cấp xác thực, cơ sở dữ liệu và lưu trữ (Supabase, Vercel, v.v.).' },
      { h: '5. Quyền của bạn', p: 'Xem và sửa thông tin ở màn hình thông tin cá nhân; rút lại đồng ý nhận tin và xóa tài khoản ở phần quản lý tài khoản.' },
      { h: '6. Liên hệ', p: 'Đầu mối liên hệ về dữ liệu cá nhân sẽ được xác định và ghi vào mục này trước khi ra mắt.' },
    ] },
    en: { title: 'Privacy Policy', secs: [
      { h: '1. Data we collect', p: 'Required: email (or Google/Zalo account ID), nickname, country of residence, language. Optional: profile photo, nationality, phone number, marketing consent.' },
      { h: '2. How we use it', p: 'Identifying members and signing in, providing the service (chats, posts), preventing abuse, sending notices. Marketing is sent only with your consent.' },
      { h: '3. Retention and deletion', p: 'When you delete your account, your profile, chats and posts are deleted with it. Data we must keep by law is kept for the required period.' },
      { h: '4. Sharing and processors', p: 'We do not share data with third parties without a legal basis. Processing is entrusted to authentication, database and hosting providers (Supabase, Vercel, etc.).' },
      { h: '5. Your rights', p: 'View and edit your data on the profile screen; withdraw marketing consent and delete your account in account settings.' },
      { h: '6. Contact', p: 'The privacy contact will be finalized and listed here before launch.' },
    ] },
  },
}
