import type { Cast } from '../engine/life';

/** 人生事件牵涉的人，编辑器和写作说明共用。 */
export const CAST_NAMES: Record<Cast, string> = {
  child_nearby: '身边的孩子', master: '本领高出一倍的长辈', own_child: '自己的孩子', fallen: '伤病在身的生人', enemy: '有旧怨的人', pupil: '想学艺的少年', neighbour: '同省的任何成年人', friend: '信得过的成年人', successor: '子女、弟子或同族后辈', parent: '父母或照看自己的人', playmate: '年纪相仿的玩伴', wayfarer: '同路的人', teammate: '合练过组合忍术的队友',
};
