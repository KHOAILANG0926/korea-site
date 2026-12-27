// 서비스(블록) 목록은 여기 한 곳. 새 서비스 = blocks/<이름>/ 폴더를 만들고 아래에 한 줄 추가. 다른 파일은 고치지 않는다.
import type { BlockDef } from '../platform/blocks'
import { registerMessages } from '../platform/i18n'
import { chatBlock } from '../blocks/chat'
import { financeBlock } from '../blocks/finance'
import { hospitalBlock } from '../blocks/hospital'
import { jobsBlock } from '../blocks/jobs'
import { livingBlock } from '../blocks/living'
import { mainBlock } from '../blocks/main'
import { favoritesBlock, meBlock, noticesBlock } from '../blocks/me'
import { plazaBlock } from '../blocks/plaza'
import { qnaBlock } from '../blocks/qna'
import { tipsBlock } from '../blocks/tips'

// 탭 순서 = 이 배열 순서
export const BLOCKS: BlockDef[] = [mainBlock, jobsBlock, livingBlock, plazaBlock, financeBlock, hospitalBlock, tipsBlock, qnaBlock, chatBlock, meBlock, favoritesBlock, noticesBlock]

// 블록이 가져온 글자를 번역 장부에 등록(시작할 때 한 번).
BLOCKS.forEach((b) => b.messages && registerMessages(b.messages))
