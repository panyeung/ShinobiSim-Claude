/** 界面上关于血继的话：只说看的人知道的那部分。 */
import type { Sim } from '../engine/sim';
import { BLOODS, type Blood, type Person, type World } from '../engine/types';
import { BLOOD, BLOOD_RATE, bloodKnown, complete, omenStage } from '../engine/systems/blood';

/** 此人页面上的「血继」一栏；看的人不知道时是 null。 */
export function bloodText(sim: Sim, viewer: Person | null, person: Person): string | null {
  if (bloodKnown(sim, viewer, person)) return `${BLOOD[person.blood!].name}（${person.fused === null ? '未觉醒' : '已觉醒'}）`;
  // 自己才刚听长辈提起时，还叫不出名字。
  return viewer?.id === person.id && omenStage(person, sim.age(person)) === 1 ? '长辈说血里有些不一样' : null;
}

/** 修行页上对自己的提示。 */
export function bloodNote(sim: Sim, me: Person): string | null {
  if (me.blood === null) return null;
  if (me.fused !== null) return `你已觉醒${BLOOD[me.blood].name}之血继。血继招式靠修习忍术自悟，或请同一脉的觉醒者传授。`;
  const stage = omenStage(me, sim.age(me));
  if (stage === 0) return null;
  if (stage === 1) return '长辈提过，家里的血和别人不太一样。';
  const sign = `修行时偶尔${BLOOD[me.blood].omen}。`;
  if (!complete(me)) return `${sign}可你身上只显出一种属性，这份血多半要到子女身上才见分晓。`;
  return stage === 2 ? `${sign}忍术火候还浅。` : `${sign}两种气息像是要合到一处了。继续修习忍术，总有一天会开；恶战里九死一生时偶尔也会，但不值得拿命去赌。`;
}

/** 相看对象旁的一行：知道对方或自己带血继时，说子女大致的希望。 */
export function bloodMatch(sim: Sim, me: Person, other: Person): string | null {
  const theirs = bloodKnown(sim, me, other) ? other.blood : null;
  const mine = bloodText(sim, me, me) !== null ? me.blood : null;
  if (theirs === null && mine === null) return null;
  const chance = theirs !== null && mine !== null ? BLOOD_RATE.both : BLOOD_RATE.one;
  return `${theirs === null ? '' : `身负${BLOOD[theirs].name}之血继。`}子女约有${chance}%承继血继。`;
}

/** 哪一族的血里藏着哪一种：世人只传姓氏，不传是谁。取每一脉最早带着它的那个有家族的人。 */
export function bloodHouses(world: World): { blood: Blood; clan: string }[] {
  return BLOODS.flatMap((blood) => {
    const first = world.people.find((person) => person.blood === blood && person.clan !== null);
    return first === undefined ? [] : [{ blood, clan: first.clan! }];
  });
}

/** 怎样觉醒，说给想追这条路的人听。 */
export const BLOOD_WAY = `要觉醒，得生来带着血继（以这两家的人开局，或与他们成家看子女），两种属性齐备，满 ${BLOOD_RATE.age / 12} 岁，忍术经验 ${BLOOD_RATE.ninjutsu}，之后勤修忍术，有人年深日久忽然就开了。恶战里九死一生偶尔也会，但不值得拿命去赌。`;
