import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { ARTIFACT_VALUE, defaultPick, GEAR, grudgeRise, spoilValue, type Pick } from '../../engine/systems/gear';
import { goodsValue } from '../../engine/systems/supply';
import type { Spoil } from '../../engine/types';
import { percent } from '../text';
import { Check, Do, PersonLink, Section, useWorld } from '../parts';

/** 打赢以后挑东西：每件的价钱和会结多大的仇都摆在前面。 */
function Choose({ spoil }: { spoil: Spoil }): JSX.Element {
  const { sim, names } = useWorld();
  const [first] = useState<Pick>(() => defaultPick(sim, spoil));
  // 同样的东西可能有几件，按位置勾选。
  const [gear, setGear] = useState<boolean[]>(() => spoil.gear.map((id) => first.gear.includes(id)));
  const [coins, setCoins] = useState(first.coins);
  const [artifacts, setArtifacts] = useState<string[]>(first.artifacts);
  const picked = spoil.gear.filter((_, index) => gear[index]);
  const value = spoilValue(picked, coins ? spoil.coins : 0, artifacts.length) + (coins ? goodsValue(spoil.goods) : 0);
  return (
    <>
      <p><PersonLink id={spoil.from} />{spoil.killed ? '已经死了' : '被制住了'}，身上的东西由你挑。</p>
      {spoil.gear.map((id, index) => <Check key={index} label={`${GEAR[id].name}（值 ${GEAR[id].price}）`} value={gear[index]} onChange={(on) => setGear(gear.map((item, i) => (i === index ? on : item)))} />)}
      {(spoil.coins > 0 || spoil.goods !== undefined) && <Check label={`${spoil.coins} 钱${spoil.goods === undefined ? '' : '和稀有材料'}（值 ${spoil.coins + goodsValue(spoil.goods)}）`} value={coins} onChange={setCoins} />}
      {spoil.artifacts.map((id) => <Check key={id} label={`${names.artifact(id)}（值 ${ARTIFACT_VALUE}）`} value={artifacts.includes(id)} onChange={(on) => setArtifacts(on ? [...artifacts, id] : artifacts.filter((item) => item !== id))} />)}
      <p class="muted">{value === 0 ? '什么也不拿，就不为东西结仇。' : `拿走的共值 ${value}。${spoil.killed ? '对方亲人' : '对方'}的宿怨加 ${percent(grudgeRise(value))}，宿怨到 40% 以上多半会来寻仇。`}</p>
      <Do command={{ type: 'claimSpoils', from: spoil.from, gear: picked, coins, artifacts }} tone="main">{value === 0 ? '什么也不拿' : '收下'}</Do>
    </>
  );
}

export function SpoilsSection(): JSX.Element | null {
  const { world, me } = useWorld();
  const mine = world.spoils.filter((item) => item.taker === me?.id);
  if (mine.length === 0) return null;
  return <Section title="缴获" id="spoils">{mine.map((spoil) => <Choose key={spoil.from} spoil={spoil} />)}<p class="muted">不挑就推进时间，会照默认勾选拿。</p></Section>;
}
