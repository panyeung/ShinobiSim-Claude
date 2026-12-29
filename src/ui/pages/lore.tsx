import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Mod } from '../../mods/schema';
import { aboutOf } from '../../mods/things';
import { experience, fitting, GROUPS, hint, openParts, tally, withMods, type Group, type Kind, type LoreDef } from '../lore';
import { type Page, PAGES, savePrefs, set, useStore } from '../store';
import { Picture } from '../picture';
import { Button, Explain, Section, Tabs, useFocus, useWorld } from '../parts';
import { PageHead } from '../page-head';
import { BLOOD } from '../../engine/systems/blood';
import { BLOOD_WAY, bloodHouses } from '../blood-text';

/** 正文会越写越多，用到时才载入。 */
let loaded: readonly LoreDef[] | null = null;
let loading: Promise<readonly LoreDef[]> | null = null;
function fetchLore(): Promise<readonly LoreDef[]> {
  loading ??= import('../../content/lore').then((module) => (loaded = module.LORE_DATA)).catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}
function useLore(mods: readonly Mod[]): { entries: readonly LoreDef[] | null; failed: boolean; retry: () => void } {
  const [, bump] = useState(0);
  const [failed, setFailed] = useState(false);
  const load = (): void => {
    if (loaded !== null) return;
    setFailed(false);
    fetchLore().then(() => bump((value) => value + 1), () => setFailed(true));
  };
  useEffect(load, []);
  const entries = useMemo(() => (loaded === null ? null : withMods(loaded, mods)), [loaded, mods]);
  return { entries, failed, retry: load };
}

/** 翻到风物志里对应的一篇；还没有写就不出现。 */
export function LoreLink({ about, name }: { about: string; name: string }): JSX.Element | null {
  const { game } = useWorld();
  const { entries } = useLore(game.mods);
  if (!entries?.some((item) => item.about === about)) return null;
  return <Button tone="plain" label={`翻看风物志里的${name}`} onClick={() => set({ page: 'lore', focus: about })}>翻看风物志</Button>;
}

const HOME: Partial<Record<Kind, Page>> = {
  provinces: 'map', settlements: 'map', clans: 'family', bloodlines: 'family', careers: 'skills', techniques: 'skills', blueprints: 'nations', knowledge: 'nations',
  ruins: 'mystery', realms: 'mystery', creatures: 'mystery', artifacts: 'mystery', pacts: 'mystery', paths: 'mystery',
};

function Entry({ entry, open, start }: { entry: LoreDef; open: readonly boolean[]; start: boolean }): JSX.Element {
  const { names, world } = useWorld();
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (start) ref.current?.scrollIntoView({ block: 'center' }); }, []);
  const { kind, id } = aboutOf(entry.about);
  const page = entry.about === null ? undefined : HOME[kind as Kind];
  const focus = kind === 'settlements' ? `provinces:${world.settlements.find((item) => item.id === id)?.province ?? ''}` : entry.about;
  return (
    <details ref={ref} class="lore" open={start}>
      <summary><strong>{entry.title}</strong><small>{tally(open)}</small></summary>
      <div>
        <Picture kind="lore" id={entry.id} />
        {entry.parts.map((part, index) => (open[index] ? <p key={index} class="prose">{part.text}</p> : <p key={index} class="locked">{hint(names, part.known!)}</p>))}
        {page !== undefined && <Button tone="plain" onClick={() => set({ page, focus })}>去「{PAGES[page]}」看</Button>}
      </div>
    </details>
  );
}

export function LorePage(): JSX.Element {
  const { game, world, content, events, all, names } = useWorld();
  const { prefs } = useStore();
  const { entries: written, failed, retry } = useLore(game.mods);
  const entries = useMemo(() => (written === null ? null : fitting(world, content, written)), [written, world, content]);
  const focus = useFocus();
  const [chosen, choose] = useState<Group | null>(null);
  if (entries === null) return <><PageHead page="lore" /><Section title="风物志">{failed ? <><p class="error">没能载入。请检查网络后再试。</p><Button onClick={retry}>再试一次</Button></> : <p class="muted">正在翻找。</p>}</Section></>;
  const x = all ? null : experience(world, content, events);
  const target = entries.find((item) => item.about !== null && item.about === focus);
  const tabs = GROUPS.filter((group) => entries.some((item) => item.group === group));
  const remembered = tabs.includes(prefs.groups.lore as Group) ? prefs.groups.lore as Group : undefined;
  const picked = chosen !== null && tabs.includes(chosen) ? chosen : undefined;
  const group = picked ?? target?.group ?? remembered ?? tabs[0];
  const pick = (id: Group): void => {
    choose(id);
    savePrefs({ groups: { ...prefs.groups, lore: id } });
  };
  const rows = entries.map((entry) => ({ entry, open: openParts(x, entry) }));
  const parts = rows.flatMap((row) => row.open);
  const houses = bloodHouses(world);
  return (<>
    <PageHead page="lore" />
    {houses.length > 0 && <Section title="血继传闻" id="bloodlines" aside={<Explain title="血继传闻">
      <p>{BLOOD_WAY}</p>
    </Explain>}>
      <p class="prose">坊间一直传说，{houses.map((item) => `${names.clan(item.clan)}的血里藏着${BLOOD[item.blood].name}`).join('，')}。究竟落在谁身上，只有他们自家人清楚。</p>
    </Section>}
    <Section title="风物志" id="lore" aside={<>
      <span class="muted">{entries.length} 篇，{tally(parts)}</span>
      <Explain title="风物志">
        <p>{all ? '全知视角下，每一段都看得见。' : '人人都听说过的，这里都有。其余的要自己去过、做过、见过。先人知道的，也传给了你。'}</p>
      </Explain>
    </>}>
      <Tabs label="类别" value={group} options={tabs.map((item) => [item, item] as const)} onChange={pick} />
      <div>{rows.filter((row) => row.entry.group === group).map(({ entry, open }) => <Entry key={entry.id} entry={entry} open={open} start={entry === target} />)}</div>
    </Section>
  </>);
}
