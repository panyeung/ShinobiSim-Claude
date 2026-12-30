import type { JSX } from 'preact';
import { BODY_ARTS, bornTo, joined } from '../../engine/systems/clan-art';
import { artOfClan, SECRET, stealOdds } from '../../engine/systems/secrets';
import { EYE, eyeArtOf, EYES } from '../../engine/systems/eyes';
import type { Person } from '../model';
import { percent } from '../text';
import { Picture } from '../picture';
import { Do, Explain, Fold, Section, useWorld } from '../parts';

/** 各族秘传：自己会不会、怎样才学得到。 */
export function SecretSection({ me }: { me: Person }): JSX.Element {
  const { content, sim, names } = useWorld();
  const arts = content.clans.flatMap((clan) => {
    const art = artOfClan(sim, clan.id);
    return art === undefined || bornTo(sim, me, clan) || me.techniques.includes(art.id) ? [] : [{ clan: clan.id, art }];
  });
  return (
    <Section title="别家秘传" id="secrets" aside={<Explain title="别家秘传">
      <p>秘传限本族。嫁娶或收养进了门，可以当面求族长点头。也可以到对方本家去偷卷轴，败露了会有人来讨。</p>
    </Explain>}>
      {(me.stolen ?? []).map((item) => <p key={item.clan}>你偷学了{names.clan(item.clan)}的{names.technique(item.art)}{item.exposed === undefined ? '，眼下还没人知道。' : '，对方已经知道了。'}</p>)}
      <Fold id="secrets-list" title={`可求可偷的秘传（${arts.length} 门）`}><ul class="rows">{arts.map(({ clan, art }) => (
        <li key={clan}>
          <span><strong>{art.name}</strong>，{names.clan(clan)}<small>{art.desc}{BODY_ARTS.includes(art.id) ? '要本族体质，外人学不成。' : ''}</small></span>
          <span class="actions">
            {joined(sim, me, clan) && <Do command={{ type: 'clanSecretAsk', clan }}>求族长传授</Do>}
            <Do command={{ type: 'clanScrollSteal', clan }} tone="bad" confirm={`去偷${names.clan(clan)}的卷轴？耗体力 ${SECRET.energy}，成算约 ${percent(stealOdds(me))}，失手会结怨丢名声。`}>偷卷轴</Do>
          </span>
        </li>
      ))}</ul></Fold>
    </Section>
  );
}

const STAGE = ['还没开', '一阶', '二阶', '三阶'];

/** 修行页：自己的瞳术。 */
export function EyeSection({ me }: { me: Person }): JSX.Element | null {
  const eye = me.eye;
  if (eye === undefined) return null;
  const art = eye.art === undefined ? undefined : eyeArtOf(eye.art);
  return (
    <Section title="瞳术" id="eyes">
      <Picture kind="eyes" id={eye.kind} />
      <p><strong>{EYES[eye.kind].name}</strong>，{STAGE[eye.stage]}。{EYES[eye.kind].desc}</p>
      {eye.stage === 0 && <p class="muted">要在生死关头或至亲过世的打击下才会开。</p>}
      {art !== undefined && <><Picture kind="eye-arts" id={art.id} /><p>独有能力「{art.name}」：{art.desc}{eye.stage < 2 ? '进到二阶才使得出。' : '真打时可以写进章法，或亲自打时选用。'}</p></>}
      {eye.stage > 0 && <p class="muted">视力损耗 {eye.wear} / {EYE.blind}。用能力会伤眼，耗尽就看不清了；换上同族的眼可以复明。{eye.foreign === true ? '这是换来的外族眼，进不了阶。' : ''}</p>}
    </Section>
  );
}
