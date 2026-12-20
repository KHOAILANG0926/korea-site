# 광장 3D v2 인계 (2026-12-20, 미완성)
개발자가 별도 Codex 세션에서 작업 중일 수 있어 기존 #142 브랜치를 건드리지 않고 별도 인계 브랜치에만 저장한다. 운영 배포·병합·DB 반영 금지. 이 브랜치는 사용자 검토용 미리보기가 아니다.

## 요구
- 대표 확정 원본 `public/design/main-bg.webp`의 서울 미니어처 구도와 따뜻한 질감, 중앙 나무·저층 상가·강·다리·서울타워. 일본 골목 디자인 복제 아님. 원본 변경 금지.
- 500m×500m는 후보 규모, 50m 구역 로딩. 한글 간판은 이름, 주소는 지도. 실제 서울 날씨/한국 시간, 날씨 환경음·보행 소리, 360도 조작.
- 실제 회원의 집 이름/꾸미기/방문, 권한은 기존 인증·차단·메신저 재사용. DB 마이그레이션 및 RLS 승인·시험 전 운영 적용 금지. JOBI 무관.

## 현재 코드
- `src/blocks/plaza/demo`: 500m 논리 지도·구역 로딩, 도형 대신 Blender 나무 GLB, CC0 실사 텍스처(아래), 한글 간판, 샘플 주택/상가 출입, 조이스틱·관성·헤드밥, 효과음, 지도, 날씨 효과.
- `api/plaza-weather.js`: 키 없이 서울 김포공항 최신 METAR 관측을 받아 캐싱. 관측 지연·실패를 '미확인' 처리. 도심 한 지점의 정밀한 강우가 아님.
- 집 꾸미기는 현재 테마 변경·이름·출입 설정 체험만(메모리). 실제 회원 소유권, 서버 저장, 가구 배치, 방문자의 실제 권한, 외부 간판 재동기화, 실시간 사용자/메신저는 미완료. 샘플을 운영 데이터와 섞지 않는다.
- Blender 4.3.2: `blender -b -t 4 --python scripts/plaza-assets/tree.py` 뒤 `gltfpack -i public/design/plaza/tree.glb -o tree-packed.glb -cc -kn`으로 압축 후 교체. 빛은 정적 그림자/텍스처/vertex color 기반 근사이며 영상 수준의 완전한 baked GI 아님.
- CC0 텍스처 원본: https://polyhaven.com/a/plastered_wall , https://polyhaven.com/a/cobblestone_pavement ; 라이선스 https://polyhaven.com/license . 1K diffuse/nor_gl을 512 WebP로 변환하고 diffuse 색감 보정. 원본 다운로드 경로 dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{asset}/{asset}_{diff|nor_gl}_1k.jpg.
- 기상 API 문서 https://aviationweather.gov/data/api/ . RKSS JSON 실응답 직접 확인. API 추가 과금/예약 없음. 실제 브라우저 배포에서 엔드포인트 확인 전.

## 검증 및 남은 결함
- [직접 확인] 타입/경계 검사, 빌드; 개발 중간 대상 시험 8개 통과. 마지막 수정을 포함한 빌드 성공. Chromium 소프트웨어 렌더링으로 중간 화면 확인, 압축 메시 좌표 문제 수정. 후속 나무 밀도·하늘 클리핑 수정 후 실기기/완성 화면 재검증 전. 대각선/경계/기상 파싱 단위 시험 존재.
- [미확인] 사용자 요구 디자인 수준, 500m 통과 및 모바일 GPU 성능, 방문/꾸밈 장기 저장, 실제 API/소리/비눈/낮밤 배포 동작. 3D JS 청크 약 715kB (gzip 189kB); 모바일 성능 최적화 및 모델 LOD 필요.
- 디자인 자체를 평가할 수준에서만 대표에게 링크 제공. 중간 빌드나 내부 디버깅 화면 보내지 않는다. 기존 #142·#59·#48, 회원·메신저·일자리·DB·main-bg.webp 수정하지 않는다.
