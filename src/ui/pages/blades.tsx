import type { JSX } from 'preact';
import { members, SWORDS, swordOf } from '../../engine/systems/blades';
import type { Person } from '../model';
import { swordPicture } from '../image-spec';
import { Picture } from '../picture';
import { Do, PersonLink, Section, useWorld } from '../parts';

/** 诸国页：名刀众的七席。 */
export function BladeSection({ me }: { me: Person | null }): JSX.Element | null {
  const { world, names } = useWorld();
  const state = world.blades;
  if (state === undefined) return null;
  const nation = world.nations.find((item) => item.id === state.nation)?.name ?? '旧国';
  const seated = members(world).length;
  const mine = me === null ? -1 : swordOf(world, me)!;
  return (
    <Section title="名刀众" id="blades">
      <Picture kind="organizations" id="blades" />
      <p class="muted">{state.disbanded === undefined ? `${nation}的刀手组织，七席，现有 ${seated} 人。空席由村里考选，刀随席位传。` : '名刀众已经散了。手里有刀的本国中忍可以重开。'}打赢持刀的人可以夺刀。</p>
      <ul class="rows">{SWORDS.map((sword, index) => {
        const { holder, member, lost } = state.swords[index];
        return (
          <li key={sword.name}>
            <Picture kind="swords" id={swordPicture(index)} />
            <span><strong>{sword.name}</strong><small>{sword.desc}</small>
              <small>{holder !== null ? <><PersonLink id={holder} />{member ? '在席' : '带刀在外'}</> : lost !== undefined ? `流落在${names.place(lost)}` : '收在刀库'}</small></span>
            {me !== null && lost === me.loc && <Do command={{ type: 'bladeSeek' }}>寻刀</Do>}
          </li>
        );
      })}</ul>
      {me !== null && <div class="actions">
        {state.disbanded === undefined && mine < 0 && me.nation === state.nation && <Do command={{ type: 'bladeApply' }} tone="main">参加考选</Do>}
        {state.disbanded === undefined && mine >= 0 && <Do command={{ type: 'bladeReturn' }} confirm="把刀交回刀库？">交回「{SWORDS[mine].name}」</Do>}
        {state.disbanded !== undefined && mine >= 0 && <Do command={{ type: 'bladeRebuild' }} tone="main">重开名刀众</Do>}
      </div>}
    </Section>
  );
}
