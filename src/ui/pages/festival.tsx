import type { JSX } from 'preact';
import { familyHere, FESTIVAL_CHOICES, festivalFor, mourned, teamHere, type FestivalChoice } from '../../engine/systems/festival';
import { Do, Section, useWorld } from '../parts';

const LABEL: Record<FestivalChoice, [string, string]> = {
  family: ['陪伴侣和孩子', '彼此更亲近，压力减轻'],
  team: ['和队友同游', '彼此更亲近、更信任'],
  contest: ['上台比武助兴', '赢了多长些名声，输了也有一点'],
  stall: ['摆个摊', '向镇上挣几文钱'],
  mourn: ['祭奠故人', '压力减得最多'],
  stroll: ['独自看看热闹', '压力减轻一些'],
};

export function FestivalSection(): JSX.Element | null {
  const { sim, me, names } = useWorld();
  if (me === null) return null;
  const held = festivalFor(sim, me);
  if (held === undefined) return null;
  const done = sim.acted(`festival:${me.id}`);
  const dead = mourned(sim, me);
  const shown = FESTIVAL_CHOICES.filter((choice) => (choice === 'family' ? familyHere(sim, me).length > 0 : choice === 'team' ? teamHere(sim, me).length > 0 : choice === 'mourn' ? dead !== undefined : true));
  return (
    <Section id="festival" title={`节庆：${held.festival.name}`}>
      <p class="prose">{held.festival.desc}</p>
      {held.state === 'cancelled' && <p>{names.settlement(held.settlement.id)}所在的国家正在打仗，今年停办。</p>}
      {held.state === 'plain' && <p>{held.why === 'fever' ? '这一带闹着疫病' : '镇上缺粮'}，今年从简：没有擂台和摊位，其余的好处减半。</p>}
      {held.state !== 'cancelled' && (done ? <p class="muted">这个节你已经过过了。</p> : (
        <ul class="fete">{shown.map((choice) => (
          <li key={choice}><Do command={{ type: 'festival', choice }}>{LABEL[choice][0]}{choice === 'mourn' && `（${dead!.name}）`}</Do><span>{LABEL[choice][1]}</span></li>
        ))}</ul>
      ))}
    </Section>
  );
}
