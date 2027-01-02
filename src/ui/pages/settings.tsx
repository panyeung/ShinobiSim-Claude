import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { INTERRUPTS } from '../../engine/advance';
import { SKILLS } from '../../engine/types';
import { ageOf, present } from '../../engine/sim';
import { HAS_MUSIC } from '../audio';
import { CUE_IDS, CUES } from '../cues';
import { preview } from '../sound';
import { savePrefs, service, type Theme, useStore } from '../store';
import { PAUSE, SKILL } from '../text';
import { readWatched, saveWatched, watchedCandidates, watchedLabel, watchedOf } from '../watched';
import { Button, Check, Do, Explain, Facts, Fold, NumberField, Section, Select, useFocus, useWorld } from '../parts';
import { PageHead } from '../page-head';
import { Glossary } from './glossary';

export function SettingsPage(): JSX.Element {
  const { world, content, sim, me, game, names, all } = useWorld();
  const { prefs } = useStore();
  const focus = useFocus();
  const [policy, setPolicy] = useState(world.player.assist);
  const [lifespan, setLifespan] = useState(world.settings.lifespanBP);
  const [manual, setManual] = useState(world.settings.manualBirth);
  const [watched, setWatched] = useState<number | null>(() => watchedOf(world, me, all, readWatched(game.branch.key)));
  const adults = sim.living.filter((person) => present(person) && ageOf(world, person) >= 216);
  const candidates = watchedCandidates(world, me, all);
  const watchedNow = watched !== null && candidates.some((person) => person.id === watched) ? watched : -1;
  const [parents, setParents] = useState<[number, number]>([-1, -1]);
  useEffect(() => {
    if (focus === undefined) return undefined;
    const anchor = focus.includes(':') ? focus.slice(0, focus.indexOf(':')) : focus;
    const timer = setTimeout(() => document.getElementById(anchor)?.scrollIntoView(), 50);
    return () => clearTimeout(timer);
  }, []);
  return (
    <>
      <PageHead page="settings" />
      <Section title="外观" id="appearance">
        <Select<Theme> label="界面主题" value={prefs.theme}
          options={[['system', '跟随系统'], ['light', '日间和纸'], ['dark', '夜间蓝染']]}
          onChange={(theme) => savePrefs({ theme })} />
        <Check label="显示动画" value={prefs.motion} onChange={(motion) => savePrefs({ motion })} />
      </Section>
      <Section title="何时停下" id="interrupts" aside={<Explain title="何时停下">
        <p>推进多个月时，遇到勾选的事就停下来。受控角色去世、剧本完成和模组要求暂停时总会停下。</p>
      </Explain>}>
        <div class="checks">{INTERRUPTS.map((item) => <Check key={item} label={PAUSE[item]} value={prefs.interrupts.includes(item)} onChange={(on) => savePrefs({ interrupts: on ? INTERRUPTS.filter((entry) => entry === item || prefs.interrupts.includes(entry)) : prefs.interrupts.filter((entry) => entry !== item) })} />)}</div>
      </Section>
      <Section title="打起来时" id="manual" aside={<Explain title="打起来时">
        <p>勾上以后，自己参加的打斗会停下来让你逐回合指挥，每一场开打前都可以改成照章法。</p>
      </Explain>}>
        <Check label="让我亲自指挥" value={prefs.manual} onChange={(on) => savePrefs({ manual: on })} />
      </Section>
      {me !== null && (
        <Section title="代为打理" id="assist" aside={<Explain title="代为打理">
          <p>开启后，你空闲的月份会按下面的方针行动。它不会替你结伴、生育、交战、宣战、立约、进入灵界、赠送文物或退隐。</p>
        </Explain>}>
          <Check label="开启" value={policy.enabled} onChange={(enabled) => setPolicy({ ...policy, enabled })} />
          <div class="row">
            <Select label="着重修习" value={policy.focus ?? ''} options={[['', '依性情而定'] as const, ...SKILLS.map((item) => [item, SKILL[item]] as const)]} onChange={(value) => setPolicy({ ...policy, focus: value === '' ? null : value })} />
            <NumberField label="能量低于此数就休养" value={policy.restBelow} min={0} max={1000} onChange={(restBelow) => setPolicy({ ...policy, restBelow })} />
          </div>
          <Check label="可以离开所在省份" value={policy.allowTravel} onChange={(allowTravel) => setPolicy({ ...policy, allowTravel })} />
          <Check label="生病受伤时求医" value={policy.seekTreatment} onChange={(seekTreatment) => setPolicy({ ...policy, seekTreatment })} />
          <Check label="达到条件就申请资格" value={policy.requestQualifications} onChange={(requestQualifications) => setPolicy({ ...policy, requestQualifications })} />
          <Do command={{ type: 'assist', policy }} tone="main" done={policy.enabled ? '方针已生效。' : '已关闭代为打理。'}>存下方针</Do>
        </Section>
      )}
      <Section title="声音" id="sound" aside={<Explain title="声音">
        <p>声音关着也可以试听。音量为零时听不到。</p>
      </Explain>}>
        <Check label="打开声音" value={prefs.sound} onChange={(sound) => savePrefs({ sound })} hint="过月、遇事、交手时会有轻轻的提示声。" />
        <NumberField label="音量" value={prefs.volume} min={0} max={100} step={10} onChange={(volume) => savePrefs({ volume })} />
        {HAS_MUSIC && (
          <>
            <Check label="打开音乐" value={prefs.music} onChange={(music) => savePrefs({ music })} hint="随季节与处境更换，看不到游戏时暂停。" />
            <NumberField label="音乐音量" value={prefs.musicVolume} min={0} max={100} step={10} onChange={(musicVolume) => savePrefs({ musicVolume })} />
          </>
        )}
        <Fold id="sounds" title={`试听各种声音（${CUE_IDS.length} 种）`}>
          <ul class="sounds">{CUE_IDS.map((cue) => <li key={cue}><span>{CUES[cue].label}</span><Button tone="plain" label={`试听「${CUES[cue].label}」`} onClick={() => preview(cue)}>试听</Button></li>)}</ul>
        </Fold>
      </Section>
      <Section title="沙盒" id="sandbox" aside={<Explain title="沙盒">
        <p>改动这里会让此存档永久标记为「沙盒」，不影响游玩。</p>
      </Explain>}>
        <Check label="显示沙盒操作" value={prefs.sandbox} onChange={(sandbox) => savePrefs({ sandbox })} />
        {prefs.sandbox && (
          <>
            <p class="muted">这里的改动会把此存档永久标为沙盒。关掉这个开关只是收起这些操作，不会撤销已经改过的东西。</p>
            <NumberField label="寿命（一万为常态）" value={lifespan} min={5000} max={20000} step={500} onChange={setLifespan} />
            <Check label="允许手动添加新生儿" value={manual} onChange={setManual} />
            <Do command={{ type: 'sandbox', lifespanBP: lifespan, manualBirth: manual }} confirm="存档会永久标记为沙盒。">应用</Do>
            <div class="row">
              {([0, 1] as const).map((index) => <Select key={index} label={index === 0 ? '父母之一' : '另一位（可无）'} value={parents[index]} options={[[-1, '无'] as const, ...adults.map((item) => [item.id, item.name] as const)]} onChange={(value) => setParents(index === 0 ? [value, parents[1]] : [parents[0], value])} />)}
              <Do command={{ type: 'sandboxBirth', parents: parents.filter((id) => id >= 0) }}>添加新生儿</Do>
            </div>
          </>
        )}
      </Section>
      <Section title="开发诊断" id="developer" aside={<Explain title="开发诊断">
        <p>仅供开发观察人物做决定的原因。打开后，情报页会多出「诊断」页签。记录只保存在内存里，最多三十二次，不写入世界、存档、事件或导出文件，也不会改变推演和随机结果。</p>
      </Explain>}>
        <Check label="开启决策观察" value={prefs.developer} onChange={(developer) => {
          savePrefs({ developer });
          if (!developer) void service.trackDecision(null, game.branch.key, true).catch(() => undefined);
        }} hint="默认关闭。只跟踪在情报页选中的一位人物；关闭时立即清空记录。" />
      </Section>
      <Section title="关注的人" id="watched" aside={<Explain title="关注的人">
        <p>推进时间时，你关注的人去世会让时间停在那个月。关注只记在本机，不改存档。</p>
      </Explain>}>
        <Select<number> label="推进时提醒" value={watchedNow}
          options={[[-1, '不关注'] as const, ...candidates.map((person) => [person.id, watchedLabel(world, person, candidates, (item) => names.place(item.loc))] as const)]}
          onChange={(value) => { const next = value < 0 ? null : value; setWatched(next); saveWatched(game.branch.key, next); }} />
      </Section>
      <Glossary />
      <Section title="关于这个世界" id="about">
        <Facts items={[
          ['种子', world.seed], ['引擎版本', world.engine], ['内容指纹', content.hash.slice(0, 16)], ['模组', game.mods.length === 0 ? '无' : game.mods.map((mod) => `${mod.manifest.title} ${mod.manifest.version}`).join('、')],
          ['标记', [world.player.sandboxed && '沙盒', world.player.unrestricted && '自由自定'].filter(Boolean).join('、') || '无'],
        ]} />
        <Check label="显示新手指引" value={prefs.guide} onChange={(guide) => savePrefs(guide ? { guide, learned: [], seen: [], hints: [] } : { guide })} hint="包括各页的说明和提示。重新打开会从头开始。" />
        <div class="actions"><Button onClick={() => savePrefs({ guide: true, seen: [], hints: [] })}>把说明和提示再看一遍</Button></div>
      </Section>
    </>
  );
}
