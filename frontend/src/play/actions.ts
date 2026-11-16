import type { AdCard, ParentMessage } from './types';

export type PostToParent = (message: ParentMessage) => void;

/** 상품 카드 클릭: 둘러보기 미션을 먼저 기록(기회·클릭 집계)한 뒤 부모 창을 상품 페이지로 옮긴다. */
export async function handleAdClick(
  api: { browse: (creativeId: number) => Promise<{ linkUrl: string }> },
  card: AdCard,
  post: PostToParent,
) {
  let url = card.linkUrl;
  try {
    url = (await api.browse(card.id)).linkUrl;
  } catch {
    // 기록에 실패해도 이동은 막지 않는다.
  }
  post({ source: 'saero-game', type: 'navigate', url });
}
